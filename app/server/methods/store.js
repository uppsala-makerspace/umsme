import { Meteor } from "meteor/meteor";
import { check, Match } from "meteor/check";
import { randomUUID } from "crypto";
import { StoreItems } from "/imports/common/collections/storeItems";
import { Payments } from "/imports/common/collections/payments";
import { initiatedPayments } from "/imports/common/collections/initiatedPayments.js";
import { Workshops } from "/imports/common/collections/workshops";
import { findMemberForUser, sanitizeForSwish, canSeeWorkshopRevenue } from "/server/methods/utils";
import { summarizeRevenue, revenueYears } from "/imports/common/lib/storeRevenue";
import { amountFor, amountForQuantity, commentFor, canBuy, swishMessageFor } from "/imports/common/lib/storeRules";
import { semesterForItem, payChoices, checkParticipants, paidSemesterSummary } from "/imports/common/server/courses/courses";
import { storeItemImageUrlFor } from "/imports/common/server/workshopImage";
import {
  hasMembershipNow, eventsForItem, checkEventForItem, paidBy, paidEventSummary, startsToday,
} from "/imports/common/server/activities/eventPayments";
import {
  isSwishDisabled,
  checkPaymentServiceAlive,
  requestSwishPayment,
} from "./swishRequest";

/** A course semester the item pays for, and whom the member may pay for: for store.getItem. */
const semesterView = async (item, semesterId, member) => {
  const semester = await semesterForItem(item, semesterId || null);
  if (!semester) return {};
  const course = await Workshops.findOneAsync(semester.courseId, { fields: { name: 1 } });
  return {
    semester: { _id: semester._id, name: semester.name, start: semester.start, end: semester.end, course: course ? { _id: course._id, name: course.name } : null },
    participants: await payChoices(semester, member),
  };
};

/**
 * The webshop: browsing items and buying one. Payment goes through Swish exactly
 * as a membership does — see plan/webshop.md. The confirmation arrives in the
 * payment service (payment/server/api/swish.js), not here.
 */

/** Everything the app needs to render an item, in both languages. */
const publicItem = (item) => ({
  _id: item._id,
  code: item.code,
  name: item.name,
  description: item.description || null,
  price: typeof item.price === "number" ? item.price : null,
  minPrice: typeof item.minPrice === "number" ? item.minPrice : null,
  maxPrice: typeof item.maxPrice === "number" ? item.maxPrice : null,
  requiresMembership: !!item.requiresMembership,
  commentRequired: !!item.commentRequired,
  commentPlaceholder: item.commentPlaceholder || null,
  imageUrl: storeItemImageUrlFor(item),
});


const requireMember = async () => {
  const member = await findMemberForUser();
  if (!member) throw new Meteor.Error("member-not-found", "No member record found");
  if (member.excluded) throw new Meteor.Error("member-excluded", "membership-suspended");
  return member;
};

/**
 * A bought item as the buyer is shown it: on a purchase's page and on the
 * payment page while paying. `available` decides whether to link to the
 * item's page: store.getItem only serves available items, so linking to a
 * hidden one would land the buyer on "item not found".
 */
export const purchasedItem = (item) => (item
  ? {
      code: item.code,
      name: item.name,
      imageUrl: storeItemImageUrlFor(item),
      available: item.status === "available",
    }
  : null);

Meteor.methods({
  /**
   * The items on sale. Items requiring membership are listed for everyone —
   * `canBuy` tells the app to explain rather than hide, so a non-member can see
   * that clay exists and why it is out of reach.
   */
  async "store.getItems"() {
    const member = await requireMember();
    const hasMembership = await hasMembershipNow(member);
    const items = await StoreItems.find(
      { status: "available" },
      { sort: { sortOrder: 1, code: 1 } }
    ).fetchAsync();
    return items.map((item) => ({
      ...publicItem(item),
      canBuy: canBuy(item, { hasMembership }),
    }));
  },

  /**
   * One item, by its public code, and the events a purchase of it may be for
   * (eventsForItem): the events of the day and the day before using it, and
   * `eventId`, the one the buyer came from; each with whether the member has
   * paid for it already, and whether it starts today.
   */
  async "store.getItem"(code, eventId, semesterId) {
    check(code, String);
    check(eventId, Match.Optional(Match.Maybe(String)));
    check(semesterId, Match.Optional(Match.Maybe(String)));
    const member = await requireMember();
    const item = await StoreItems.findOneAsync({ code, status: "available" });
    if (!item) throw new Meteor.Error("not-found", "No such item");
    const events = await eventsForItem(item, { eventId: eventId || null });
    const paid = await paidBy(events.map((e) => e._id), member._id);
    return {
      ...publicItem(item),
      canBuy: canBuy(item, { hasMembership: await hasMembershipNow(member) }),
      events: events.map((e) => ({ _id: e._id, name: e.name, start: e.start, end: e.end, paid: paid.has(e._id), today: startsToday(e) })),
      // A course semester's fee: the semester, and whom one may pay for.
      ...(await semesterView(item, semesterId, member)),
    };
  },

  /**
   * Start a purchase: validate, record an initiatedPayment, ask Swish.
   *
   * The amount is recomputed here from the item. A fixed price ignores what the
   * client sent; a buyer-set price is checked against the item's bounds. Same for
   * requiresMembership — the app hides the button as a courtesy, this is the
   * control.
   */
  async "store.initiate"(code, options) {
    check(code, String);
    check(options, Match.Optional({
      amount: Match.Optional(Match.OneOf(Number, String, null, undefined)),
      comment: Match.Optional(Match.OneOf(String, null, undefined)),
      eventId: Match.Optional(Match.OneOf(String, null, undefined)),
      semesterId: Match.Optional(Match.OneOf(String, null, undefined)),
      participantIds: Match.Optional([String]),
    }));
    const { amount: requestedAmount, comment: rawComment, eventId, semesterId, participantIds } = options || {};

    // Refuse before the buyer pays if the callback host is down, or Swish's
    // confirmation would land nowhere.
    await checkPaymentServiceAlive();
    if (isSwishDisabled()) {
      throw new Meteor.Error("swish-disabled", "Swish payments are currently disabled");
    }

    const member = await requireMember();
    if (!member.name) throw new Meteor.Error("no-name", "Member name is required");

    const item = await StoreItems.findOneAsync({ code });
    if (!item) throw new Meteor.Error("not-found", "No such item");

    if (!canBuy(item, { hasMembership: await hasMembershipNow(member) })) {
      throw new Meteor.Error(
        item.requiresMembership ? "membership-required" : "not-available",
        "This item cannot be bought"
      );
    }

    // A course semester's fee is paid for each participant chosen.
    const semester = semesterId ? await semesterForItem(item, semesterId) : null;
    if (semesterId && (!semester || semester._id !== semesterId)) throw new Meteor.Error("bad-semester", "That semester takes no payments for this item");
    const participants = semester ? await checkParticipants(semester, member, participantIds) : null;
    const priced = amountForQuantity(amountFor(item, requestedAmount), participants ? participants.length : 1);
    if (priced.error) throw new Meteor.Error(priced.error, "Invalid amount");
    const commented = commentFor(item, rawComment);
    if (commented.error) throw new Meteor.Error(commented.error, "Comment required");
    // The event it pays for, when the buyer chose one: it must use this item.
    if (eventId) await checkEventForItem(eventId, item);

    const externalId = randomUUID().replace(/-/g, "").toUpperCase();
    await initiatedPayments.insertAsync({
      externalId,
      member: member._id,
      status: "INITIATED",
      amount: priced.amount,
      createdAt: new Date(),
      kind: "storeItem",
      storeItem: item._id,
      itemCode: item.code,
      ...(commented.comment ? { comment: commented.comment } : {}),
      ...(eventId ? { eventId } : {}),
      ...(semester ? { courseSemesterId: semester._id, participantIds: participants } : {}),
    });

    return requestSwishPayment({
      externalId,
      amount: priced.amount,
      message: sanitizeForSwish(swishMessageFor(item, member, { quantity: participants ? participants.length : 1 })),
    });
  },

  /**
   * "My purchases": every settled payment of the member's, both purchases and
   * membership payments. The account page keeps listing memberships only.
   *
   * `membership` is carried so the app can send a membership payment to its
   * existing page and a purchase to the new one.
   */
  async "store.getWorkshopRevenue"(workshopId, year) {
    check(workshopId, String);
    check(year, Match.Maybe(Match.Integer));
    const member = await requireMember();
    const workshop = await Workshops.findOneAsync(workshopId);
    if (!workshop) throw new Meteor.Error("not-found", "Workshop not found");
    if (!(await canSeeWorkshopRevenue(member, workshop))) {
      throw new Meteor.Error("not-authorized", "Only the workshop's steering group may see its sales");
    }

    const items = await StoreItems.find(
      { workshopIds: workshopId },
      { fields: { name: 1, workshopIds: 1 }, sort: { sortOrder: 1, "name.sv": 1 } }
    ).fetchAsync();
    // The other workshops an item belongs to, so a shared item's total is not
    // read as this workshop's own.
    const otherIds = [...new Set(items.flatMap((i) => i.workshopIds).filter((id) => id !== workshopId))];
    const others = await Workshops.find({ _id: { $in: otherIds } }, { fields: { name: 1 } }).fetchAsync();
    const otherName = new Map(others.map((w) => [w._id, w.name?.sv || w.name?.en || ""]));
    const itemsById = new Map(items.map((i) => [i._id, {
      name: i.name,
      sharedWith: i.workshopIds.filter((id) => id !== workshopId).map((id) => otherName.get(id)).filter(Boolean),
    }]));

    const payments = await Payments.find(
      { storeItem: { $in: [...itemsById.keys()] } },
      { fields: { date: 1, amount: 1, comment: 1, storeItem: 1 } }
    ).fetchAsync();

    return {
      workshop: { _id: workshop._id, name: workshop.name, kind: workshop.kind || "workshop" },
      availableYears: revenueYears(payments),
      year: year ?? null,
      ...summarizeRevenue(payments, itemsById, year ?? null),
    };
  },

  async "store.getMyPayments"() {
    const member = await requireMember();
    const payments = await Payments.find(
      { member: member._id },
      { sort: { date: -1 } }
    ).fetchAsync();

    const itemIds = [...new Set(payments.map((p) => p.storeItem).filter(Boolean))];
    const items = await StoreItems.find(
      { _id: { $in: itemIds } },
      { fields: { name: 1, code: 1 } }
    ).fetchAsync();
    const itemById = Object.fromEntries(items.map((i) => [i._id, i]));

    return payments.map((p) => ({
      _id: p._id,
      amount: p.amount,
      date: p.date,
      type: p.type,
      membership: p.membership || null,
      storeItem: p.storeItem || null,
      itemName: p.storeItem ? itemById[p.storeItem]?.name || null : null,
      itemCode: p.itemCode || null,
      comment: p.comment || null,
    }));
  },

  /**
   * The landing page for one purchase — the webshop's counterpart to
   * membership.getDetail. Only the member's own payment, and only a purchase: a
   * membership payment has its own page.
   */
  async "payment.getDetail"(paymentId) {
    check(paymentId, String);
    const member = await requireMember();
    const payment = await Payments.findOneAsync({ _id: paymentId, member: member._id });
    if (!payment) throw new Meteor.Error("not-found", "Payment not found");
    if (!payment.storeItem) {
      throw new Meteor.Error("not-a-purchase", "This payment is a membership payment");
    }
    const item = await StoreItems.findOneAsync(payment.storeItem);
    return {
      payment: {
        _id: payment._id,
        amount: payment.amount,
        date: payment.date,
        type: payment.type,
        comment: payment.comment || null,
        itemCode: payment.itemCode || null,
      },
      item: purchasedItem(item),
      // The event it paid for, when there is one.
      event: payment.eventId ? await paidEventSummary(payment.eventId) : null,
      // A course semester's fee: the semester and whom it paid for.
      semesterFee: await paidSemesterSummary(payment),
      memberName: member.name,
    };
  },
});

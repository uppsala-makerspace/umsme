import { Meteor } from 'meteor/meteor';
import { Activities } from '/imports/common/collections/activities';
import { Events } from '/imports/common/collections/events';
import { Payments } from '/imports/common/collections/payments';
import { Members } from '/imports/common/collections/members';
import { StoreItems } from '/imports/common/collections/storeItems';
import { memberStatus } from '/imports/common/lib/utils';
import { resolveEvent, storeItemFor } from '/imports/common/lib/activityRules';
import { zonedDayAt } from '/imports/common/lib/days';

/**
 * Paying for an event in the web shop. An activity (or one of its events)
 * names the item members pay with and the one others pay with; none is free
 * for that group. A purchase may carry the event it pays for (`eventId` on
 * the initiated payment and the payment), chosen on the item's page: the
 * event one came from, or one of the events of the day or the day before that
 * use the item (one may pay the day after, having forgotten).
 */

/**
 * Whether the member has any current membership, as the web shop counts it:
 * memberStatus against today, a family dependent through the paying member,
 * lab-only included.
 */
export const hasMembershipNow = async (member) => {
  if (!member) return false;
  const { type } = await memberStatus(member);
  return type !== 'none';
};

/**
 * Whether the member has a current lab membership (memberStatus: a family
 * dependent through the paying member), as an activity or event for lab
 * members only asks of those who sign up.
 */
export const hasLabNow = async (member, now = new Date()) => {
  if (!member) return false;
  const { labEnd } = await memberStatus(member);
  return !!labEnd && labEnd > now;
};

const resolvedEvents = async (events) => {
  const activityIds = [...new Set(events.map((e) => e.activityId).filter(Boolean))];
  const activities = new Map((await Activities.find({ _id: { $in: activityIds } }).fetchAsync()).map((a) => [a._id, a]));
  return events.map((e) => resolveEvent(e, activities.get(e.activityId)));
};

/**
 * The events a payment for `itemId` made at `date` may be connected to
 * afterwards, by board and admin: those using the item that start within
 * `days` before or after it, not called off, latest first. In admin, for a
 * purchase made without choosing its event.
 *
 * @returns {Promise<object[]>} resolved events
 */
export const eventsAround = async (itemId, date, { days = 30 } = {}) => {
  const span = days * 24 * 3600000;
  const events = await Events.find({
    start: { $gte: new Date(date.getTime() - span), $lte: new Date(date.getTime() + span) },
    status: { $ne: 'cancelled' },
  }, { sort: { start: -1 } }).fetchAsync();
  return (await resolvedEvents(events)).filter((e) => usesItem(e, itemId));
};

/** Whether the event, resolved, is paid for with the item: for members or for others. */
export const eventUsesItem = (resolved, itemId) => usesItem(resolved, itemId);

/** One event, resolved against its activity; null when there is none. */
export const resolvedEvent = async (eventId) => {
  const event = eventId ? await Events.findOneAsync(eventId) : null;
  return event ? (await resolvedEvents([event]))[0] : null;
};

const usesItem = (resolved, itemId) =>
  resolved.memberStoreItemId === itemId || resolved.nonMemberStoreItemId === itemId;

/** Whether one may still pay for an event: not called off, and the day after its day (Swedish time) not over. */
const payable = (resolved, now) => resolved.status !== 'cancelled' && now < zonedDayAt(resolved.start, 2);

/** Whether an event starts today, Swedish time. */
export const startsToday = (event, now = new Date()) => event.start >= zonedDayAt(now) && event.start < zonedDayAt(now, 1);

/**
 * The events a purchase of `item` may be for: those using it that start today
 * or started yesterday (Swedish time), not called off, earliest first; and
 * `eventId`, the one the buyer came from, also on another day as long as it is
 * still to be paid for.
 *
 * @returns {Promise<object[]>} resolved events
 */
export const eventsForItem = async (item, { now = new Date(), eventId = null } = {}) => {
  const today = await Events.find({
    start: { $gte: zonedDayAt(now, -1), $lt: zonedDayAt(now, 1) },
    status: { $ne: 'cancelled' },
  }, { sort: { start: 1 } }).fetchAsync();
  const resolved = (await resolvedEvents(today)).filter((e) => usesItem(e, item._id));
  if (eventId && !resolved.some((e) => e._id === eventId)) {
    const chosen = await resolvedEvent(eventId);
    if (chosen && usesItem(chosen, item._id) && payable(chosen, now)) resolved.unshift(chosen);
  }
  return resolved;
};

/**
 * The event a purchase of `item` is for, checked: it exists, uses the item,
 * is not called off and the day after its day is not over.
 *
 * @returns {Promise<object>} the resolved event
 */
export const checkEventForItem = async (eventId, item, now = new Date()) => {
  const resolved = await resolvedEvent(eventId);
  if (!resolved || !usesItem(resolved, item._id) || !payable(resolved, now)) {
    throw new Meteor.Error('bad-event', 'That event is not paid for with this item');
  }
  return resolved;
};

/** The events among `eventIds` the member has paid for. */
export const paidBy = async (eventIds, memberId) => {
  if (!memberId || !eventIds.length) return new Set();
  const payments = await Payments.find(
    { eventId: { $in: eventIds }, member: memberId },
    { fields: { eventId: 1 } },
  ).fetchAsync();
  return new Set(payments.map((p) => p.eventId));
};

/**
 * Who has paid for an event: one row a payment, the payer's name, oldest
 * first. Someone paying for a friend is the payer; the comment may say for whom.
 *
 * @returns {Promise<{ memberId: string|null, name: string, amount: number, date: Date, comment: string|null }[]>}
 */
export const eventPayers = async (eventId) => {
  const payments = await Payments.find({ eventId }, { sort: { date: 1 } }).fetchAsync();
  const memberIds = [...new Set(payments.map((p) => p.member).filter(Boolean))];
  const names = new Map((await Members.find({ _id: { $in: memberIds } }, { fields: { name: 1 } }).fetchAsync()).map((m) => [m._id, m.name]));
  return payments.map((p) => ({
    memberId: p.member || null,
    name: names.get(p.member) || p.name || '',
    amount: Number(p.amount) || 0,
    date: p.date,
    comment: p.comment || null,
  }));
};

const priceOf = (item) => {
  if (!item || item.status !== 'available') return null;
  return typeof item.price === 'number' ? { amount: item.price } : { chosen: true };
};

/**
 * What taking part costs, for the event's facts: for members and for others,
 * each `{ amount }`, `{ chosen: true }` (the buyer sets the amount) or null
 * (free, or the item is no longer on sale).
 */
export const eventPrices = async (resolved) => {
  const ids = [resolved.memberStoreItemId, resolved.nonMemberStoreItemId].filter(Boolean);
  const items = new Map((await StoreItems.find({ _id: { $in: ids } }, { fields: { price: 1, status: 1 } }).fetchAsync()).map((i) => [i._id, i]));
  return {
    members: priceOf(items.get(resolved.memberStoreItemId)),
    nonMembers: priceOf(items.get(resolved.nonMemberStoreItemId)),
  };
};

/**
 * Paying for an event, for the member looking at it: whether they have paid,
 * and the item to pay with (storeItemFor), `code` null when there is nothing
 * to pay now (free for them, the item off sale, or the day after the event's over).
 * Null when they have not paid and there is nothing to pay.
 *
 * @returns {Promise<{ paid: boolean, code: string|null, name: object|null }|null>}
 */
export const eventPaymentFor = async (resolved, member, now = new Date()) => {
  const itemId = storeItemFor(resolved, { hasMembership: await hasMembershipNow(member) });
  const item = itemId ? await StoreItems.findOneAsync(itemId, { fields: { code: 1, name: 1, status: 1 } }) : null;
  const paid = member ? (await paidBy([resolved._id], member._id)).has(resolved._id) : false;
  const toPay = item && item.status === 'available' && payable(resolved, now);
  if (!paid && !toPay) return null;
  return { paid, code: toPay ? item.code : null, name: toPay ? item.name : null };
};

/** What a purchase was for, to show with it: the event's name and start; null when none or gone. */
export const paidEventSummary = async (eventId) => {
  const resolved = await resolvedEvent(eventId);
  return resolved ? { _id: resolved._id, name: resolved.name, start: resolved.start, end: resolved.end } : null;
};

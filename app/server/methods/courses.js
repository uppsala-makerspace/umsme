import { Meteor } from "meteor/meteor";
import { check, Match } from "meteor/check";
import { Roles } from "meteor/roles";
import { Semesters } from "/imports/common/collections/semesters";
import { CourseEnrolments } from "/imports/common/collections/courseEnrolments";
import { StoreItems } from "/imports/common/collections/storeItems";
import { Members } from "/imports/common/collections/members";
import { feeStatus, openSemesters, semesterEndsAt } from "/imports/common/lib/courseRules";
import {
  courseOf, semestersOf, createSemester, updateSemester, removeSemester, enrol, unenrol, setFeeWaived,
  enrolChoices, roster,
} from "/imports/common/server/courses/courses";
import { findMemberForUser, canEditWorkshop } from "./utils";

/**
 * A course's semesters and who is enrolled in them (common/server/courses/).
 * A member enrols themselves and, as a family's payer, its members, without
 * paying; the fee is paid in the web shop, apart. The course's steering group,
 * admin and board keep the semesters and the enrolments, waive fees, and see
 * whose fee is paid; others see only their own family's.
 */

const requireMember = async () => {
  const member = await findMemberForUser();
  if (!member) throw new Meteor.Error("no-member", "No member for this login");
  return member;
};

/** Whether the member may keep the course: its steering group (canEditWorkshop), admin and board. */
const mayManage = async (member, course) =>
  (await canEditWorkshop(member, course)) || (await Roles.userIsInRoleAsync(Meteor.userId(), ["admin", "board"]));

const requireManage = async (courseId) => {
  const member = await requireMember();
  const course = await courseOf(courseId);
  if (!(await mayManage(member, course))) throw new Meteor.Error("not-authorized", "Only the course's steering group keeps its semesters");
  return { member, course };
};

const semesterOf = async (semesterId) => {
  const semester = await Semesters.findOneAsync(semesterId);
  if (!semester) throw new Meteor.Error("not-found", "No such semester");
  return semester;
};

/** What a semester's fee is, from its store item: `{ amount }`, `{ chosen: true }` or null (free, or off sale). */
const priceOf = (item) => {
  if (!item || item.status !== "available") return null;
  return typeof item.price === "number" ? { amount: item.price } : { chosen: true };
};

const SemesterFields = {
  name: { sv: String, en: Match.Optional(Match.Maybe(String)) },
  start: Date,
  end: Date,
  storeItemId: Match.Optional(Match.Maybe(String)),
  enrolmentOpen: Boolean,
};

Meteor.methods({
  /**
   * A course's semesters, latest first: each with its fee and store item, and
   * for the member whom they may enrol (themselves, their family) with where
   * each stands (enrolled, the fee as the family sees it). For one who keeps
   * the course, also the items to choose a semester's fee among.
   */
  async "courses.semesters"(courseId) {
    check(courseId, String);
    const member = await requireMember();
    const course = await courseOf(courseId);
    const manage = await mayManage(member, course);
    const semesters = await semestersOf(courseId);
    const items = new Map((await StoreItems.find(
      { _id: { $in: semesters.map((s) => s.storeItemId).filter(Boolean) } },
      { fields: { code: 1, name: 1, price: 1, status: 1 } },
    ).fetchAsync()).map((i) => [i._id, i]));
    const choices = await enrolChoices(member);
    const enrolments = await CourseEnrolments.find({
      semesterId: { $in: semesters.map((s) => s._id) }, memberId: { $in: choices.map((m) => m._id) },
    }).fetchAsync();
    const now = new Date();
    return {
      canManage: manage,
      semesters: semesters.map((s) => {
        const item = s.storeItemId ? items.get(s.storeItemId) : null;
        return {
          _id: s._id, name: s.name, start: s.start, end: s.end, enrolmentOpen: !!s.enrolmentOpen,
          open: openSemesters([s], now).length > 0, over: now >= semesterEndsAt(s),
          storeItemId: s.storeItemId || null, itemCode: item?.status === "available" ? item.code : null, price: priceOf(item),
          mine: choices.map((m) => {
            const e = enrolments.find((x) => x.semesterId === s._id && x.memberId === m._id);
            return { memberId: m._id, name: m.name, self: m._id === member._id, enrolmentId: e?._id || null, fee: e ? feeStatus(e, s, { forFamily: true }) : null };
          }),
        };
      }),
      // The store items a semester's fee may be paid with.
      storeItems: manage
        ? (await StoreItems.find({ status: "available" }, { fields: { code: 1, name: 1, price: 1 }, sort: { code: 1 } }).fetchAsync())
          .map((i) => ({ _id: i._id, code: i.code, name: i.name, price: i.price ?? null }))
        : [],
    };
  },

  /** Enrol oneself, or members of one's family, in a semester, without paying. */
  async "courses.enrol"(semesterId, memberIds) {
    check(semesterId, String);
    check(memberIds, [String]);
    const member = await requireMember();
    for (const memberId of memberIds) await enrol(semesterId, memberId, { by: member, userId: Meteor.userId() });
  },

  /** Take back one's own, or one's family's, enrolment not paid; the steering group any. */
  async "courses.unenrol"(enrolmentId) {
    check(enrolmentId, String);
    const member = await requireMember();
    const enrolment = await CourseEnrolments.findOneAsync(enrolmentId);
    if (!enrolment) throw new Meteor.Error("not-found", "No such enrolment");
    const manage = await mayManage(member, await courseOf(enrolment.courseId));
    await unenrol(enrolmentId, { by: member, manage, userId: Meteor.userId() });
  },

  /** Add or change a semester (the steering group). */
  async "courses.saveSemester"(courseId, semesterId, fields) {
    check(courseId, String);
    check(semesterId, Match.Maybe(String));
    check(fields, SemesterFields);
    await requireManage(courseId);
    if (semesterId) {
      if ((await semesterOf(semesterId)).courseId !== courseId) throw new Meteor.Error("not-found", "No such semester");
      await updateSemester(semesterId, fields, { userId: Meteor.userId() });
      return semesterId;
    }
    return createSemester(courseId, fields, { userId: Meteor.userId() });
  },

  async "courses.removeSemester"(semesterId) {
    check(semesterId, String);
    const semester = await semesterOf(semesterId);
    await requireManage(semester.courseId);
    await removeSemester(semesterId, { userId: Meteor.userId() });
  },

  /** A semester's participants, with whose fee is paid and how often they came (the steering group). */
  async "courses.roster"(semesterId) {
    check(semesterId, String);
    const semester = await semesterOf(semesterId);
    const { course } = await requireManage(semester.courseId);
    return {
      course: { _id: course._id, name: course.name },
      semester: { _id: semester._id, name: semester.name, start: semester.start, end: semester.end, free: !semester.storeItemId },
      participants: await roster(semesterId),
    };
  },

  /** Members to add to a semester, by member number, or for admin and board by name too (at most ten). */
  async "courses.findMembers"(semesterId, query) {
    check(semesterId, String);
    check(query, String);
    const semester = await semesterOf(semesterId);
    await requireManage(semester.courseId);
    const wanted = query.trim();
    if (!wanted) return [];
    const byName = await Roles.userIsInRoleAsync(Meteor.userId(), ["admin", "board"]);
    const selector = /^\d+$/.test(wanted) || !byName ? { mid: wanted } : { name: { $regex: wanted.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), $options: "i" } };
    return (await Members.find(selector, { fields: { name: 1, mid: 1 }, sort: { name: 1 }, limit: 10 }).fetchAsync())
      .map((m) => ({ _id: m._id, name: m.name, mid: m.mid }));
  },

  /** Add a participant to a semester (the steering group), at any time. */
  async "courses.addParticipant"(semesterId, memberId) {
    check(semesterId, String);
    check(memberId, String);
    const semester = await semesterOf(semesterId);
    const { member } = await requireManage(semester.courseId);
    await enrol(semesterId, memberId, { by: member, manage: true, userId: Meteor.userId() });
  },

  /** Waive a participant's fee, or take that back (the steering group). */
  async "courses.setFeeWaived"(enrolmentId, waived) {
    check(enrolmentId, String);
    check(waived, Boolean);
    const enrolment = await CourseEnrolments.findOneAsync(enrolmentId);
    if (!enrolment) throw new Meteor.Error("not-found", "No such enrolment");
    await requireManage(enrolment.courseId);
    await setFeeWaived(enrolmentId, waived, { userId: Meteor.userId() });
  },
});

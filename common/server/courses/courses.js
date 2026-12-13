import { Meteor } from 'meteor/meteor';
import { Workshops } from '/imports/common/collections/workshops';
import { Semesters } from '/imports/common/collections/semesters';
import { CourseEnrolments } from '/imports/common/collections/courseEnrolments';
import { Members } from '/imports/common/collections/members';
import { StoreItems } from '/imports/common/collections/storeItems';
import { Events } from '/imports/common/collections/events';
import { Activities } from '/imports/common/collections/activities';
import { EventRegistrations } from '/imports/common/collections/eventRegistrations';
import { recordChange } from '/imports/common/server/auditLog';
import { isCourse } from '/imports/common/lib/groupRules';
import { eventGroupId } from '/imports/common/lib/activityRules';
import {
  openSemesters, participantChoices, semesterOn, semesterEndsAt, feeStatus,
} from '/imports/common/lib/courseRules';
import { hasMembershipNow } from '/imports/common/server/activities/eventPayments';
import { loadGroupWorkshops, atWorkshopSelector } from '/imports/common/server/activities/groupWorkshops';

/**
 * Courses (kursverksamhet, like the Saturday courses): a workshop of kind
 * `course`, its semesters, and who is enrolled in each. Enrolling is apart
 * from paying: an enrolment is what counts (signing up for the course's
 * events, being marked as come); a payment is joined to it when it comes in;
 * a semester without a store item is free; one who cannot afford it goes
 * anyway, the fee waived by the steering group or admin.
 *
 * Who may do what is the caller's to check: `manage` is the course's steering
 * group or admin, who keep the semesters and the enrolments; anyone else
 * enrols themselves and, as a family's payer, its members.
 */

const DOMAIN = 'courses';

/** The course, a workshop of kind course. */
export const courseOf = async (courseId) => {
  const course = courseId ? await Workshops.findOneAsync(courseId) : null;
  if (!course || !isCourse(course)) throw new Meteor.Error('not-found', 'No such course');
  return course;
};

const semesterOf = async (semesterId) => {
  const semester = semesterId ? await Semesters.findOneAsync(semesterId) : null;
  if (!semester) throw new Meteor.Error('not-found', 'No such semester');
  return semester;
};

// --- Semesters -------------------------------------------------------------

/** A course's semesters, latest first. */
export const semestersOf = (courseId) => Semesters.find({ courseId }, { sort: { start: -1 } }).fetchAsync();

const semesterFields = async ({ name, start, end, storeItemId, enrolmentOpen }) => {
  const sv = String(name?.sv || '').trim();
  if (!sv) throw new Meteor.Error('bad-name', 'A semester needs a Swedish name');
  const en = String(name?.en || '').trim();
  if (!(start instanceof Date) || !(end instanceof Date) || Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw new Meteor.Error('bad-dates', 'A semester needs a first and a last day');
  }
  if (end < start) throw new Meteor.Error('bad-dates', 'A semester ends after it starts');
  if (storeItemId && !(await StoreItems.findOneAsync(storeItemId, { fields: { _id: 1 } }))) {
    throw new Meteor.Error('not-found', 'No such store item');
  }
  return {
    $set: { name: { sv, ...(en ? { en } : {}) }, start, end, enrolmentOpen: !!enrolmentOpen, ...(storeItemId ? { storeItemId } : {}) },
    $unset: storeItemId ? {} : { storeItemId: '' },
  };
};

/** @returns {Promise<string>} the new semester's id */
export const createSemester = async (courseId, fields, { userId }) => {
  await courseOf(courseId);
  const { $set } = await semesterFields(fields);
  const doc = { courseId, ...$set, createdAt: new Date() };
  const docId = await Semesters.insertAsync(doc);
  await recordChange({ userId, domain: DOMAIN, action: 'createSemester', docId, after: doc });
  return docId;
};

export const updateSemester = async (semesterId, fields, { userId }) => {
  const before = await semesterOf(semesterId);
  const { $set, $unset } = await semesterFields(fields);
  await Semesters.updateAsync(semesterId, { $set: { ...$set, updatedAt: new Date() }, ...(Object.keys($unset).length ? { $unset } : {}) });
  await recordChange({ userId, domain: DOMAIN, action: 'updateSemester', docId: semesterId, before, after: await Semesters.findOneAsync(semesterId) });
};

/** Remove a semester no one is enrolled in. */
export const removeSemester = async (semesterId, { userId }) => {
  const before = await semesterOf(semesterId);
  if (await CourseEnrolments.findOneAsync({ semesterId })) throw new Meteor.Error('has-enrolments', 'Members are enrolled in the semester');
  await Semesters.removeAsync(semesterId);
  await recordChange({ userId, domain: DOMAIN, action: 'removeSemester', docId: semesterId, before });
};

// --- Enrolments ------------------------------------------------------------

/** Whom `member` may enrol: themselves and, as a family's payer, its members (participantChoices). */
export const enrolChoices = async (member) => {
  if (!member) return [];
  const family = member.family && !member.infamily
    ? await Members.find({ infamily: member._id }, { fields: { name: 1 }, sort: { name: 1 } }).fetchAsync()
    : [];
  return participantChoices(member, family);
};

/**
 * Enrol a member in a semester, without paying. `by` is who does it: the
 * member, or their family's payer, while the semester takes enrolments; with
 * `manage` (the steering group, admin) anyone, at any time. The participant
 * or their family's payer must be a member (hasMembershipNow).
 *
 * @returns {Promise<string>} the enrolment's id
 */
export const enrol = async (semesterId, memberId, { by = null, manage = false, userId }) => {
  const semester = await semesterOf(semesterId);
  const member = await Members.findOneAsync(memberId);
  if (!member) throw new Meteor.Error('not-found', 'No such member');
  if (!manage) {
    if (!openSemesters([semester]).length) throw new Meteor.Error('closed', 'The semester takes no enrolments');
    if (!(await enrolChoices(by)).some((m) => m._id === memberId)) throw new Meteor.Error('not-yours', 'You may enrol yourself and your family');
    if (!(await hasMembershipNow(member))) throw new Meteor.Error('not-member', 'The participant, or their family, must be a member');
  }
  if (await CourseEnrolments.findOneAsync({ semesterId, memberId })) throw new Meteor.Error('already-enrolled', 'Enrolled already');
  const doc = {
    semesterId, courseId: semester.courseId, memberId, enrolledAt: new Date(),
    ...(by?._id ? { enrolledBy: by._id } : {}),
    ...(member.infamily ? { payerMemberId: member.infamily } : { payerMemberId: member._id }),
  };
  const docId = await CourseEnrolments.insertAsync(doc);
  await recordChange({ userId, domain: DOMAIN, action: 'enrol', docId, after: doc });
  return docId;
};

/** Take an enrolment back: one's own or one's family's while it is not paid; with `manage`, any. */
export const unenrol = async (enrolmentId, { by = null, manage = false, userId }) => {
  const before = await CourseEnrolments.findOneAsync(enrolmentId);
  if (!before) throw new Meteor.Error('not-found', 'No such enrolment');
  if (!manage) {
    if (!(await enrolChoices(by)).some((m) => m._id === before.memberId)) throw new Meteor.Error('not-yours', 'Not your enrolment');
    if (before.paymentId) throw new Meteor.Error('paid', 'A paid enrolment is taken back by the course');
  }
  await CourseEnrolments.removeAsync(enrolmentId);
  await recordChange({ userId, domain: DOMAIN, action: 'unenrol', docId: enrolmentId, before });
};

/** Waive the fee of an enrolment, or take that back (the steering group, admin). */
export const setFeeWaived = async (enrolmentId, waived, { userId }) => {
  const before = await CourseEnrolments.findOneAsync(enrolmentId);
  if (!before) throw new Meteor.Error('not-found', 'No such enrolment');
  await CourseEnrolments.updateAsync(enrolmentId, waived ? { $set: { feeWaived: true } } : { $unset: { feeWaived: '' } });
  await recordChange({ userId, domain: DOMAIN, action: waived ? 'waiveFee' : 'unwaiveFee', docId: enrolmentId, before, after: await CourseEnrolments.findOneAsync(enrolmentId) });
};

/**
 * A semester's fee paid (from the payment service, when the payment comes
 * in): the payment is joined to each participant's enrolment. Only the
 * enrolled are paid for (checkParticipants), but one taken off meanwhile is
 * enrolled again, since the fee is paid.
 */
export const enrolmentsFromPayment = async (payment) => {
  if (!payment?.courseSemesterId || !payment.participantIds?.length) return;
  const semester = await Semesters.findOneAsync(payment.courseSemesterId);
  if (!semester) return;
  for (const memberId of payment.participantIds) {
    const found = await CourseEnrolments.findOneAsync({ semesterId: semester._id, memberId });
    if (found) {
      if (!found.paymentId) await CourseEnrolments.updateAsync(found._id, { $set: { paymentId: payment._id } });
      continue;
    }
    const member = await Members.findOneAsync(memberId, { fields: { infamily: 1 } });
    if (member) {
      await CourseEnrolments.insertAsync({
        semesterId: semester._id, courseId: semester.courseId, memberId, paymentId: payment._id,
        payerMemberId: payment.member || member.infamily || memberId, enrolledAt: payment.date || new Date(),
        ...(payment.member ? { enrolledBy: payment.member } : {}),
      });
    }
  }
};

// --- A course's events and their attendance --------------------------------

/**
 * The course an event (resolved against its activity) is of: its own
 * workshop, or else its group's (groupWorkshopIds), if that is a course.
 *
 * @returns {Promise<string|null>} the course's id
 */
export const courseIdOfEvent = async (resolved, activity = null, { groupWorkshops = null } = {}) => {
  let workshopId = resolved?.workshopId || null;
  if (!workshopId) {
    const groupId = eventGroupId(resolved, activity);
    workshopId = groupId ? (groupWorkshops || await loadGroupWorkshops())[groupId] || null : null;
  }
  if (!workshopId) return null;
  const workshop = await Workshops.findOneAsync(workshopId, { fields: { kind: 1 } });
  return isCourse(workshop) ? workshopId : null;
};

/** The semester an event of a course falls in, or null. */
export const semesterOfEvent = async (courseId, start) => {
  if (!courseId) return null;
  return semesterOn(await semestersOf(courseId), start);
};

/** Whether a member is enrolled in a semester. */
export const isEnrolled = async (semesterId, memberId) =>
  !!(semesterId && memberId && (await CourseEnrolments.findOneAsync({ semesterId, memberId }, { fields: { _id: 1 } })));

/** The events of a course within a semester, by start. */
const eventsOfSemester = async (semester) => {
  const groupWorkshops = await loadGroupWorkshops();
  const activities = await Activities.find(atWorkshopSelector(groupWorkshops, semester.courseId), { fields: { _id: 1 } }).fetchAsync();
  return Events.find({
    $or: [{ activityId: { $in: activities.map((a) => a._id) } }, atWorkshopSelector(groupWorkshops, semester.courseId)],
    start: { $gte: semester.start, $lt: semesterEndsAt(semester) },
    status: { $ne: 'cancelled' },
  }, { fields: { _id: 1, start: 1 }, sort: { start: 1 } }).fetchAsync();
};

/**
 * Who is enrolled in a semester: name, who enrolled or pays, the fee's
 * status (for the steering group and admin: paid, unpaid, waived or free),
 * and how many of the semester's events so far they came to.
 *
 * @returns {Promise<Array<{ _id, memberId, name, payerName, fee, paymentId, attended, eventsSoFar }>>}
 */
export const roster = async (semesterId, now = new Date()) => {
  const semester = await semesterOf(semesterId);
  const enrolments = await CourseEnrolments.find({ semesterId }).fetchAsync();
  const ids = [...new Set(enrolments.flatMap((e) => [e.memberId, e.payerMemberId]).filter(Boolean))];
  const names = new Map((await Members.find({ _id: { $in: ids } }, { fields: { name: 1 } }).fetchAsync()).map((m) => [m._id, m.name]));
  const events = await eventsOfSemester(semester);
  const soFar = events.filter((e) => e.start <= now).map((e) => e._id);
  const attended = await EventRegistrations.find(
    { eventId: { $in: soFar }, memberId: { $in: enrolments.map((e) => e.memberId) }, state: 'attended' },
    { fields: { memberId: 1 } },
  ).fetchAsync();
  const count = new Map();
  for (const r of attended) count.set(r.memberId, (count.get(r.memberId) || 0) + 1);
  return enrolments
    .map((e) => ({
      _id: e._id, memberId: e.memberId, name: names.get(e.memberId) || '',
      payerName: e.payerMemberId && e.payerMemberId !== e.memberId ? names.get(e.payerMemberId) || null : null,
      fee: feeStatus(e, semester), paymentId: e.paymentId || null,
      attended: count.get(e.memberId) || 0, eventsSoFar: soFar.length,
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'sv'));
};

// --- Paying for a semester in the web shop --------------------------------

/**
 * The semester a purchase of `item` is for: one taking enrolments that uses
 * the item, `semesterId` if it is one, else the first to end. Null when none.
 */
export const semesterForItem = async (item, semesterId = null, now = new Date()) => {
  const open = openSemesters(await Semesters.find({ storeItemId: item._id }, { sort: { start: 1 } }).fetchAsync(), now);
  return open.find((s) => s._id === semesterId) || open[0] || null;
};

/**
 * Whom `member` may pay a semester's fee for (enrolChoices), each with
 * whether they are enrolled and whether their fee is paid.
 *
 * @returns {Promise<Array<{ _id, name, enrolled: boolean, paid: boolean }>>}
 */
export const payChoices = async (semester, member) => {
  const choices = await enrolChoices(member);
  const enrolments = await CourseEnrolments.find({ semesterId: semester._id, memberId: { $in: choices.map((m) => m._id) } }).fetchAsync();
  const byMember = new Map(enrolments.map((e) => [e.memberId, e]));
  return choices.map((m) => ({
    _id: m._id, name: m.name, enrolled: byMember.has(m._id),
    paid: feeStatus(byMember.get(m._id), semester, { forFamily: true }) !== 'unpaid' && byMember.has(m._id),
  }));
};

/** Check whom a semester's fee is paid for: among the buyer's choices, at least one, each enrolled and none paid already. */
export const checkParticipants = async (semester, member, participantIds) => {
  const unique = [...new Set(participantIds || [])];
  if (!unique.length) throw new Meteor.Error('no-participants', 'Choose whom you pay for');
  const choices = await payChoices(semester, member);
  for (const id of unique) {
    const choice = choices.find((c) => c._id === id);
    if (!choice) throw new Meteor.Error('not-yours', 'You may pay for yourself and your family');
    if (!choice.enrolled) throw new Meteor.Error('not-enrolled', `${choice.name} is not enrolled in the semester`);
    if (choice.paid) throw new Meteor.Error('paid', `${choice.name} is paid for already`);
  }
  return unique;
};

/**
 * What a semester's fee paid for, to show with the payment: the course, the
 * semester and the participants' names; null for a payment of no semester.
 */
export const paidSemesterSummary = async (payment) => {
  if (!payment?.courseSemesterId) return null;
  const semester = await Semesters.findOneAsync(payment.courseSemesterId);
  if (!semester) return null;
  const course = await Workshops.findOneAsync(semester.courseId, { fields: { name: 1 } });
  const names = new Map((await Members.find({ _id: { $in: payment.participantIds || [] } }, { fields: { name: 1 } }).fetchAsync()).map((m) => [m._id, m.name]));
  return {
    courseId: semester.courseId, courseName: course?.name || null, semesterName: semester.name,
    participants: (payment.participantIds || []).map((id) => names.get(id) || id),
  };
};

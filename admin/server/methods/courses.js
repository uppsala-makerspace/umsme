import { Meteor } from 'meteor/meteor';
import { check, Match } from 'meteor/check';
import { Semesters } from '/imports/common/collections/semesters';
import { CourseEnrolments } from '/imports/common/collections/courseEnrolments';
import { StoreItems } from '/imports/common/collections/storeItems';
import { requireRole, DOMAIN_ROLES } from '/imports/common/server/authz';
import { memberForUser } from '/imports/common/server/memberForUser';
import {
  courseOf, semestersOf, createSemester, updateSemester, removeSemester, enrol, unenrol, setFeeWaived, roster,
} from '/imports/common/server/courses/courses';

/**
 * A course's semesters and participants in admin, for admin and board (the
 * workshops' roles): as the course's steering group keeps them in the app
 * (common/server/courses/courses.js), with whose fee is paid, waived or not.
 */

const roles = DOMAIN_ROLES.workshops;
const as = (context) => ({ userId: context.userId });

const SemesterFields = {
  name: { sv: String, en: Match.Optional(Match.Maybe(String)) },
  start: Date,
  end: Date,
  storeItemId: Match.Optional(Match.Maybe(String)),
  enrolmentOpen: Boolean,
};

Meteor.methods({
  /** A course's semesters, latest first, and the items a fee may be paid with. */
  async 'courses.semesters'(courseId) {
    check(courseId, String);
    await requireRole(this.userId, roles);
    await courseOf(courseId);
    return {
      semesters: await semestersOf(courseId),
      storeItems: (await StoreItems.find({ status: 'available' }, { fields: { code: 1, name: 1, price: 1 }, sort: { code: 1 } }).fetchAsync()),
    };
  },
  async 'courses.saveSemester'(courseId, semesterId, fields) {
    check(courseId, String);
    check(semesterId, Match.Maybe(String));
    check(fields, SemesterFields);
    await requireRole(this.userId, roles);
    if (semesterId) {
      const semester = await Semesters.findOneAsync(semesterId);
      if (!semester || semester.courseId !== courseId) throw new Meteor.Error('not-found', 'No such semester');
      await updateSemester(semesterId, fields, as(this));
      return semesterId;
    }
    return createSemester(courseId, fields, as(this));
  },
  async 'courses.removeSemester'(semesterId) {
    check(semesterId, String);
    await requireRole(this.userId, roles);
    await removeSemester(semesterId, as(this));
  },
  /** A semester's participants: who pays, the fee's status, how often they came. */
  async 'courses.roster'(semesterId) {
    check(semesterId, String);
    await requireRole(this.userId, roles);
    return roster(semesterId);
  },
  async 'courses.addParticipant'(semesterId, memberId) {
    check(semesterId, String);
    check(memberId, String);
    await requireRole(this.userId, roles);
    const by = await memberForUser(await Meteor.userAsync());
    await enrol(semesterId, memberId, { by, manage: true, ...as(this) });
  },
  async 'courses.removeEnrolment'(enrolmentId) {
    check(enrolmentId, String);
    await requireRole(this.userId, roles);
    await unenrol(enrolmentId, { manage: true, ...as(this) });
  },
  async 'courses.setFeeWaived'(enrolmentId, waived) {
    check(enrolmentId, String);
    check(waived, Boolean);
    await requireRole(this.userId, roles);
    if (!(await CourseEnrolments.findOneAsync(enrolmentId))) throw new Meteor.Error('not-found', 'No such enrolment');
    await setFeeWaived(enrolmentId, waived, as(this));
  },
});

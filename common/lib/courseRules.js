import { zonedDayAt } from "./days";

/**
 * Courses (kursverksamhet): semesters one enrols in as a whole, apart from
 * paying for them. Pure rules, for the client and the server; the data is in
 * common/server/courses/.
 */

/** The end of a semester: midnight after its last day, Swedish time. */
export const semesterEndsAt = (semester) => zonedDayAt(semester.end, 1);

/** Whether `date` falls within the semester, its first and last days included. */
export const inSemester = (semester, date) => date >= semester.start && date < semesterEndsAt(semester);

/** The semester a date falls in, or null. */
export const semesterOn = (semesters, date) => semesters.find((s) => inSemester(s, date)) || null;

/** The semesters taking enrolments: open, and not over. */
export const openSemesters = (semesters, now = new Date()) =>
  semesters.filter((s) => s.enrolmentOpen && now < semesterEndsAt(s));

/**
 * Whom a member may enrol, or pay for: the payer of a family, themselves and
 * the family's members; anyone else, themselves only.
 *
 * @param {object} member  the one enrolling
 * @param {object[]} family  the members whose `infamily` is theirs
 */
export const participantChoices = (member, family = []) =>
  (member?.family && !member.infamily ? [member, ...family] : [member]).filter(Boolean);

/**
 * Where an enrolment stands with its fee: `free` (the semester has no store
 * item), `paid`, `waived` (seen by the steering group and admin) or `unpaid`.
 * For the family a waived fee is nothing to pay: `free`.
 */
export const feeStatus = (enrolment, semester, { forFamily = false } = {}) => {
  if (!semester?.storeItemId) return "free";
  if (enrolment?.paymentId) return "paid";
  if (enrolment?.feeWaived) return forFamily ? "free" : "waived";
  return "unpaid";
};

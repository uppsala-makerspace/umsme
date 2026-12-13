import assert from 'assert';
import { Members } from '/imports/common/collections/members';
import { Workshops } from '/imports/common/collections/workshops';
import { Groups } from '/imports/common/collections/groups';
import { Activities } from '/imports/common/collections/activities';
import { Events } from '/imports/common/collections/events';
import { EventRegistrations } from '/imports/common/collections/eventRegistrations';
import { Memberships } from '/imports/common/collections/memberships';
import { Semesters } from '/imports/common/collections/semesters';
import { CourseEnrolments } from '/imports/common/collections/courseEnrolments';
import { StoreItems } from '/imports/common/collections/storeItems';
import { Payments } from '/imports/common/collections/payments';
import { removePayment } from '/imports/common/server/payments/payments';
import { zonedDate } from '/imports/common/lib/days';
import { semesterOn, openSemesters, participantChoices, feeStatus } from '/imports/common/lib/courseRules';
import { tracksAttendance } from '/imports/common/lib/activityRules';
import {
  createSemester, removeSemester, enrol, unenrol, setFeeWaived, enrolmentsFromPayment, roster, courseIdOfEvent, payChoices, checkParticipants,
} from '/imports/common/server/courses/courses';
import { register, markAttended } from '/imports/common/server/activities/registrations';
import { mergeMembers } from '/imports/common/server/members/merge';

// Courses: semesters one enrols in as a whole, apart from paying; attendance
// at a course's events from the semester's participants. Raw inserts for the
// fixtures; the functions under test go through the schema.
const prefix = 'crs-';
const raw = (c) => c.rawCollection();
const DAY = 86400000;
const opts = { userId: 'u1' };

describe('course rules', function () {
  const vt = { _id: 'vt', start: zonedDate(2099, 0, 10), end: zonedDate(2099, 4, 31), enrolmentOpen: true };
  const ht = { _id: 'ht', start: zonedDate(2099, 7, 20), end: zonedDate(2099, 11, 15), enrolmentOpen: false };

  it('finds the semester a day falls in, its first and last days included', function () {
    assert.strictEqual(semesterOn([vt, ht], zonedDate(2099, 0, 10, 9))._id, 'vt');
    assert.strictEqual(semesterOn([vt, ht], zonedDate(2099, 4, 31, 23, 30))._id, 'vt');
    assert.strictEqual(semesterOn([vt, ht], zonedDate(2099, 5, 1, 0, 0)), null);
  });

  it('takes enrolments while open and not over', function () {
    assert.deepStrictEqual(openSemesters([vt, ht], zonedDate(2099, 2, 1)).map((s) => s._id), ['vt']);
    assert.deepStrictEqual(openSemesters([vt], zonedDate(2099, 5, 2)), []);
  });

  it('lets a family\'s payer choose the family, anyone else themselves', function () {
    const payer = { _id: 'p', family: true };
    assert.deepStrictEqual(participantChoices(payer, [{ _id: 'c' }]).map((m) => m._id), ['p', 'c']);
    assert.deepStrictEqual(participantChoices({ _id: 'c', family: true, infamily: 'p' }, [{ _id: 'x' }]).map((m) => m._id), ['c']);
    assert.deepStrictEqual(participantChoices({ _id: 's' }).map((m) => m._id), ['s']);
  });

  it('tells the fee\'s status, a waived one only to the course', function () {
    const costs = { storeItemId: 'i' };
    assert.strictEqual(feeStatus({}, {}), 'free');
    assert.strictEqual(feeStatus({ paymentId: 'x' }, costs), 'paid');
    assert.strictEqual(feeStatus({ feeWaived: true }, costs), 'waived');
    assert.strictEqual(feeStatus({ feeWaived: true }, costs, { forFamily: true }), 'free');
    assert.strictEqual(feeStatus({}, costs), 'unpaid');
  });

  it('keeps attendance for an event of a course without registration', function () {
    assert.strictEqual(tracksAttendance({ registration: 'none' }), false);
    assert.strictEqual(tracksAttendance({ registration: 'none', courseId: 'c' }), true);
  });
});

describe('courses', function () {
  const now = new Date();
  const ids = {};

  const cleanUp = async () => {
    for (const c of [Members, Workshops, Groups, Activities, Events, Memberships, StoreItems, Semesters, Payments]) {
      await raw(c).deleteMany({ _id: { $regex: `^${prefix}` } });
    }
    await raw(CourseEnrolments).deleteMany({ courseId: { $regex: `^${prefix}` } });
    await raw(EventRegistrations).deleteMany({ eventId: { $regex: `^${prefix}` } });
  };

  beforeEach(async function () {
    await cleanUp();
    await raw(Groups).insertOne({ _id: `${prefix}group`, name: { sv: 'Styrgrupp' }, type: 'steering' });
    await raw(Workshops).insertOne({ _id: `${prefix}course`, name: { sv: 'Lördagskurser' }, kind: 'course', status: 'established', groupId: `${prefix}group` });
    await raw(StoreItems).insertOne({ _id: `${prefix}fee`, code: 'crsfee', name: { sv: 'Avgift' }, price: 300, status: 'available', bookkeepingAccount: '1' });
    const end = new Date(now.getTime() + 300 * DAY);
    await raw(Members).insertMany([
      { _id: `${prefix}payer`, mid: '98001', name: 'Pia', family: true, member: end },
      { _id: `${prefix}kid`, mid: '98002', name: 'Kid', infamily: `${prefix}payer`, family: true, member: end },
      { _id: `${prefix}other`, mid: '98003', name: 'Otto', member: end },
    ]);
    await raw(Memberships).insertMany([
      { _id: `${prefix}ms`, mid: `${prefix}payer`, start: new Date(now.getTime() - 30 * DAY), memberend: end, type: 'member', family: true, amount: 300 },
      { _id: `${prefix}ms2`, mid: `${prefix}other`, start: new Date(now.getTime() - 30 * DAY), memberend: end, type: 'member', amount: 300 },
    ]);
    ids.semester = await createSemester(`${prefix}course`, {
      name: { sv: 'VT' }, start: new Date(now.getTime() - 10 * DAY), end: new Date(now.getTime() + 60 * DAY), storeItemId: `${prefix}fee`, enrolmentOpen: true,
    }, opts);
    await raw(Activities).insertOne({ _id: `${prefix}act`, name: { sv: 'Blender' }, groupId: `${prefix}group`, registration: 'none' });
    await raw(Activities).insertOne({ _id: `${prefix}cook`, name: { sv: 'Mat' }, groupId: `${prefix}group`, registration: 'required', maxSeats: 4 });
    await raw(Events).insertMany([
      { _id: `${prefix}ev`, activityId: `${prefix}act`, start: new Date(now.getTime() - 30 * 60000), end: new Date(now.getTime() + 3600000), status: 'confirmed' },
      { _id: `${prefix}cookev`, activityId: `${prefix}cook`, start: new Date(now.getTime() + 2 * DAY), end: new Date(now.getTime() + 2 * DAY + 3600000), status: 'confirmed', seatsTaken: 0 },
    ]);
  });

  afterEach(cleanUp);

  it('enrols a family\'s members without paying, once, and only one\'s own', async function () {
    const payer = await Members.findOneAsync(`${prefix}payer`);
    await enrol(ids.semester, `${prefix}kid`, { by: payer, ...opts });
    await assert.rejects(enrol(ids.semester, `${prefix}kid`, { by: payer, ...opts }), /already-enrolled/);
    await assert.rejects(enrol(ids.semester, `${prefix}other`, { by: payer, ...opts }), /not-yours/);
    const enrolment = await CourseEnrolments.findOneAsync({ semesterId: ids.semester, memberId: `${prefix}kid` });
    assert.strictEqual(enrolment.paymentId, undefined);
    assert.strictEqual(enrolment.payerMemberId, `${prefix}payer`);
    assert.deepStrictEqual((await payChoices(await Semesters.findOneAsync(ids.semester), payer)).map((c) => [c._id, c.enrolled, c.paid]),
      [[`${prefix}payer`, false, false], [`${prefix}kid`, true, false]]);
    // Only the enrolled are paid for.
    const semester = await Semesters.findOneAsync(ids.semester);
    assert.deepStrictEqual(await checkParticipants(semester, payer, [`${prefix}kid`]), [`${prefix}kid`]);
    await assert.rejects(checkParticipants(semester, payer, [`${prefix}kid`, `${prefix}payer`]), /not-enrolled/);
  });

  it('joins a payment to the enrolments, enrolling who was not; a paid one is taken back only by the course', async function () {
    const payer = await Members.findOneAsync(`${prefix}payer`);
    await enrol(ids.semester, `${prefix}kid`, { by: payer, ...opts });
    await enrolmentsFromPayment({ _id: `${prefix}pay`, member: `${prefix}payer`, date: now, courseSemesterId: ids.semester, participantIds: [`${prefix}kid`, `${prefix}payer`] });
    const both = await CourseEnrolments.find({ semesterId: ids.semester }).fetchAsync();
    assert.deepStrictEqual(both.map((e) => e.paymentId), [`${prefix}pay`, `${prefix}pay`]);
    const kid = both.find((e) => e.memberId === `${prefix}kid`);
    await assert.rejects(unenrol(kid._id, { by: payer, ...opts }), /paid/);
    await unenrol(kid._id, { manage: true, ...opts });
    assert.strictEqual(await CourseEnrolments.findOneAsync(kid._id), undefined);
  });

  it('leaves a fee unpaid again when its payment is removed', async function () {
    const payer = await Members.findOneAsync(`${prefix}payer`);
    const kid = await enrol(ids.semester, `${prefix}kid`, { by: payer, ...opts });
    const me = await enrol(ids.semester, `${prefix}payer`, { by: payer, ...opts });
    await raw(Payments).insertOne({ _id: `${prefix}pay`, type: 'swish', amount: 600, date: now, member: `${prefix}payer`, courseSemesterId: ids.semester, participantIds: [`${prefix}kid`, `${prefix}payer`] });
    await enrolmentsFromPayment(await Payments.findOneAsync(`${prefix}pay`));
    assert.strictEqual((await CourseEnrolments.findOneAsync(kid)).paymentId, `${prefix}pay`);
    await removePayment(`${prefix}pay`, opts);
    assert.strictEqual((await CourseEnrolments.findOneAsync(kid)).paymentId, undefined);
    assert.strictEqual((await CourseEnrolments.findOneAsync(me)).paymentId, undefined);
  });

  it('waives a fee, shown as such to the course, and keeps a semester with enrolments', async function () {
    const payer = await Members.findOneAsync(`${prefix}payer`);
    const id = await enrol(ids.semester, `${prefix}kid`, { by: payer, ...opts });
    await setFeeWaived(id, true, opts);
    assert.strictEqual((await roster(ids.semester))[0].fee, 'waived');
    await assert.rejects(removeSemester(ids.semester, opts), /has-enrolments/);
  });

  it('a free semester enrols with nothing to pay', async function () {
    const free = await createSemester(`${prefix}course`, { name: { sv: 'Gratis' }, start: new Date(now.getTime() - DAY), end: new Date(now.getTime() + DAY), enrolmentOpen: true }, opts);
    const id = await enrol(free, `${prefix}other`, { by: await Members.findOneAsync(`${prefix}other`), ...opts });
    assert.strictEqual(feeStatus(await CourseEnrolments.findOneAsync(id), await Semesters.findOneAsync(free)), 'free');
    await removeSemester(free, opts).catch(() => {});
    await raw(CourseEnrolments).deleteMany({ semesterId: free });
    await raw(Semesters).deleteMany({ _id: free });
  });

  it('knows an event of the course through its group, and counts who came from the semester\'s list', async function () {
    const payer = await Members.findOneAsync(`${prefix}payer`);
    assert.strictEqual(await courseIdOfEvent({ activityId: `${prefix}act` }, await Activities.findOneAsync(`${prefix}act`)), `${prefix}course`);
    await enrol(ids.semester, `${prefix}kid`, { by: payer, ...opts });
    // Not enrolled: neither marked nor signed up.
    await assert.rejects(markAttended(`${prefix}ev`, `${prefix}other`, true, opts), /not-enrolled/);
    await markAttended(`${prefix}ev`, `${prefix}kid`, true, opts);
    const marked = await EventRegistrations.findOneAsync({ eventId: `${prefix}ev`, memberId: `${prefix}kid` });
    assert.strictEqual(marked.state, 'attended');
    assert.strictEqual(marked.roster, true);
    assert.deepStrictEqual((await roster(ids.semester)).map((p) => [p.attended, p.eventsSoFar]), [[1, 1]]);
    // Taken back, the row goes.
    await markAttended(`${prefix}ev`, `${prefix}kid`, false, opts);
    assert.strictEqual(await EventRegistrations.findOneAsync({ eventId: `${prefix}ev`, memberId: `${prefix}kid` }), undefined);
  });

  it('lets only the semester\'s participants sign up for an event of the course', async function () {
    const payer = await Members.findOneAsync(`${prefix}payer`);
    await enrol(ids.semester, `${prefix}kid`, { by: payer, ...opts });
    await assert.rejects(register(`${prefix}cookev`, `${prefix}other`, opts), /not-enrolled/);
    assert.strictEqual(await register(`${prefix}cookev`, `${prefix}kid`, opts), 'approved');
  });

  it('a merge moves an enrolment, keeping the paid one', async function () {
    await raw(Members).insertOne({ _id: `${prefix}dup`, mid: '98004', name: 'Kid again' });
    await raw(CourseEnrolments).insertMany([
      { _id: `${prefix}e1`, semesterId: ids.semester, courseId: `${prefix}course`, memberId: `${prefix}dup`, paymentId: 'p1', enrolledAt: now },
      { _id: `${prefix}e2`, semesterId: ids.semester, courseId: `${prefix}course`, memberId: `${prefix}other`, enrolledAt: now },
    ]);
    await mergeMembers(await Members.findOneAsync(`${prefix}dup`), await Members.findOneAsync(`${prefix}other`), opts);
    const left = await CourseEnrolments.find({ semesterId: ids.semester }).fetchAsync();
    assert.deepStrictEqual(left.map((e) => [e._id, e.memberId, e.paymentId]), [[`${prefix}e1`, `${prefix}other`, 'p1']]);
  });
});

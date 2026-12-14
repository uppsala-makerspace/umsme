import { Meteor } from 'meteor/meteor';
import { Activities } from '/imports/common/collections/activities';
import { Events } from '/imports/common/collections/events';
import { EventRegistrations } from '/imports/common/collections/eventRegistrations';
import { ActivityInterests } from '/imports/common/collections/activityInterests';
import { recordChange } from '/imports/common/server/auditLog';
import {
  HOLDING, PENDING, resolveEvent, registrationOpen, statusFor, seatsLeft,
  mayWithdraw, mayTakeSeat, mayCheckIn, checkInApplies, checkInWindow, checkInClosed, lastCallDue, takesRegistrations, registerAgainAt,
  attendanceOpen, hasStarted, attendanceClosable, attendanceReopenable, labOnly,
} from '/imports/common/lib/activityRules';
import { Certificates } from '/imports/common/collections/certificates';
import { canCertify } from '/imports/common/server/certificates/canCertify';
import { Attestations } from '/imports/common/collections/attestations';
import { findMissingPrerequisites, metCertificateIds } from '/imports/common/lib/rules';
import { Members } from '/imports/common/collections/members';
import { hasValidCertificate } from './certificates';
import { hasLabNow } from './eventPayments';
import * as notify from './notify';
import { courseIdOfEvent, semesterOfEvent, isEnrolled } from '/imports/common/server/courses/courses';

/**
 * Registrations to events, the queue, check-in and attendance
 * (plan/activities.md, stages 2 and 3). Who may act is the caller's to check
 * (a member for themselves, an event's hosts and board/admin for attendance);
 * these functions keep the data whole and tell those concerned.
 *
 * Seats are counted on the event (`seatsTaken`, the registrations in HOLDING)
 * and taken with a conditional increment, so two members can never get the
 * last seat: whoever's update lands first has it.
 */

const DOMAIN = 'eventRegistrations';

/** An event as it applies, resolved against its activity. */
export const resolvedEvent = async (eventId) => {
  const event = await Events.findOneAsync(eventId);
  if (!event) throw new Meteor.Error('not-found', 'No such event');
  const activity = event.activityId ? await Activities.findOneAsync(event.activityId) : null;
  const resolved = resolveEvent(event, activity);
  // An event of a course keeps attendance from the semester's participants (tracksAttendance).
  const courseId = await courseIdOfEvent(resolved, activity);
  return { event, activity, resolved: courseId ? { ...resolved, courseId } : resolved };
};

/**
 * At an event of a course, only the semester's participants sign up, are
 * marked as come or are added: one not enrolled in the semester it falls in
 * is refused (common/server/courses/courses.js).
 */
const requireEnrolled = async (resolved, memberId) => {
  const semester = await semesterOfEvent(resolved.courseId, resolved.start);
  if (!(await isEnrolled(semester?._id, memberId))) {
    throw new Meteor.Error('not-enrolled', 'The events of the course are for those enrolled in the semester');
  }
};

/** Take a seat if one is free: true when taken. */
const takeSeatOf = async (resolved) => {
  const room = resolved.maxSeats
    ? { $or: [{ seatsTaken: { $exists: false } }, { seatsTaken: { $lt: resolved.maxSeats } }] }
    : {};
  return (await Events.updateAsync({ _id: resolved._id, ...room }, { $inc: { seatsTaken: 1 } })) === 1;
};

const releaseSeats = (eventId, count = 1) =>
  (count > 0 ? Events.updateAsync({ _id: eventId }, { $inc: { seatsTaken: -count } }) : null);

const setState = async (registration, state, { userId, now = new Date(), extra = {} } = {}) => {
  await EventRegistrations.updateAsync(registration._id, { $set: { state, stateChangedAt: now, ...extra } });
  await recordChange({
    userId, domain: DOMAIN, action: state, docId: registration._id,
    before: registration, after: { ...registration, state, stateChangedAt: now, ...extra },
  });
};

/**
 * When a seat has been taken: an event waiting for its fewest participants
 * becomes confirmed once enough have one, and its hosts are told.
 */
const settleStatus = async (eventId) => {
  const { event, resolved } = await resolvedEvent(eventId);
  const status = statusFor({ event: resolved, seatsTaken: event.seatsTaken || 0, current: event.status });
  if (status !== event.status) {
    await Events.updateAsync(eventId, { $set: { status } });
    if (status === 'confirmed') await notify.eventConfirmed({ ...resolved, status });
  }
};

/** Seats freed at once (one withdrawal, or a deadline's missed check-ins): one message to the queue. */
const offerFreedSeats = async (eventId, freed) => {
  if (freed < 1) return;
  const queued = await EventRegistrations.find({ eventId, state: 'queued' }).fetchAsync();
  if (queued.length) {
    const { resolved } = await resolvedEvent(eventId);
    await notify.seatsFreed(resolved, queued, freed);
  }
};

/**
 * Sign a member up for an event: a seat when one is free, else the queue
 * when the event has one. A member signed up before and withdrawn, or whose
 * event was called off and on again, signs up anew.
 *
 * @param {{ info?: string, userId: string, override?: boolean }} options
 *   With `override` (board/admin adding someone) neither the certificate, the
 *   lab membership (participants lab) nor the information is asked for, and it may be after the event's day.
 *   Others may sign up until the end of the day the event starts
 *   (registrationOpen), after the start for a seat only.
 * @returns {Promise<string>} the registration's state: approved, checkedIn or queued
 */
export const register = async (eventId, memberId, { info = '', userId, override = false, now = new Date() }) => {
  const { resolved } = await resolvedEvent(eventId);
  if (!takesRegistrations(resolved) || resolved.status === 'cancelled') {
    throw new Meteor.Error('closed', 'The event takes no registrations');
  }
  if (!override && !registrationOpen(resolved, now)) throw new Meteor.Error('closed', 'Registration has closed');
  if (!override && resolved.courseId) await requireEnrolled(resolved, memberId);
  const text = (info || '').trim();
  if (!override && resolved.infoRequired && !text) throw new Meteor.Error('info-required', 'The event asks for some information');
  if (!override && resolved.requiredCertificateId && !(await hasValidCertificate(memberId, resolved.requiredCertificateId, now))) {
    throw new Meteor.Error('certificate-required', 'The event asks for a certificate you do not hold');
  }
  if (!override && labOnly(resolved) && !(await hasLabNow(await Members.findOneAsync(memberId), now))) {
    throw new Meteor.Error('lab-required', 'The event is for lab members only');
  }
  const existing = await EventRegistrations.findOneAsync({ eventId, memberId });
  if (existing && [...PENDING, 'attended'].includes(existing.state)) {
    throw new Meteor.Error('registered', 'Already registered');
  }
  if (!override && registerAgainAt(existing, now)) {
    throw new Meteor.Error('too-soon', 'You gave up your seat a moment ago; sign up again later');
  }

  // A free seat goes to whoever comes first; the queue has no precedence, it is told when seats free up.
  // Once it has started (one may sign up for the rest of its day) there is no queue to wait in.
  const queue = resolved.queueAllowed && !hasStarted(resolved, now);
  let state = (await takeSeatOf(resolved)) ? 'approved' : (queue ? 'queued' : 'full');
  if (state === 'full') throw new Meteor.Error('full', 'The event is full');
  // So near the start that check-in has closed: taking the seat is the commitment.
  if (state === 'approved' && checkInClosed(resolved, now)) state = 'checkedIn';

  const fields = { state, stateChangedAt: now, registeredAt: now, ...(text ? { info: text } : {}) };
  let registrationId;
  if (existing) {
    registrationId = existing._id;
    await EventRegistrations.updateAsync(existing._id, { $set: fields, $unset: { seatReleasedAt: '', ...(text ? {} : { info: '' }) } });
  } else {
    registrationId = await EventRegistrations.insertAsync({ eventId, memberId, ...fields });
  }
  await recordChange({ userId, domain: DOMAIN, action: 'register', docId: registrationId, before: existing || null, after: { eventId, memberId, ...fields } });
  if (HOLDING.includes(state)) await settleStatus(eventId);
  await notify.registered(resolved, { _id: registrationId, memberId, state });
  return state;
};

const registrationOf = async (eventId, memberId) => {
  const registration = await EventRegistrations.findOneAsync({ eventId, memberId });
  if (!registration) throw new Meteor.Error('not-found', 'Not registered');
  return registration;
};

/**
 * Withdraw: the seat goes to the queue, which is told, and the member may not
 * sign up again for a while (registerAgainAt); a place in the queue just ends.
 */
export const withdraw = async (eventId, memberId, { userId, now = new Date(), override = false }) => {
  const { resolved } = await resolvedEvent(eventId);
  const registration = await registrationOf(eventId, memberId);
  if (!mayWithdraw(registration, resolved, now) && !(override && PENDING.includes(registration.state))) {
    throw new Meteor.Error('closed', 'It is too late to withdraw');
  }
  const heldSeat = HOLDING.includes(registration.state);
  await setState(registration, 'withdrawn', { userId, now, extra: heldSeat ? { seatReleasedAt: now } : {} });
  if (heldSeat) {
    await releaseSeats(eventId);
    await offerFreedSeats(eventId, 1);
  }
};

/**
 * A queued member takes a free seat: first come, first served. After the
 * check-in deadline the seat comes checked in: saying yes so near is the commitment.
 */
export const takeSeat = async (eventId, memberId, { userId, now = new Date() }) => {
  const { resolved } = await resolvedEvent(eventId);
  const registration = await registrationOf(eventId, memberId);
  if (!mayTakeSeat({ registration, event: resolved, seatsTaken: resolved.seatsTaken || 0, now })) {
    throw new Meteor.Error('taken', 'The seat has already been taken');
  }
  if (!(await takeSeatOf(resolved))) throw new Meteor.Error('taken', 'The seat has already been taken');
  const state = checkInClosed(resolved, now) ? 'checkedIn' : 'approved';
  const changed = await EventRegistrations.updateAsync(
    { _id: registration._id, state: 'queued' },
    { $set: { state, stateChangedAt: now } },
  );
  if (changed !== 1) {
    await releaseSeats(eventId);
    throw new Meteor.Error('taken', 'Not in the queue any more');
  }
  await recordChange({ userId, domain: DOMAIN, action: 'takeSeat', docId: registration._id, before: registration, after: { ...registration, state } });
  await settleStatus(eventId);
  return state;
};

/** Check in beforehand: a promise to come, within the window. */
export const checkIn = async (eventId, memberId, { userId, now = new Date() }) => {
  const { resolved } = await resolvedEvent(eventId);
  const registration = await registrationOf(eventId, memberId);
  if (!mayCheckIn(registration, resolved, now)) throw new Meteor.Error('closed', 'Check-in is not open');
  await setState(registration, 'checkedIn', { userId, now });
};

/** The event was called off: everyone with a seat or in the queue is told. */
export const cancelRegistrations = async (eventId, { now = new Date() } = {}) => {
  const pending = await EventRegistrations.find({ eventId, state: { $in: PENDING } }).fetchAsync();
  if (!pending.length) return;
  await EventRegistrations.updateAsync(
    { eventId, state: { $in: PENDING } },
    { $set: { state: 'cancelled', stateChangedAt: now } },
    { multi: true },
  );
  const held = pending.filter((r) => HOLDING.includes(r.state)).length;
  await releaseSeats(eventId, held);
  const { resolved } = await resolvedEvent(eventId);
  await notify.eventCancelled(resolved, pending);
};

/** A new event of an activity: those interested in the activity are told. */
export const announceNewEvent = async (eventId) => {
  const { event, resolved } = await resolvedEvent(eventId);
  if (!event.activityId || event.status === 'cancelled') return;
  const interested = await ActivityInterests.find({ activityId: event.activityId }).fetchAsync();
  if (interested.length) await notify.newEvent(resolved, interested.map((i) => i.memberId));
};

/** Show interest in an activity, or stop: whether one is interested now. */
export const setInterest = async (activityId, memberId, interested) => {
  if (!(await Activities.findOneAsync(activityId, { fields: { _id: 1 } }))) throw new Meteor.Error('not-found', 'No such activity');
  if (interested) {
    if (!(await ActivityInterests.findOneAsync({ activityId, memberId }))) {
      await ActivityInterests.insertAsync({ activityId, memberId, createdAt: new Date() });
    }
  } else {
    await ActivityInterests.removeAsync({ activityId, memberId });
  }
  return interested;
};

// --- Attendance (stage 3) -------------------------------------------------

/**
 * A host marks who came, or takes it back, while the attendance is open
 * (attendanceOpen; to correct it later they open it again). One marked as
 * not having come is back where they were (with a seat); a no-show can be
 * corrected to came. Coming gives no certificate: a host certifies it
 * (certificateRequestFor).
 *
 * @param {{ userId: string, override?: boolean }} options
 *   With `override` (board/admin in admin) also when it is not open.
 */
export const markAttended = async (eventId, memberId, attended, { userId, now = new Date(), override = false }) => {
  const { resolved } = await resolvedEvent(eventId);
  if (resolved.status === 'cancelled') throw new Meteor.Error('closed', 'The event was called off');
  if (!override && !attendanceOpen(resolved, now)) throw new Meteor.Error('closed', 'The attendance is not open');
  // At an event of a course, one of the semester's participants who did not
  // sign up is marked from the semester's list: a row of its own, holding no
  // seat, removed again when taken back.
  if (resolved.courseId) {
    const found = await EventRegistrations.findOneAsync({ eventId, memberId });
    if (!found || found.roster) {
      if (attended) {
        if (found) return;
        if (!override) await requireEnrolled(resolved, memberId);
        const fields = { eventId, memberId, state: 'attended', stateChangedAt: now, registeredAt: now, roster: true };
        const docId = await EventRegistrations.insertAsync(fields);
        await recordChange({ userId, domain: DOMAIN, action: 'attended', docId, after: fields });
      } else if (found) {
        await EventRegistrations.removeAsync(found._id);
        await recordChange({ userId, domain: DOMAIN, action: 'unattended', docId: found._id, before: found });
      }
      return;
    }
  }
  const registration = await registrationOf(eventId, memberId);
  if (attended) {
    if (!['approved', 'checkedIn', 'noShow'].includes(registration.state)) {
      throw new Meteor.Error('bad-state', 'Only someone with a seat can have come');
    }
    // A no-show held no seat in the count any more; coming takes it back.
    if (registration.state === 'noShow') await Events.updateAsync(eventId, { $inc: { seatsTaken: 1 } });
    await setState(registration, 'attended', { userId, now });
  } else {
    if (registration.state !== 'attended') return;
    const state = resolved.attendanceClosedAt ? 'noShow' : 'approved';
    if (state === 'noShow') await releaseSeats(eventId);
    await setState(registration, state, { userId, now });
  }
};

/**
 * A host adds a member who came without a seat, as come, while the attendance
 * is recorded: from the start until it is closed. Neither the membership nor
 * the certificate signing up asks for is asked here, and the seats may run
 * over: they came. One who holds a seat already is marked as come.
 */
export const addAttendee = async (eventId, memberId, { userId, now = new Date(), override = false }) => {
  const { resolved } = await resolvedEvent(eventId);
  if (!attendanceOpen(resolved, now)) throw new Meteor.Error('closed', 'Participants are added while the attendance is recorded');
  if (resolved.courseId && !override) await requireEnrolled(resolved, memberId);
  // At an event of a course, one without a registration is marked from the semester's list.
  if (resolved.courseId && !(await EventRegistrations.findOneAsync({ eventId, memberId }))) {
    await markAttended(eventId, memberId, true, { userId, now, override: true });
    return;
  }
  if (!(await Members.findOneAsync(memberId, { fields: { _id: 1 } }))) throw new Meteor.Error('not-found', 'No such member');
  const existing = await EventRegistrations.findOneAsync({ eventId, memberId });
  if (existing?.state === 'attended') throw new Meteor.Error('registered', 'Already marked as come');
  if (existing && ['approved', 'checkedIn', 'noShow'].includes(existing.state)) {
    await markAttended(eventId, memberId, true, { userId, now });
    return;
  }
  const fields = { state: 'attended', stateChangedAt: now, registeredAt: now };
  let registrationId;
  if (existing) {
    registrationId = existing._id;
    await EventRegistrations.updateAsync(existing._id, { $set: fields, $unset: { seatReleasedAt: '' } });
  } else {
    registrationId = await EventRegistrations.insertAsync({ eventId, memberId, ...fields });
  }
  await Events.updateAsync(eventId, { $inc: { seatsTaken: 1 } });
  await recordChange({ userId, domain: DOMAIN, action: 'addAttendee', docId: registrationId, before: existing || null, after: { eventId, memberId, ...fields } });
};

/**
 * For a host who may certify the certificate an event gives: the request
 * through which they certify one who came, or comment on it, in the
 * certificate's own flow. Their pending request when they have one; else one
 * is made in their name, if they hold its prerequisites, as when they ask.
 *
 * @returns {Promise<string>} the request's (attestation's) id
 */
export const certificateRequestFor = async (eventId, memberId, { userId, certifierMemberId, now = new Date() }) => {
  const { resolved } = await resolvedEvent(eventId);
  const certificate = resolved.targetCertificateId ? await Certificates.findOneAsync(resolved.targetCertificateId) : null;
  if (!certificate) throw new Meteor.Error('no-certificate', 'The event gives no certificate');
  if (!(await canCertify(certifierMemberId, certificate))) throw new Meteor.Error('not-certifier', 'You may not certify this certificate');
  const registration = await registrationOf(eventId, memberId);
  if (registration.state !== 'attended') throw new Meteor.Error('bad-state', 'The certificate is for those who came');
  const held = await Attestations.find({ memberId }).fetchAsync();
  const pending = held.find((a) => a.certificateId === certificate._id && !a.certifierId);
  if (pending) return pending._id;
  if (findMissingPrerequisites(certificate, metCertificateIds(held, now)).length) {
    throw new Meteor.Error('missing-prerequisites', 'The prerequisites are missing');
  }
  const doc = { certificateId: certificate._id, memberId, startDate: now, attempt: 1 };
  const docId = await Attestations.insertAsync(doc);
  await recordChange({ userId, domain: 'attestations', action: 'requestForAttendee', docId, after: doc });
  return docId;
};

/**
 * Close the attendance: whoever still holds a seat without having been
 * marked as come did not come. Only ever done by a host: forgetting to close
 * leaves everyone as they were rather than blaming them.
 */
export const closeAttendance = async (eventId, { userId, now = new Date() }) => {
  const { event, resolved } = await resolvedEvent(eventId);
  if (event.attendanceClosedAt) return 0;
  if (!attendanceClosable(resolved, now)) throw new Meteor.Error('closed', 'The attendance opens on the day of the event');
  const stayed = await EventRegistrations.find({ eventId, state: { $in: ['approved', 'checkedIn'] } }).fetchAsync();
  for (const registration of stayed) await setState(registration, 'noShow', { userId, now });
  await releaseSeats(eventId, stayed.length);
  await Events.updateAsync(eventId, { $set: { attendanceClosedAt: now }, $unset: { attendanceReopenedAt: '' } });
  return stayed.length;
};

/**
 * Open the attendance again, to correct who came: once closed or its day
 * over, until the hosts close it again. Those who did not come stay so until
 * marked as come.
 */
export const reopenAttendance = async (eventId, { userId, now = new Date() }) => {
  const { event, resolved } = await resolvedEvent(eventId);
  if (!attendanceReopenable(resolved, now)) throw new Meteor.Error('closed', 'The attendance is open, or not yet');
  await Events.updateAsync(eventId, { $set: { attendanceReopenedAt: now }, $unset: { attendanceClosedAt: '' } });
  await recordChange({
    userId, domain: 'events', action: 'reopenAttendance', docId: eventId,
    before: { attendanceClosedAt: event.attendanceClosedAt || null }, after: { attendanceReopenedAt: now },
  });
};

// --- Scheduled (stage 3) ---------------------------------------------------

/**
 * The events a job is due for, each claimed once by setting its marker (first,
 * so that a failing send is not repeated every run), with those holding an
 * unchecked seat. `isDue` is asked of the event resolved against its activity.
 */
const claimDue = async ({ marker, query, isDue, applies = checkInApplies }, now) => {
  const claimed = [];
  const events = await Events.find({ status: { $ne: 'cancelled' }, [marker]: { $exists: false }, ...query }).fetchAsync();
  for (const event of events) {
    const activity = event.activityId ? await Activities.findOneAsync(event.activityId) : null;
    const resolved = resolveEvent(event, activity);
    if (!applies(resolved) || !isDue(resolved, event)) continue;
    if ((await Events.updateAsync({ _id: event._id, [marker]: { $exists: false } }, { $set: { [marker]: now } })) !== 1) continue;
    const approved = await EventRegistrations.find({ eventId: event._id, state: 'approved' }).fetchAsync();
    claimed.push({ event, resolved, approved });
  }
  return claimed;
};

/**
 * The events whose check-in has opened and whose seat holders have not been
 * reminded: each one with a seat is told, once per event.
 */
export const sendCheckInReminders = async (now = new Date()) => {
  let sent = 0;
  const due = await claimDue({
    marker: 'checkInReminderSentAt', query: { start: { $gt: now } }, isDue: (resolved) => now >= checkInWindow(resolved).opens,
  }, now);
  for (const { resolved, approved } of due) {
    if (approved.length) await notify.checkInOpen(resolved, approved);
    sent += approved.length;
  }
  return sent;
};

/**
 * Shortly before check-in closes (lastCallDue): those with a seat who have
 * not checked in yet are reminded again, once per event.
 */
export const sendCheckInLastCalls = async (now = new Date()) => {
  let sent = 0;
  const due = await claimDue({
    marker: 'checkInLastCallSentAt',
    query: { start: { $gt: now }, checkInReminderSentAt: { $exists: true } },
    isDue: (resolved, event) => lastCallDue(resolved, event.checkInReminderSentAt, now),
  }, now);
  for (const { resolved, approved } of due) {
    if (approved.length) await notify.checkInLastCall(resolved, approved);
    sent += approved.length;
  }
  return sent;
};

/**
 * The events whose check-in deadline has passed: who has a seat and did not
 * check in loses it (missedCheckIn), and the queue is offered the seats in
 * one message. Once per event.
 */
export const passCheckInDeadlines = async (now = new Date()) => {
  let missed = 0;
  const due = await claimDue({
    marker: 'checkInDeadlinePassedAt',
    query: { start: { $gt: new Date(now.getTime() - 7 * 86400000) } },
    isDue: (resolved) => now >= checkInWindow(resolved).closes,
  }, now);
  for (const { event, resolved, approved: late } of due) {
    for (const registration of late) await setState(registration, 'missedCheckIn', { userId: null, now });
    await releaseSeats(event._id, late.length);
    if (late.length) await notify.missedCheckIn(resolved, late);
    if (resolved.start > now) await offerFreedSeats(event._id, late.length);
    missed += late.length;
  }
  return missed;
};

// --- Reminders before the event ------------------------------------------------

const HOUR = 3600000;
export const REMINDER_DAY_BEFORE_MS = 24 * HOUR;
export const REMINDER_SOON_MS = 2 * HOUR;
const COMING = ['approved', 'checkedIn'];

/**
 * Remind those with a seat and the hosts before an event: 24 hours before and
 * two hours before, each once per event. An event with check-in does without
 * the participants' day-before reminder: its check-in message is that. A
 * day-before reminder that is due only when the two-hour one is too (an event
 * put up, or first seen, late) is marked done unsent, so that nobody gets two
 * at once. Returns how many messages went out.
 */
export const sendEventReminders = async (now = new Date()) => {
  let sent = 0;
  const remind = async ({ marker, within, toParticipants, toHosts, skip = () => false }) => {
    const due = await claimDue({
      marker,
      query: { start: { $gt: now, $lte: new Date(now.getTime() + within) } },
      isDue: () => true,
      applies: () => true,
    }, now);
    for (const { event, resolved } of due) {
      if (skip(resolved)) continue;
      const coming = await EventRegistrations.find({ eventId: event._id, state: { $in: COMING } }).fetchAsync();
      const queued = await EventRegistrations.find({ eventId: event._id, state: 'queued' }).countAsync();
      const hosts = event.hostMemberIds || [];
      if (hosts.length) {
        await toHosts(resolved, { participants: coming.length, seats: resolved.maxSeats || null, queued });
        sent += hosts.length;
      }
      const participants = toParticipants(resolved) ? coming : [];
      if (participants.length) {
        await notify[toParticipants(resolved)](resolved, participants);
        sent += participants.length;
      }
    }
  };
  await remind({
    marker: 'reminderDayBeforeSentAt',
    within: REMINDER_DAY_BEFORE_MS,
    // Too late for the day before: the two-hour one goes instead.
    skip: (resolved) => resolved.start.getTime() - now.getTime() <= REMINDER_SOON_MS,
    toParticipants: (resolved) => (checkInApplies(resolved) ? null : 'reminderDayBefore'),
    toHosts: notify.hostDayBefore,
  });
  await remind({
    marker: 'reminderSoonSentAt',
    within: REMINDER_SOON_MS,
    toParticipants: () => 'reminderSoon',
    toHosts: notify.hostSoon,
  });
  return sent;
};

/** How many seats an event has left; Infinity without a limit. */
export const seatsLeftOf = (resolved) => seatsLeft(resolved, resolved.seatsTaken || 0);

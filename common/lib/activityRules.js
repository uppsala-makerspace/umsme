/**
 * Pure (client + server safe) rules for activities and their events, per
 * plan/activities.md. An activity is something we usually do; an event is one
 * time it happens, of an activity or free-standing. Who may do what builds on
 * the group rules: editing an activity is editing its group, booking an event
 * is for every active member of the group, and board and admin always may.
 */
import { mayEditGroup } from "./groupRules";
import { zonedDayAt } from "./days";

export const EVENT_STATUSES = ["awaiting", "confirmed", "cancelled"];

// The language an activity or an event is held in: Swedish, English, one of
// the two for the whole group as those who come need (an introduction), or
// both, the host speaking either with each one (an open evening).
export const LANGUAGES = ["sv", "en", "svOrEn", "svAndEn"];

// Who may create and change an activity's events: every active member of
// its group, or only those who may change the activity (mayEditActivity).
export const EVENT_BOOKERS = ["groupMembers", "activityEditors"];

// The fields an event shares with an activity: on an event of an activity
// they override the activity's, on a free-standing one they are its own.
// groupId is not among them: an event of an activity is always the activity's group's.
export const SHARED_FIELDS = [
  "name",
  "description",
  "categoryId",
  "language",
  "imageFileId",
  "imageMimeType",
  "workshopId",
  "spaceId",
  "slackChannel",
  "contactEmail",
  "durationMinutes",
  "memberStoreItemId",
  "nonMemberStoreItemId",
  "participants",
  "published",
  "hostsPublished",
  "registration",
  "minSeats",
  "maxSeats",
  "queueAllowed",
  "infoRequired",
  "infoPlaceholder",
  "requiredCertificateId",
  "targetCertificateId",
  "checkIn",
  "checkInOpensDaysBefore",
  "checkInOpensAt",
  "checkInClosesDaysBefore",
  "checkInClosesAt",
];

// Whether an event has a value of its own for a field. An empty text, and a
// text in neither language, is no value; false and 0 are.
const isSet = (value) => {
  if (value === undefined || value === null || value === "") return false;
  if (typeof value === "object" && !(value instanceof Date)) return !!(value.sv || value.en);
  return true;
};

/**
 * The fields of an event that it takes from its activity, because it has no
 * value of its own. None for a free-standing event.
 */
export const inheritedFields = (event, activity) =>
  activity ? SHARED_FIELDS.filter((f) => !isSet(event?.[f]) && isSet(activity[f])) : [];

/**
 * An event as it is shown: its own values, and the activity's where it has
 * none. A text in two languages is taken whole, never one language from each.
 * The image goes with its type, so both come from the same place.
 */
export const resolveEvent = (event, activity) => {
  if (!activity) return { ...event };
  const resolved = { ...event, groupId: activity.groupId };
  for (const field of inheritedFields(event, activity)) {
    if (field === "imageMimeType") continue;
    resolved[field] = activity[field];
    if (field === "imageFileId") resolved.imageMimeType = activity.imageMimeType;
  }
  if (!resolved.groupId) delete resolved.groupId;
  return resolved;
};

/** The group an event belongs to: its activity's, or its own when free-standing. */
export const eventGroupId = (event, activity) =>
  (activity ? activity.groupId : event?.groupId) || null;

/**
 * Whether someone may create, edit or remove an activity of a group: as for
 * editing the group (its responsible, or any member of a steering group),
 * and for an activity group (a responsibility group) also any member of the
 * steering group above it. One of the association's (no group) is for board
 * and admin only.
 *
 * @param {{isAdminish: boolean, group: object|null, isResponsible?: boolean, membershipState?: string|null,
 *          parentMembershipState?: string|null}} args
 *   `group` is the owning group, `membershipState` the person's in it and
 *   `parentMembershipState` the person's in the group's parent.
 */
export const mayEditActivity = ({ isAdminish, group, isResponsible = false, membershipState = null, parentMembershipState = null }) =>
  !!isAdminish ||
  (!!group && (
    mayEditGroup({ isResponsible, groupType: group.type, membershipState })
    || (group.type === "responsibility" && !!group.parentGroupId && parentMembershipState === "active")
  ));

/**
 * Whether someone may book, edit or cancel an event of a group: every active
 * member of it. One of the association's is for board and admin only.
 *
 * @param {{isAdminish: boolean, groupId: string|null, membershipState?: string|null}} args
 */
export const mayBookEvent = ({ isAdminish, groupId, membershipState = null }) =>
  !!isAdminish || (!!groupId && membershipState === "active");

/**
 * Whether someone may create or change an event of an activity: as for any
 * event of its group (mayBookEvent), unless the activity keeps its events to
 * those who may change it.
 *
 * @param {{activity: object, mayEdit: boolean, mayBook: boolean}} args
 *   `mayEdit` and `mayBook` are the person's, from mayEditActivity and mayBookEvent.
 */
export const mayBookEventOf = ({ activity, mayEdit, mayBook }) =>
  (activity?.eventBookers === "activityEditors" ? mayEdit : mayBook);

/**
 * The hosts that may not host: everyone not an active member of the event's
 * group. Board and admin may choose anyone.
 *
 * @param {{hostMemberIds: string[], groupMemberIds: string[], isAdminish: boolean}} args
 *   `groupMemberIds` are the group's active members.
 * @returns {string[]}
 */
export const disallowedHosts = ({ hostMemberIds = [], groupMemberIds = [], isAdminish }) =>
  isAdminish ? [] : hostMemberIds.filter((id) => !groupMemberIds.includes(id));

/** When an event of this length ends, or null when it has no length. */
export const eventEnd = (start, durationMinutes) =>
  start && durationMinutes > 0 ? new Date(start.getTime() + durationMinutes * 60000) : null;

// --- Registration (stage 2) and check-in and attendance (stage 3) ---------

export const REGISTRATIONS = ["none", "optional", "required"];

/**
 * Who may take part in an activity or event: anyone, members, or lab members
 * (who are always members too). Signing up for one of lab members asks for a
 * current lab membership.
 */
export const PARTICIPANTS = ["anyone", "members", "lab"];

/** Whether only members may take part: members or lab members. */
export const membersOnly = (resolved) => ["members", "lab"].includes(resolved?.participants);

/** Whether only lab members may take part. */
export const labOnly = (resolved) => resolved?.participants === "lab";
export const REGISTRATION_STATES = [
  "approved", "queued", "checkedIn", "attended", "missedCheckIn", "noShow", "withdrawn", "cancelled",
];
/** The states that hold a seat: what `seatsTaken` on the event counts. */
export const HOLDING = ["approved", "checkedIn", "attended"];
/** The states still in play before the event: a seat, or a place in the queue. */
export const PENDING = ["approved", "checkedIn", "queued"];

/** Whether one signs up for an event (resolved against its activity). */
export const takesRegistrations = (event) => (event?.registration || "none") !== "none";

/**
 * Whether attendance is kept for an event: one that takes registrations, or
 * an event of a course (`courseId`, set on the server where the event is
 * resolved: common/server/courses/), whose attendance is taken from the
 * semester's participants.
 */
export const tracksAttendance = (event) => takesRegistrations(event) || !!event?.courseId;

/** Free seats; Infinity when the event has no limit. */
export const seatsLeft = (event, seatsTaken = 0) =>
  (event?.maxSeats ? Math.max(0, event.maxSeats - seatsTaken) : Infinity);

/**
 * Whether one may sign up now: it takes registrations, is not called off,
 * and its day (Swedish time) has not ended, so that those who come without
 * having signed up can do so there and afterwards; but not once the hosts
 * have closed the attendance.
 */
export const registrationOpen = (event, now = new Date()) =>
  takesRegistrations(event) && event.status !== "cancelled" && !event.attendanceClosedAt
  && now < zonedDayAt(event.start, 1);

/** Whether an event has started: who signs up then gets a seat or nothing, no place in a queue. */
export const hasStarted = (event, now = new Date()) => event.start <= now;

/**
 * The web shop item one pays with for an event (resolved), as a member with
 * a membership now or as anyone else; null when it is free for them.
 */
export const storeItemFor = (event, { hasMembership }) =>
  (hasMembership ? event?.memberStoreItemId : event?.nonMemberStoreItemId) || null;

/**
 * An event's status from its registrations: called off stays so; one waiting
 * for its fewest participants is `awaiting` until enough hold a seat, and then
 * `confirmed` for good (people plan by it, so it does not go back).
 */
export const statusFor = ({ event, seatsTaken = 0, current = "confirmed" }) => {
  if (current === "cancelled") return "cancelled";
  if (!takesRegistrations(event) || !(event.minSeats > 0) || current === "confirmed") return "confirmed";
  return seatsTaken >= event.minSeats ? "confirmed" : "awaiting";
};

/** The status a new event starts in, before anyone has signed up. */
export const initialStatus = (event) =>
  (takesRegistrations(event) && event.minSeats > 0 ? "awaiting" : "confirmed");

export const CHECK_INS = ["none", "default", "custom"];

/** The default check-in window: the day before the event, from 03:00 to 15:00. */
export const DEFAULT_CHECK_IN = Object.freeze({
  opensDaysBefore: 1, opensAt: "03:00", closesDaysBefore: 1, closesAt: "15:00",
});

/** Whether an event asks those with a seat to check in beforehand. */
export const checkInApplies = (event) =>
  takesRegistrations(event) && ["default", "custom"].includes(event?.checkIn);

/** The check-in window's settings in force: the default's, or the event's own. */
export const checkInSettings = (event) => (event?.checkIn === "custom"
  ? {
    opensDaysBefore: event.checkInOpensDaysBefore ?? DEFAULT_CHECK_IN.opensDaysBefore,
    opensAt: event.checkInOpensAt || DEFAULT_CHECK_IN.opensAt,
    closesDaysBefore: event.checkInClosesDaysBefore ?? DEFAULT_CHECK_IN.closesDaysBefore,
    closesAt: event.checkInClosesAt || DEFAULT_CHECK_IN.closesAt,
  }
  : { ...DEFAULT_CHECK_IN });

// The day `days` before the start's, at a time of day, Swedish time.
const daysBefore = (start, days, clock) => zonedDayAt(start, -days, clock);

/** When checking in opens and closes; it closes at the start at the latest. */
export const checkInWindow = (event) => {
  const s = checkInSettings(event);
  const closes = daysBefore(event.start, s.closesDaysBefore, s.closesAt);
  return {
    opens: daysBefore(event.start, s.opensDaysBefore, s.opensAt),
    closes: closes > event.start ? event.start : closes,
  };
};

const HOUR = 3600000;

/**
 * Whether those with a seat who have not checked in are reminded a second
 * time now: within two hours of check-in closing, and never within an hour
 * of the first reminder (a short window, or a late first run), so that the
 * two do not come together.
 */
export const lastCallDue = (event, reminderSentAt, now = new Date()) => {
  if (!checkInApplies(event) || !reminderSentAt) return false;
  const { closes } = checkInWindow(event);
  return now >= new Date(closes.getTime() - 2 * HOUR) && now < closes && reminderSentAt.getTime() <= now.getTime() - HOUR;
};

/** Whether a registration may check in now. */
export const mayCheckIn = (registration, event, now = new Date()) => {
  if (registration?.state !== "approved" || !checkInApplies(event) || event.status === "cancelled") return false;
  const { opens, closes } = checkInWindow(event);
  return now >= opens && now < closes;
};

/** Whether the check-in deadline has passed: a seat taken now is checked in at once. */
export const checkInClosed = (event, now = new Date()) =>
  checkInApplies(event) && now >= checkInWindow(event).closes;

/** Whether a member may withdraw: before the start, from a seat or the queue. */
/** How long one who gave up a seat waits before signing up again. */
export const REGISTER_AGAIN_AFTER_MINUTES = 60;

/**
 * When one who gave up their seat may sign up again, if it is still to
 * come: not at once, or those told of the free seat would find it taken
 * back. Null when they may now. Leaving the queue frees no seat, so it
 * does not count.
 */
export const registerAgainAt = (registration, now = new Date()) => {
  if (registration?.state !== "withdrawn" || !registration.seatReleasedAt) return null;
  const at = new Date(registration.seatReleasedAt.getTime() + REGISTER_AGAIN_AFTER_MINUTES * 60000);
  return at > now ? at : null;
};

export const mayWithdraw = (registration, event, now = new Date()) =>
  PENDING.includes(registration?.state) && event.start > now;

/** Whether a queued member may take a free seat now. */
export const mayTakeSeat = ({ registration, event, seatsTaken = 0, now = new Date() }) =>
  registration?.state === "queued" && event.status !== "cancelled" && event.start > now
  && seatsLeft(event, seatsTaken) > 0;

/**
 * When the hosts may begin to record who came: at the start of its day
 * (midnight, Swedish time), so that one who comes in the morning is checked
 * in at once for the day's activities.
 */
export const attendanceOpensAt = (event) => zonedDayAt(event.start);

/**
 * Whether attendance can be recorded: all the day it starts, to the end of it (midnight, Swedish time), until it is closed;
 * once opened again by its hosts (`attendanceReopenedAt`), until closed again.
 */
export const attendanceOpen = (event, now = new Date()) =>
  event.status !== "cancelled" && tracksAttendance(event) && !event.attendanceClosedAt
  && now >= attendanceOpensAt(event) && (now < zonedDayAt(event.start, 1) || !!event.attendanceReopenedAt);

/**
 * Whether the hosts may close the attendance: from when it opens, at any
 * time after, also once its day is over, so that those not marked as come
 * are told they did not.
 */
export const attendanceClosable = (event, now = new Date()) =>
  event.status !== "cancelled" && tracksAttendance(event) && !event.attendanceClosedAt && now >= attendanceOpensAt(event);

/**
 * Whether the hosts may open the attendance again, to correct who came: once
 * it is no longer recorded, closed or its day over, with no time limit. It
 * stays open until they close it again.
 */
export const attendanceReopenable = (event, now = new Date()) =>
  event.status !== "cancelled" && tracksAttendance(event) && now >= attendanceOpensAt(event) && !attendanceOpen(event, now);

/**
 * The hosts of an event resolved against its activity, as published: by
 * first name only, and only when the event or its activity shows them
 * (hostsPublished). A host without a name (no longer a member) is left out.
 * For the website's JSON and the Google calendar alike.
 *
 * @param {object} event - resolveEvent(event, activity)
 * @param {Object<string, string>} memberNames - member id → name
 * @returns {Array<string>|null} the first names, or null when none are shown
 */
export const publishedHostNames = (event, memberNames = {}) => {
  if (!event?.hostsPublished) return null;
  const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || null;
  const names = (event.hostMemberIds || []).map((id) => firstName(memberNames[id])).filter(Boolean);
  return names.length > 0 ? names : null;
};

/**
 * The workshop or area of interest each group's activities are at when they
 * name none themselves, by group id: a steering group's is the one it is
 * responsible for (Workshop.groupId), an activity group's (a responsibility
 * group) its steering group's. A steering group responsible for several has
 * none, as it cannot be told which is meant; a function group has none, its
 * activities name one themselves. A decommissioned one counts for nothing.
 *
 * @param {Array<{_id, type, parentGroupId}>} groups
 * @param {Array<{_id, groupId, status}>} workshops
 * @returns {Object<string, string>} group id → workshop id
 */
export const groupWorkshopIds = (groups, workshops) => {
  const responsibleFor = new Map();
  for (const w of workshops) {
    if (!w.groupId || w.status === "decommissioned") continue;
    responsibleFor.set(w.groupId, [...(responsibleFor.get(w.groupId) || []), w._id]);
  }
  const ofSteering = (groupId) => {
    const ids = responsibleFor.get(groupId) || [];
    return ids.length === 1 ? ids[0] : null;
  };
  const byId = new Map(groups.map((g) => [g._id, g]));
  const result = {};
  for (const g of groups) {
    const workshopId = g.type === "steering" ? ofSteering(g._id)
      : g.type === "responsibility" && byId.get(g.parentGroupId)?.type === "steering" ? ofSteering(g.parentGroupId)
        : null;
    if (workshopId) result[g._id] = workshopId;
  }
  return result;
};

/**
 * An activity, or an event resolved against its activity (or free-standing),
 * with the workshop it is at: its own, or else its group's
 * (groupWorkshopIds), then marked `workshopFromGroup`. For showing only; never
 * stored.
 */
export const withGroupWorkshop = (doc, groupWorkshops = {}) => {
  if (!doc || doc.workshopId || !groupWorkshops[doc.groupId]) return doc;
  return { ...doc, workshopId: groupWorkshops[doc.groupId], workshopFromGroup: true };
};

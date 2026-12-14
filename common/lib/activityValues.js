/**
 * An activity's or event's form values, and the fields a save sends, from
 * and to them: the same in admin and the app. Pure, so that the stories use
 * them too.
 */

import { parseClock } from './days';

export { parseClock };

const pad = (n) => String(n).padStart(2, '0');

/** The day, YYYY-MM-DD, local time; '' for none. */
export const day = (date) => (date ? `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` : '');

/** HH:MM, local time; '' for none. */
export const clock = (date) => (date ? `${pad(date.getHours())}:${pad(date.getMinutes())}` : '');

/** The moment of a day (YYYY-MM-DD) and a time (HH:MM), local time; null unless both are whole. */
export const moment = (dayText, clockText) => {
  const time = parseClock(clockText);
  if (!dayText || !time) return null;
  const [y, mo, d] = dayText.split('-').map(Number);
  const [h, min] = time.split(':').map(Number);
  return new Date(y, mo - 1, d, h, min);
};

const bilingual = (doc, field) => ({ [`${field}Sv`]: doc?.[field]?.sv || '', [`${field}En`]: doc?.[field]?.en || '' });
const pair = (v, field) => ({ sv: v[`${field}Sv`], en: v[`${field}En`] });
const number = (text) => (String(text ?? '').trim() === '' ? null : Number(String(text).replace(',', '.')));
const numberText = (value) => (value === undefined || value === null ? '' : String(value));

// A yes/no of an event: '' leaves it to the activity.
const flagText = (value) => (value === true ? 'yes' : value === false ? 'no' : '');
const flagFrom = (text) => (text === 'yes' ? true : text === 'no' ? false : null);

const sharedValues = (doc) => ({
  ...bilingual(doc, 'name'),
  ...bilingual(doc, 'description'),
  categoryId: doc?.categoryId || '',
  language: doc?.language || '',
  workshopId: doc?.workshopId || '',
  spaceId: doc?.spaceId || '',
  slackChannel: doc?.slackChannel || '',
  contactEmail: doc?.contactEmail || '',
  durationMinutes: numberText(doc?.durationMinutes),
  memberStoreItemId: doc?.memberStoreItemId || '',
  nonMemberStoreItemId: doc?.nonMemberStoreItemId || '',
  minSeats: numberText(doc?.minSeats),
  maxSeats: numberText(doc?.maxSeats),
  infoPlaceholder: doc?.infoPlaceholder || '',
  requiredCertificateId: doc?.requiredCertificateId || '',
  targetCertificateId: doc?.targetCertificateId || '',
  checkInOpensDaysBefore: numberText(doc?.checkInOpensDaysBefore),
  checkInOpensAt: doc?.checkInOpensAt || '',
  checkInClosesDaysBefore: numberText(doc?.checkInClosesDaysBefore),
  checkInClosesAt: doc?.checkInClosesAt || '',
});

const sharedFields = (v) => ({
  name: pair(v, 'name'),
  description: pair(v, 'description'),
  categoryId: v.categoryId || null,
  language: v.language || null,
  workshopId: v.workshopId || null,
  spaceId: v.spaceId || null,
  slackChannel: v.slackChannel,
  contactEmail: v.contactEmail,
  durationMinutes: number(v.durationMinutes),
  memberStoreItemId: v.memberStoreItemId || null,
  nonMemberStoreItemId: v.nonMemberStoreItemId || null,
  minSeats: number(v.minSeats),
  maxSeats: number(v.maxSeats),
  infoPlaceholder: v.infoPlaceholder,
  requiredCertificateId: v.requiredCertificateId || null,
  targetCertificateId: v.targetCertificateId || null,
  checkInOpensDaysBefore: number(v.checkInOpensDaysBefore),
  checkInOpensAt: v.checkInOpensAt,
  checkInClosesDaysBefore: number(v.checkInClosesDaysBefore),
  checkInClosesAt: v.checkInClosesAt,
});

/** The form's values for an activity, or empty ones for a new one (of `groupId`). */
export const activityValues = (activity, { groupId = '' } = {}) => ({
  ...sharedValues(activity),
  groupId: activity ? activity.groupId || '' : groupId,
  participants: activity ? activity.participants || 'anyone' : 'members',
  published: !!activity?.published,
  hostsPublished: !!activity?.hostsPublished,
  registration: activity?.registration || 'none',
  queueAllowed: !!activity?.queueAllowed,
  infoRequired: !!activity?.infoRequired,
  checkIn: activity?.checkIn || 'none',
  eventBookers: activity?.eventBookers || 'groupMembers',
  startsAt: activity?.startsAt || '',
  endsAt: activity?.endsAt || '',
});

export const activityFields = (v) => ({
  ...sharedFields(v),
  groupId: v.groupId || null,
  participants: v.participants,
  published: !!v.published,
  hostsPublished: !!v.hostsPublished,
  registration: v.registration,
  queueAllowed: !!v.queueAllowed,
  infoRequired: !!v.infoRequired,
  checkIn: v.checkIn,
  eventBookers: v.eventBookers,
  startsAt: v.startsAt,
  endsAt: v.endsAt,
});

/** The form's values for an event, or empty ones for a new one (of `activityId`). */
export const eventValues = (event, { activityId = '' } = {}) => ({
  ...sharedValues(event),
  activityId: event ? event.activityId || '' : activityId,
  groupId: event?.activityId ? '' : event?.groupId || '',
  startDay: day(event?.start),
  startTime: clock(event?.start),
  endDay: day(event?.end),
  endTime: clock(event?.end),
  hostMemberIds: event?.hostMemberIds || [],
  status: event?.status || 'confirmed',
  participants: event?.participants || '',
  published: flagText(event?.published),
  hostsPublished: flagText(event?.hostsPublished),
  registration: event?.registration || '',
  queueAllowed: flagText(event?.queueAllowed),
  infoRequired: flagText(event?.infoRequired),
  checkIn: event?.checkIn || '',
  googleEventId: event?.googleEventId || '',
});

/**
 * The fields of an event's save. Without an end time the end is counted from
 * the duration, the event's or its activity's.
 */
export const eventFields = (v) => ({
  ...sharedFields(v),
  activityId: v.activityId || null,
  groupId: v.activityId ? null : v.groupId || null,
  start: moment(v.startDay, v.startTime),
  end: moment(v.endDay || v.startDay, v.endTime),
  hostMemberIds: v.hostMemberIds,
  status: v.status,
  participants: v.participants || null,
  published: flagFrom(v.published),
  hostsPublished: flagFrom(v.hostsPublished),
  registration: v.registration || null,
  queueAllowed: flagFrom(v.queueAllowed),
  infoRequired: flagFrom(v.infoRequired),
  checkIn: v.checkIn || null,
  googleEventId: v.googleEventId || null,
});

/** The form's values for a category. */
export const categoryValues = (category) => ({ ...bilingual(category, 'name'), slug: category?.slug || '', sortOrder: numberText(category?.sortOrder) });

export const categoryFields = (v) => ({ name: pair(v, 'name'), slug: v.slug || null, sortOrder: number(v.sortOrder) });

/** An event's name: its own, or its activity's. */
export const eventName = (event, activity) => event?.name?.sv || activity?.name?.sv || '';

/**
 * A new event's times from its activity's usual ones, where the form has
 * none yet: only the changes to make.
 */
export const usualTimes = (values, activity) => ({
  ...(!values.startTime && activity?.startsAt ? { startTime: activity.startsAt } : {}),
  ...(!values.endTime && activity?.endsAt ? { endTime: activity.endsAt } : {}),
});

/** The minutes between an activity's usual start and end (HH:MM), or null unless both are whole and in order. */
export const usualMinutes = (startsAt, endsAt) => {
  const start = parseClock(startsAt);
  const end = parseClock(endsAt);
  if (!start || !end) return null;
  const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  return minutes(end) > minutes(start) ? minutes(end) - minutes(start) : null;
};


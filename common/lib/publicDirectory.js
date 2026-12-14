/**
 * Shapes the listing published for the public website: the workshops, areas
 * of interest and open groups, the map's spaces, and the link between them;
 * the published activities with their events to come, the published
 * free-standing events, and the categories they are filtered by.
 *
 * Pure: takes documents already read from the database plus URL builders, so
 * the selection rules and the JSON shape can be unit tested without Meteor.
 * The HTTP side lives in common/server/publicDirectoryApi.js.
 */
import { withUniqueSlugs } from "./slug";
import { SPACE_COLORS, spaceColorName } from "./spaceColors";
import { resolveEvent, REGISTRATIONS, seatsLeft, membersOnly, publishedHostNames, groupWorkshopIds, withGroupWorkshop } from "./activityRules";

/**
 * Only workshops and areas of interest that exist for members to use. A forming
 * one is not there yet and a decommissioned one is gone; neither belongs on a
 * public page.
 */
export const PUBLIC_WORKSHOP_STATUSES = ["established", "trial"];

/**
 * Only the groups anyone can join. Steering and responsibility groups are the
 * internal machinery around a workshop or area of interest and say nothing to an
 * outsider.
 */
export const PUBLIC_GROUP_TYPES = ["function"];

// How many of an activity's past events are published: the latest.
export const PAST_EVENTS = 10;

// Areas of interest and courses share the workshops collection; a document
// without a kind predates them and is a workshop.
const workshopKind = (w) => (["areaOfInterest", "course"].includes(w.kind) ? w.kind : "workshop");

// The room fields each kind is listed under.
const BUCKETS = { workshop: "workshops", areaOfInterest: "areasOfInterest", course: "courses", group: "groups" };
const emptyBucket = () => ({ workshops: [], areasOfInterest: [], courses: [], groups: [] });

// Skip keys with no value rather than publishing nulls: the consumer can then
// test for presence instead of for presence-and-non-null.
const withoutEmpty = (obj) =>
  Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== null && v !== undefined));

// Bilingual field, dropped entirely when neither language is filled in.
const bilingual = (field) => {
  const sv = field?.sv || null;
  const en = field?.en || null;
  if (!sv && !en) return null;
  return withoutEmpty({ sv, en });
};

/**
 * An entity's spaces, primary first, in the same order and with the same colors
 * the app's mini map uses — see spacesMapView in app/server/methods/utils.js
 * and SpaceMapSection, which colors by index over the *resolved* list.
 *
 * An entity with no primary space gets nothing, matching the app: spacesMapView
 * returns null there, and calling the first secondary "primary" would be a lie.
 *
 * The linking fields store space document ids, not the map's spaceId.
 */
const spaceLinksFor = (doc, spaceById) => {
  const primary = spaceById.get(doc.primarySpaceId);
  if (!primary) return [];
  const resolved = [
    primary,
    ...(doc.secondarySpaceIds || []).map((id) => spaceById.get(id)).filter(Boolean),
  ];
  return resolved.map((space, index) => ({
    // spaceId alone is ambiguous — "kitchen" exists on both floors — so the
    // pair (spaceId, floor) is the key, never spaceId on its own.
    spaceId: space.spaceId,
    floor: space.floor,
    role: index === 0 ? "primary" : "secondary",
    color: spaceColorName(index),
  }));
};

/**
 * Build the export.
 *
 * @param {object} args
 * @param {Array<object>} args.workshops  all workshops and areas of interest; filtered here
 * @param {Array<object>} args.groups     all groups; filtered here
 * @param {Array<object>} args.spaces     all spaces; all are published
 * @param {(spaceDocId: string) => string|null} args.iconUrlFor
 * @param {(entry: {doc: object, kind: string}) => string|null} args.imageUrlFor
 *   kind is also "activity", and "event" for an event resolved against its activity
 * @param {Array<object>} args.activities  all activities; the published ones are entries
 * @param {Array<object>} args.events      all events; those to come are published, and
 *   an activity's latest past ones (PAST_EVENTS of them)
 * @param {Array<object>} args.categories  all categories, each with its slug
 * @param {Object<string, string>} args.memberNames  member id → name, for the
 *   hosts of events that show them; only the first name is published
 * @param {Date} args.now                  what "to come" is counted from
 * @return {{entries: Array<object>, spaces: Array<object>, palette: object,
 *           events: Array<object>, categories: Array<object>}}
 */
export const buildDirectory = ({
  workshops = [],
  groups = [],
  spaces = [],
  iconUrlFor,
  imageUrlFor,
  activities: ownActivities = [],
  events: ownEvents = [],
  categories = [],
  memberNames = {},
  itemPrices = {},
  semesters = [],
  now = new Date(),
}) => {
  // Activities, and free-standing events, that name no workshop are at their
  // group's (groupWorkshopIds); an activity's events take it from the activity.
  const groupWorkshops = groupWorkshopIds(groups, workshops);
  const activities = ownActivities.map((a) => withGroupWorkshop(a, groupWorkshops));
  const events = ownEvents.map((e) => (e.activityId ? e : withGroupWorkshop(e, groupWorkshops)));
  const published = [
    ...workshops
      .filter((w) => PUBLIC_WORKSHOP_STATUSES.includes(w.status))
      .map((w) => ({ doc: w, kind: workshopKind(w) })),
    ...groups
      .filter((g) => PUBLIC_GROUP_TYPES.includes(g.type))
      .map((g) => ({ doc: g, kind: "group" })),
    ...activities
      .filter((a) => a.published)
      .map((a) => ({ doc: a, kind: "activity" })),
  ];

  // Workshops, areas of interest, groups and activities share one list, so the slugs must be
  // unique across all of them — hence one pass over the combined set rather
  // than one per kind.
  const slugById = new Map(
    withUniqueSlugs(published.map(({ doc }) => ({ _id: doc._id, source: doc.name?.sv })))
      .map(({ _id, slug }) => [_id, slug])
  );
  const spaceById = new Map(spaces.map((s) => [s._id, s]));

  // A category's id on the website is its own slug, kept in the database so
  // that it stays put when the name changes.
  const categorySlugs = new Map(categories.filter((c) => c.slug).map((c) => [c._id, c.slug]));
  const categoriesOf = (doc) => {
    const slugs = (doc.categoryIds || []).map((id) => categorySlugs.get(id)).filter(Boolean);
    return slugs.length > 0 ? slugs : null;
  };
  // An event, or an activity, refers to a workshop or group by its entry id,
  // and only to one that is published.
  const entryId = (docId) => (docId ? slugById.get(docId) || null : null);
  const spaceOf = (spaceDocId) => {
    const space = spaceById.get(spaceDocId);
    return space ? { spaceId: space.spaceId, floor: space.floor } : null;
  };
  const toCome = events
    .filter((e) => e.end >= now)
    .sort((a, b) => a.start - b.start);
  const activityById = new Map(activities.map((a) => [a._id, a]));
  const eventTimes = (event) => ({
    start: event.start.toISOString(),
    end: event.end.toISOString(),
    status: event.status,
  });

  // Whether one signs up: required, optional or not at all (unset is none).
  const registrationOf = (doc) => (REGISTRATIONS.includes(doc.registration) ? doc.registration : "none");
  // The seats of one that takes sign-ups and has a limit: how many, and for an
  // event how many are left. Without a limit there is nothing to count.
  const seatsOf = (doc, { left = false } = {}) => (registrationOf(doc) !== "none" && doc.maxSeats
    ? { seats: doc.maxSeats, ...(left ? { seatsLeft: seatsLeft(doc, doc.seatsTaken || 0) } : {}) }
    : {});
  // The hosts of a (resolved) event, by first name only, when the event or its
  // activity says so. Nothing else about them.
  const hostsOf = (event) => publishedHostNames(event, memberNames);

  // What taking part costs, from the web shop items (memberStoreItemId and
  // nonMemberStoreItemId): `cost` for anyone, as the website has always read
  // it, and `memberCost` for members. A fixed price only; free or an amount
  // of one's own choosing gives none.
  const costsOf = (doc) => ({
    cost: itemPrices[doc.nonMemberStoreItemId] ?? null,
    memberCost: itemPrices[doc.memberStoreItemId] ?? null,
  });

  // An activity's past events, latest first.
  const past = events
    .filter((e) => e.end < now)
    .sort((a, b) => b.start - a.start);

  // An activity's events, to come or past: when, and where or what differs
  // from the activity.
  const eventsOf = (activity, list = toCome) => list
    .filter((e) => e.activityId === activity._id)
    .map((e) => resolveEvent(e, activity))
    .filter((e) => e.published)
    .map((e) => withoutEmpty({
      ...eventTimes(e),
      name: e.name !== activity.name ? bilingual(e.name) : null,
      // Only when the event is held in another language than the activity.
      language: e.language !== activity.language ? e.language || null : null,
      space: spaceOf(e.spaceId),
      registration: registrationOf(e),
      ...seatsOf(e, { left: true }),
      hosts: hostsOf(e),
    }));

  const activityEntry = (doc, id) => {
    const upcoming = eventsOf(doc);
    const before = eventsOf(doc, past).slice(0, PAST_EVENTS);
    return withoutEmpty({
      id,
      kind: "activity",
      name: bilingual(doc.name),
      image: imageUrlFor({ doc, kind: "activity" }),
      text: bilingual(doc.description),
      category: categorySlugs.get(doc.categoryId) || null,
      language: doc.language || null,
      workshop: entryId(doc.workshopId),
      group: entryId(doc.groupId),
      space: spaceOf(doc.spaceId),
      durationMinutes: doc.durationMinutes ?? null,
      ...costsOf(doc),
      participants: doc.participants || 'anyone',
      membersOnly: membersOnly(doc),
      registration: registrationOf(doc),
      ...seatsOf(doc),
      events: upcoming.length > 0 ? upcoming : null,
      pastEvents: before.length > 0 ? before : null,
    });
  };

  const day = (date) => new Date(date).toLocaleDateString("sv-SE", { timeZone: "Europe/Stockholm" });
  const semestersOf = (courseId) => {
    const list = semesters
      .filter((s) => s.courseId === courseId && new Date(s.end).getTime() >= now.getTime() - 86400000)
      .sort((a, b) => a.start - b.start)
      .map((s) => withoutEmpty({
        name: bilingual(s.name), start: day(s.start), end: day(s.end),
        price: s.storeItemId ? itemPrices[s.storeItemId] ?? null : 0,
        enrolmentOpen: !!s.enrolmentOpen,
      }));
    return list.length > 0 ? list : null;
  };

  const entries = published.map(({ doc, kind }) => {
    if (kind === "activity") return activityEntry(doc, slugById.get(doc._id));
    const links = spaceLinksFor(doc, spaceById);
    return withoutEmpty({
      id: slugById.get(doc._id),
      kind,
      // The status of a workshop or area of interest and a group's type are
      // different kinds of fact, so they get different keys rather than one
      // field meaning two things.
      ...(kind === "group" ? { type: doc.type } : { status: doc.status }),
      icon: doc.primarySpaceId ? iconUrlFor(doc.primarySpaceId) : null,
      name: bilingual(doc.name),
      categories: categoriesOf(doc),
      image: imageUrlFor({ doc, kind }),
      // Raw markdown: the website renders it. Truncating here (as the app's
      // markdownExcerpt does for cards) would be wrong for a full page.
      text: bilingual(doc.description),
      spaces: links.length > 0 ? links : null,
      // A course's semesters to come or under way, earliest first: when, the
      // fee per participant (from its store item; none when free or the
      // price is the buyer's), and whether it takes enrolments.
      ...(kind === "course" ? { semesters: semestersOf(doc._id) } : {}),
    });
  });

  // The reverse of the same relation, built from the same computation so the
  // two directions cannot disagree. Only published entries are referenced —
  // a space belonging to a forming workshop gets no link rather than an id
  // that is nowhere to be found in `entries`.
  const occupants = new Map();
  for (const { doc, kind } of published) {
    if (kind === "activity") continue;
    const id = slugById.get(doc._id);
    for (const spaceDocId of [doc.primarySpaceId, ...(doc.secondarySpaceIds || [])]) {
      if (!spaceById.has(spaceDocId)) continue;
      const bucket = occupants.get(spaceDocId) || emptyBucket();
      bucket[BUCKETS[kind]].push(id);
      occupants.set(spaceDocId, bucket);
    }
  }

  // Every space is published, linked or not: an unoccupied room is still a room
  // on the floor plan and has to be drawable.
  const exportedSpaces = spaces.map((space) => {
    const bucket = occupants.get(space._id) || emptyBucket();
    return withoutEmpty({
      spaceId: space.spaceId,
      floor: space.floor,
      name: bilingual(space.name),
      text: bilingual(space.description),
      icon: iconUrlFor(space._id),
      iconSize: space.iconSize ?? null,
      // A space corresponds to at most one workshop (the app's rule, see
      // data.rooms), so this is singular while areas of interest, courses and
      // groups are lists — an area of interest spans rooms that belong to workshops.
      workshop: bucket.workshops[0] || null,
      areasOfInterest: bucket.areasOfInterest.length > 0 ? bucket.areasOfInterest : null,
      courses: bucket.courses.length > 0 ? bucket.courses : null,
      groups: bucket.groups.length > 0 ? bucket.groups : null,
    });
  });

  // Free-standing events stand on their own: what an activity would say, they
  // say themselves. Their ids are made from the name and the day.
  const free = toCome.filter((e) => !e.activityId && e.published);
  const freeSlugs = new Map(
    withUniqueSlugs(free.map((e) => ({ _id: e._id, source: `${e.name?.sv || ""} ${e.start.toISOString().slice(0, 10)}` })))
      .map(({ _id, slug }) => [_id, slug])
  );
  const freeEvents = free.map((e) => withoutEmpty({
    id: freeSlugs.get(e._id),
    ...eventTimes(e),
    name: bilingual(e.name),
    image: imageUrlFor({ doc: resolveEvent(e, activityById.get(e.activityId)), kind: "event" }),
    text: bilingual(e.description),
    category: categorySlugs.get(e.categoryId) || null,
    language: e.language || null,
    workshop: entryId(e.workshopId),
    group: entryId(e.groupId),
    space: spaceOf(e.spaceId),
    ...costsOf(e),
    participants: e.participants || 'anyone',
    membersOnly: membersOnly(e),
    registration: registrationOf(e),
    ...seatsOf(e, { left: true }),
    hosts: hostsOf(e),
  }));

  const exportedCategories = categories
    .filter((c) => categorySlugs.has(c._id))
    .sort((a, b) => (a.sortOrder ?? Infinity) - (b.sortOrder ?? Infinity))
    .map((c) => withoutEmpty({ id: categorySlugs.get(c._id), name: bilingual(c.name) }));

  // Shipped so the website does not hardcode hex values that could drift from
  // the app's.
  return {
    entries,
    spaces: exportedSpaces,
    palette: SPACE_COLORS,
    events: freeEvents,
    categories: exportedCategories,
  };
};

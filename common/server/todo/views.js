import { Meteor } from 'meteor/meteor';
import { Routines } from '/imports/common/collections/routines';
import { Tasks } from '/imports/common/collections/tasks';
import { Groups } from '/imports/common/collections/groups';
import { Workshops } from '/imports/common/collections/workshops';
import { loadGroupWorkshops, placeFor, groupsAtWorkshop } from '/imports/common/server/activities/groupWorkshops';
import { Spaces } from '/imports/common/collections/spaces';
import { Members } from '/imports/common/collections/members';
import { Certificates } from '/imports/common/collections/certificates';
import { resolveTask, whyNot, workersOf, doersOf, LEVELS, VIEWS, UNDERWAY_TASK_STATUSES, SHARED_FIELDS, keysOfTask } from '/imports/common/lib/todoRules';
import { manages, meets, managedGroupIds } from './access';
import { actionsOnTask, getTask } from './tasks';
import { actionsOnRoutine, getRoutine, routineState, statesOf } from './routines';
import { namesOf, choiceName } from './shared';
import { logOf } from './log';
import { escapeRegExp } from '/imports/common/lib/memberMatch';
import { todoImageUrl } from './images';

/**
 * What Att göra shows (plan/todo.md): the overview's cards, which are views
 * of one list with filters set, the list itself, and one routine or task
 * with its log. Drafts are seen only by those who wrote them.
 */


// How far back Klara reaches at first, and how many it shows at a time.
const DONE_DAYS = 30;
const DONE_PAGE = 30;

const DAY_MS = 86400000;

/** The start of what Klara shows first: the last DONE_DAYS days. */
const doneSince = () => new Date(Date.now() - DONE_DAYS * DAY_MS);

/** The routines of tasks, by id. */
export const routinesOf = async (tasks) => {
  const ids = [...new Set(tasks.map((t) => t.routineId).filter(Boolean))];
  if (!ids.length) return new Map();
  return new Map((await Routines.find({ _id: { $in: ids } }).fetchAsync()).map((r) => [r._id, r]));
};

/**
 * The area (workshop, area of interest or course) each of these groups
 * belongs to, by group id, as an activity is at its group's: a steering
 * group's own, an activity group's that of the steering group above it;
 * none for a function group, nor for a steering group of several
 * (groupWorkshopIds in common/lib/activityRules.js).
 */
const groupWorkshopsOf = async (groupIds) => {
  if (!groupIds.some(Boolean)) return new Map();
  return new Map(Object.entries(await loadGroupWorkshops()));
};

/**
 * The area an item is shown at (workshop, area of interest or course): the
 * one its group belongs to (`lookup.groupWorkshops`), else none.
 */
export const workshopOf = (item, lookup) => lookup.groupWorkshops.get(item.groupId) || null;

/** Names for the ids an item shows: group, its group's area, space, people, certificate. */
export const lookupFor = async (items) => {
  const groupWorkshops = await groupWorkshopsOf(items.map((i) => i.groupId));
  // Independent reads, at once (on the server; the app's calls stay one at a time).
  const [groups, workshops, spaces, members, certificates] = await Promise.all([
    namesOf(Groups, items.flatMap((i) => [i.groupId, i.requiredGroupId])),
    namesOf(Workshops, items.map((i) => groupWorkshops.get(i.groupId))),
    namesOf(Spaces, items.flatMap((i) => [i.spaceId, ...(i.choices || []).map((c) => c.spaceId)])),
    namesOf(Members, items.flatMap((i) => [i.takenByMemberId, ...(i.helperMemberIds || []), i.doneByMemberId, i.createdByMemberId, i.contactMemberId])),
    namesOf(Certificates, items.map((i) => i.requiredCertificateId)),
  ]);
  return { groupWorkshops, groups, workshops, spaces, members, certificates };
};

/**
 * Whether an item is the member's own in its step: a draft or proposal they
 * wrote, a task they have taken or help with, or one they did or helped do
 * (waiting or done).
 */
const mineOf = (item, memberId) => {
  if (!memberId) return false;
  switch (item.status) {
    case 'draft':
    case 'proposed': return item.createdByMemberId === memberId;
    case 'inProgress': return workersOf(item).includes(memberId);
    case 'toConfirm':
    case 'done': return doersOf(item).includes(memberId);
    default: return false;
  }
};

/** Those on a task in its step: working on it, or who did it. */
const peopleOf = (item) => {
  if (item.status === 'inProgress') return workersOf(item);
  if (['toConfirm', 'done'].includes(item.status)) return doersOf(item);
  return [];
};

/**
 * An item as the member sees it: whether it is their own (mineOf), and the
 * names of the others on it (peopleOf), for "Du och Anna håller på".
 */
const personalOf = (item, lookup, memberId) => ({
  mine: mineOf(item, memberId),
  others: peopleOf(item).filter((id) => id !== memberId).map((id) => lookup.members.get(id)).filter(Boolean),
});

/**
 * A task's choices as it shows them (resolved: `choices` from its routine):
 * a space by its name, a free one by its text.
 */
export const taskChoicesOf = (task, lookup) => (task.choices || []).map((c) => ({
  key: c.key, spaceId: c.spaceId || null, label: choiceName(c, lookup.spaces),
})).filter((c) => c.label);

/**
 * Names of a routine's choices by key, removed ones too: a free one's text,
 * a space's name ({sv, en}). Gives a function of the keys.
 */
export const choiceNamer = async (routine) => {
  const choices = routine?.choices || [];
  const spaces = await namesOf(Spaces, choices.map((c) => c.spaceId));
  const byKey = new Map(choices.map((c) => [c.key, choiceName(c, spaces)]));
  return (keys) => (keys || []).map((k) => byKey.get(k)).filter(Boolean);
};

/**
 * An item as a row of the list: what it is, where, and what one may do with
 * it. A routine's `state` is where it stands (statesOf).
 */
const rowOf = (item, kind, lookup, actions, state = null) => ({
  _id: item._id,
  kind,
  status: item.status,
  name: item.name,
  estimate: item.estimate,
  level: item.level,
  confirmation: item.confirmation || 'none',
  resultPhoto: item.resultPhoto || 'none',
  sharing: item.sharing || 'single',
  routineId: item.routineId || null,
  groupId: item.groupId || null,
  groupName: lookup.groups.get(item.groupId) || null,
  // The area its group belongs to.
  workshopId: workshopOf(item, lookup),
  workshopName: lookup.workshops.get(workshopOf(item, lookup)) || null,
  requiredCertificateName: lookup.certificates.get(item.requiredCertificateId) || null,
  requiredGroupName: lookup.groups.get(item.requiredGroupId) || null,
  takenByMemberId: item.takenByMemberId || null,
  takenByName: lookup.members.get(item.takenByMemberId) || null,
  // Those helping the one who took it, on a shared task, and once done those who helped.
  helperMemberIds: item.helperMemberIds || [],
  helperNames: (item.helperMemberIds || []).map((id) => lookup.members.get(id)).filter(Boolean),
  doneByMemberId: item.doneByMemberId || null,
  doneByName: lookup.members.get(item.doneByMemberId) || null,
  doneAt: item.doneAt || null,
  createdByMemberId: item.createdByMemberId || null,
  selfAssign: !!item.selfAssign,
  statusChangedAt: item.statusChangedAt || null,
  // A routine's task under way ({taskId, status}): where one acts instead.
  underway: state?.underway || null,
  // A routine with nothing left to take: its task, or every choice, under way.
  blocked: !!state?.blocked,
  // A routine's choices, each with what is under way for it and when it was
  // last done; the choices a task is for.
  choices: kind === 'routine' ? state?.choices || null : taskChoicesOf(item, lookup),
  actions,
});

const matches = (item, { search, level, status, kind }, itemKind) => {
  if (level && LEVELS.includes(level) && item.level !== level) return false;
  if (status && item.status !== status) return false;
  if (kind && kind !== itemKind) return false;
  if (search) {
    const re = new RegExp(escapeRegExp(search.trim()), 'i');
    if (!re.test(item.name || '') && !re.test(item.instruction || '')) return false;
  }
  return true;
};

/**
 * The selectors of a view, for tasks and for routines (null when the view
 * shows none of them). Mine and to-confirm depend on the actor.
 */
const selectorsOf = async (view, actor, { since } = {}) => {
  const me = actor.memberId;
  const managed = await managedGroupIds(actor);
  const inManaged = managed === null ? {} : { groupId: { $in: managed } };
  switch (view) {
    case 'all':
      return {
        // Done ones are under Klara, not here.
        tasks: { status: { $in: ['proposed', 'open', 'inProgress', 'toConfirm'] } },
        routines: { status: { $in: ['proposed', 'published'] } },
      };
    case 'proposed':
      return { tasks: { status: 'proposed' }, routines: { status: 'proposed' } };
    case 'open':
      return { tasks: { status: 'open' }, routines: null };
    case 'routines':
      return { tasks: null, routines: { status: 'published' } };
    case 'mine':
      return {
        tasks: {
          $or: [
            { status: 'draft', createdByMemberId: me },
            { status: 'proposed', createdByMemberId: me },
            { status: 'inProgress', $or: [{ takenByMemberId: me }, { helperMemberIds: me }] },
            { status: 'toConfirm', $or: [{ doneByMemberId: me }, { helperMemberIds: me }] },
            {
              status: 'done',
              $or: [{ doneByMemberId: me }, { helperMemberIds: me }],
              doneAt: { $gte: since || doneSince() },
            },
          ],
        },
        routines: { status: { $in: ['draft', 'proposed'] }, createdByMemberId: me },
      };
    case 'inProgress':
      return { tasks: { status: 'inProgress', takenByMemberId: { $ne: me }, helperMemberIds: { $ne: me } }, routines: null };
    case 'toConfirm':
      // Those who confirm see their groups' tasks; anyone else every task
      // waiting, as All shows them, to see what waits but not to confirm.
      return { tasks: { status: 'toConfirm', ...(managed?.length === 0 ? {} : inManaged) }, routines: null };
    case 'done':
      return { tasks: { status: 'done', ...(since ? { doneAt: { $gte: since } } : {}) }, routines: null };
    default:
      throw new Meteor.Error('bad-value', `Unknown view "${view}"`);
  }
};

/**
 * Items of a view, resolved and filtered, without their rows: for the list
 * and for counting. Tasks of routines are filtered on their resolved fields;
 * a routine carries where it stands (statesOf), and Alla shows the task
 * instead of the routine.
 */
const itemsOf = async (view, actor, filters = {}) => {
  const selectors = await selectorsOf(view, actor, filters);
  const tasks = selectors.tasks ? await Tasks.find(selectors.tasks).fetchAsync() : [];
  const routines = (selectors.routines ? await Routines.find(selectors.routines).fetchAsync() : [])
    .filter((r) => matches(r, filters, 'routine'));
  const [states, routineOf] = await Promise.all([statesOf(routines), routinesOf(tasks)]);
  const resolvedTasks = tasks.map((t) => resolveTask(t, routineOf.get(t.routineId)));
  return [
    ...resolvedTasks.filter((t) => matches(t, filters, 'task')).map((item) => ({ item, kind: 'task' })),
    // Alla shows the task under way instead of a routine with nothing left to take.
    ...routines
      .filter((r) => !(view === 'all' && states.get(r._id).blocked))
      .map((item) => ({ item, kind: 'routine', state: states.get(item._id) })),
  ];
};

/**
 * How many a view holds, counted in the database rather than read: as
 * itemsOf without filters, Alla leaving out the routines with a task under
 * way (statesOf: published ones with nothing left to take, whose tasks are counted instead).
 */
const countOf = async (view, actor, filters = {}) => {
  const { tasks, routines } = await selectorsOf(view, actor, filters);
  let routineSelector = routines;
  if (routines && view === 'all') {
    const underway = await Tasks.rawCollection().distinct('routineId', { status: { $in: UNDERWAY_TASK_STATUSES }, routineId: { $exists: true } });
    // Those with nothing left to take, from their lock alone: a routine with
    // choices only when every one of them is under way.
    const states = await statesOf(await Routines.find({ _id: { $in: underway }, status: 'published' }, { fields: { status: 1, choices: 1 } }).fetchAsync(), { shown: false });
    const blocked = underway.filter((id) => states.get(id)?.blocked);
    routineSelector = { ...routines, $nor: [{ status: 'published', _id: { $in: blocked } }] };
  }
  const [taskCount, routineCount] = await Promise.all([
    tasks ? Tasks.find(tasks).countAsync() : 0,
    routineSelector ? Routines.find(routineSelector).countAsync() : 0,
  ]);
  return taskCount + routineCount;
};

/**
 * One page of Klara, read from the database newest first: the last
 * DONE_DAYS days, at least DONE_PAGE, then `skip` further back, DONE_PAGE
 * at a time. Only without filters, which need the tasks resolved.
 */
const donePage = async (skip) => {
  const limit = skip ? DONE_PAGE : Math.max(DONE_PAGE, await Tasks.find({ status: 'done', doneAt: { $gte: doneSince() } }).countAsync());
  const tasks = await Tasks.find({ status: 'done' }, { sort: { doneAt: -1, _id: 1 }, skip, limit: limit + 1 }).fetchAsync();
  const routineOf = await routinesOf(tasks.slice(0, limit));
  return {
    entries: tasks.slice(0, limit).map((t) => ({ item: resolveTask(t, routineOf.get(t.routineId)), kind: 'task' })),
    more: tasks.length > limit,
  };
};

const FILTERS = ['search', 'level', 'status', 'kind'];

/** The order of a list: done ones last and newest first, the others by name. */
const ordered = (entries) => entries.sort((a, b) => {
  const doneA = a.item.status === 'done';
  const doneB = b.item.status === 'done';
  if (doneA !== doneB) return doneA ? 1 : -1;
  if (doneA) return (b.item.doneAt?.getTime() || 0) - (a.item.doneAt?.getTime() || 0);
  return (a.item.name || '').localeCompare(b.item.name || '', 'sv');
});

/**
 * One view of the list, with rows and what one may do with each. Klara is
 * paged: the last DONE_DAYS days first, then `skip` further back, DONE_PAGE
 * at a time, `more` telling whether there are older ones.
 *
 * @param {string} view  one of VIEWS
 * @param {{search?: string, level?: string, status?: string, kind?: string, skip?: number}} filters
 */
export const listView = async (view, actor, filters = {}) => {
  if (!VIEWS.includes(view)) throw new Meteor.Error('bad-value', `Unknown view "${view}"`);
  const skip = Math.max(0, filters.skip || 0);
  let entries;
  let more = false;
  if (view === 'done' && !FILTERS.some((f) => filters[f])) {
    ({ entries, more } = await donePage(skip));
  } else {
    entries = ordered(await itemsOf(view, actor, filters));
    if (view === 'done') {
      const since = doneSince();
      const limit = skip ? DONE_PAGE : Math.max(DONE_PAGE, entries.filter((e) => e.item.doneAt >= since).length);
      more = entries.length > skip + limit;
      entries = entries.slice(skip, skip + limit);
    }
  }
  const lookup = await lookupFor(entries.map((e) => e.item));
  const rows = [];
  for (const { item, kind, state } of entries) {
    const row = kind === 'task'
      ? rowOf(item, kind, lookup, await actionsOnTask(item, actor))
      : rowOf(item, kind, lookup, await actionsOnRoutine(item, actor, state), state);
    rows.push({ ...row, ...personalOf(item, lookup, actor.memberId) });
  }
  return { rows, more };
};

/**
 * The overview: how many each card's view holds, Klara counting the last
 * DONE_DAYS days, what waits on one by card, whether one manages any
 * group, and whether one is active (may write new ones).
 */
export const overview = async (actor) => {
  const since = doneSince();
  const counts = {};
  for (const view of VIEWS) {
    counts[view] = await countOf(view, actor, view === 'done' ? { since } : {});
  }
  const managed = await managedGroupIds(actor);
  const waiting = await waitingOn(actor);
  return {
    counts,
    // What waits on one, in red on its card as the tab has it in all.
    waiting,
    // Whether one may confirm anything, for marking Att bekräfta.
    managesAny: managed === null || managed.length > 0,
    active: actor.active,
  };
};

/**
 * What waits on one, by the card of the overview it is under: one's own
 * tasks in progress (Mina), tasks to be confirmed (Att bekräfta) and
 * proposals to approve (Föreslagna) in the groups one manages, and for board
 * and admin the proposals of no group, to assign.
 */
const waitingOn = async (actor) => {
  const managed = await managedGroupIds(actor);
  const inManaged = managed === null ? {} : { groupId: { $in: managed } };
  const [mine, toConfirm, proposedTasks, proposedRoutines] = await Promise.all([
    Tasks.find({ status: 'inProgress', $or: [{ takenByMemberId: actor.memberId }, { helperMemberIds: actor.memberId }] }).countAsync(),
    Tasks.find({ status: 'toConfirm', ...inManaged }).countAsync(),
    Tasks.find({ status: 'proposed', ...inManaged }).countAsync(),
    Routines.find({ status: 'proposed', ...inManaged }).countAsync(),
  ]);
  return { mine, toConfirm, proposed: proposedTasks + proposedRoutines };
};

/** The number on the Att göra tab: all that waits on one (waitingOn). */
export const badgeCount = async (actor) => {
  const { mine, toConfirm, proposed } = await waitingOn(actor);
  return mine + toConfirm + proposed;
};

/**
 * Where an item's space and its choices' spaces are on the map, to link to
 * them there: by space id, its map id and floor.
 */
const spaceMapsOf = async (item, choices) => {
  const ids = [item.spaceId, ...(choices || []).map((c) => c.spaceId)].filter(Boolean);
  if (!ids.length) return new Map();
  const spaces = await Spaces.find({ _id: { $in: ids } }, { fields: { spaceId: 1, floor: 1 } }).fetchAsync();
  return new Map(spaces.filter((sp) => sp.spaceId).map((sp) => [sp._id, { spaceId: sp.spaceId, floor: sp.floor || null }]));
};

/** An item's space on the map and its choices with theirs (spaceMapsOf). */
const withMaps = async (item, choices) => {
  const maps = await spaceMapsOf(item, choices);
  return {
    spaceMap: maps.get(item.spaceId) || null,
    choices: choices && choices.map((c) => ({ ...c, spaceMap: maps.get(c.spaceId) || null })),
  };
};

/** The log of an item, with names and photo URLs; `routine` a task's, to name the choices it left. */
export const logView = async (subject, routine = null) => {
  const lines = await logOf(subject);
  const [names, groups, choiceNames] = await Promise.all([
    namesOf(Members, lines.map((l) => l.memberId)),
    namesOf(Groups, lines.filter((l) => l.type === 'assigned').map((l) => l.to)),
    lines.some((l) => l.choicesLeft?.length) ? choiceNamer(routine) : () => [],
  ]);
  return lines.map((l) => ({
    _id: l._id,
    type: l.type,
    at: l.at,
    memberId: l.memberId || null,
    memberName: names.get(l.memberId) || null,
    comment: l.comment || null,
    imageUrl: todoImageUrl('log', l),
    from: l.from || null,
    to: l.type === 'assigned' ? groups.get(l.to) || null : l.to || null,
    fields: l.fields || [],
    choicesLeft: choiceNames(l.choicesLeft),
  }));
};

const detailOf = (item, lookup) => ({
  instruction: item.instruction || '',
  checklist: item.checklist || [],
  doneMeans: item.doneMeans || '',
  spaceId: item.spaceId || null,
  spaceName: lookup.spaces.get(item.spaceId) || null,
  contactMemberId: item.contactMemberId || null,
  contactName: lookup.members.get(item.contactMemberId) || null,
  requiredCertificateId: item.requiredCertificateId || null,
  requiredGroupId: item.requiredGroupId || null,
  createdByName: lookup.members.get(item.createdByMemberId) || null,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
});

/** Why the actor can not do what they may look for on the item's page (whyNot). */
const reasonsFor = async (item, kind, actor, actions, { managesIt, blocked = false }) => {
  const managed = await managedGroupIds(actor);
  return whyNot(item, kind, {
    memberId: actor.memberId,
    isAdminish: actor.isAdminish,
    active: actor.active,
    manages: managesIt,
    meets: meets(actor, item),
    managesAny: managed === null || managed.length > 0,
    blocked,
  }, actions);
};

const refuseDraft = (doc, actor) => {
  if (doc.status === 'draft' && doc.createdByMemberId !== actor.memberId && !actor.isAdminish) {
    throw new Meteor.Error('not-found', 'No such item');
  }
};

/**
 * One task with everything its page shows: its fields (its routine's where
 * it has none, and which those are), its log, its image and what one may do.
 */
export const taskView = async (taskId, actor) => {
  const task = await getTask(taskId);
  refuseDraft(task, actor);
  const routine = task.routineId ? await Routines.findOneAsync(task.routineId) : null;
  const resolved = resolveTask(task, routine);
  const lookup = await lookupFor([resolved]);
  const imageFromRoutine = !task.imageFileId && !!routine?.imageFileId;
  const actions = await actionsOnTask(resolved, actor);
  const managesIt = await manages(actor, resolved.groupId);
  return {
    ...rowOf(resolved, 'task', lookup, actions),
    ...personalOf(resolved, lookup, actor.memberId),
    ...detailOf(resolved, lookup),
    ...(await withMaps(resolved, taskChoicesOf(resolved, lookup))),
    own: task,
    routineName: routine?.name || null,
    // The routine's own values and group, which the task shows where it has
    // none: the form shows them as what an empty field stays.
    routineFields: routine
      ? Object.fromEntries([...SHARED_FIELDS, 'groupId'].filter((f) => routine[f] !== undefined).map((f) => [f, routine[f]]))
      : null,
    imageUrl: imageFromRoutine ? todoImageUrl('routine', routine) : todoImageUrl('task', task),
    manages: managesIt,
    whyNot: await reasonsFor(resolved, 'task', actor, actions, { managesIt }),
    log: await logView({ taskId }, routine),
  };
};

// How many of a routine's tasks its page shows at first, and loads at a
// time after (Visa äldre).
export const ROUTINE_TASKS_FIRST = 3;
export const ROUTINE_TASKS_PAGE = 10;

/**
 * The tasks made from a routine, for its page, `limit` of them from `skip`: those under way first (posted, taken, waiting for
 * confirmation), newest first, then those done or closed, the last ended
 * first.
 * Each with what it is at, who did that and when.
 *
 * @returns {Promise<{rows: {taskId: string, status: string, byName: string|null, at: Date|null}[], more: boolean}>}
 */
export const routineTasks = async (routineId, actor, skip = 0, limit = ROUTINE_TASKS_PAGE) => {
  const routine = await getRoutine(routineId);
  refuseDraft(routine, actor);
  return tasksOfRoutine(routine, skip, limit);
};

export const tasksOfRoutine = async (routine, skip, limit) => {
  const routineId = routine._id;
  const fields = { status: 1, createdByMemberId: 1, takenByMemberId: 1, doneByMemberId: 1, createdAt: 1, takenAt: 1, doneAt: 1, statusChangedAt: 1, choiceKeys: 1 };
  const going = await Tasks.find({ routineId, status: { $in: UNDERWAY_TASK_STATUSES } }, { sort: { createdAt: -1, _id: -1 }, fields }).fetchAsync();
  // One more than the page, to know whether there are more. The page runs
  // through those under way, then on into the past ones.
  const wanted = limit + 1;
  const fromGoing = going.slice(skip, skip + wanted);
  const pastWanted = wanted - fromGoing.length;
  // Those ended, the last first by when they ended, as their cards say: a
  // done one when it was done (which may be given as earlier), a closed one
  // when it was closed; _id keeps the order whole across pages.
  const past = pastWanted > 0
    ? await Tasks.rawCollection().aggregate([
      { $match: { routineId, status: { $in: ['done', 'closed'] } } },
      { $addFields: { endedAt: { $cond: [{ $eq: ['$status', 'done'] }, { $ifNull: ['$doneAt', '$statusChangedAt'] }, '$statusChangedAt'] } } },
      { $sort: { endedAt: -1, _id: -1 } },
      { $skip: Math.max(0, skip - going.length) },
      { $limit: pastWanted },
      { $project: { ...fields, endedAt: 1 } },
    ]).toArray()
    : [];
  const page = [...fromGoing, ...past];
  const more = page.length > limit;
  page.length = Math.min(page.length, limit);
  const people = await namesOf(Members, page.flatMap((t) => [t.createdByMemberId, t.takenByMemberId, t.doneByMemberId]));
  const choiceNames = await choiceNamer(routine);
  const rows = page.map((t) => {
    const by = { open: t.createdByMemberId, inProgress: t.takenByMemberId, toConfirm: t.doneByMemberId, done: t.doneByMemberId }[t.status];
    const at = { open: t.createdAt, inProgress: t.takenAt, toConfirm: t.doneAt }[t.status] || t.endedAt || t.statusChangedAt;
    return { taskId: t._id, status: t.status, byName: people.get(by) || null, at: at || null, choiceNames: choiceNames(keysOfTask(t, routine)) };
  });
  return { rows, more };
};

/** One routine with everything its page shows, and the first of the tasks made from it. */
export const routineView = async (routineId, actor) => {
  const routine = await getRoutine(routineId);
  refuseDraft(routine, actor);
  const lookup = await lookupFor([routine]);
  const state = await routineState(routine);
  const actions = await actionsOnRoutine(routine, actor, state);
  const managesIt = await manages(actor, routine.groupId);
  return {
    ...rowOf(routine, 'routine', lookup, actions, state),
    ...personalOf(routine, lookup, actor.memberId),
    ...detailOf(routine, lookup),
    ...(await withMaps(routine, state.choices)),
    own: routine,
    tasks: await tasksOfRoutine(routine, 0, ROUTINE_TASKS_FIRST),
    imageUrl: todoImageUrl('routine', routine),
    manages: managesIt,
    whyNot: await reasonsFor(routine, 'routine', actor, actions, { managesIt, blocked: state.blocked }),
    log: await logView({ routineId }),
  };
};

/**
 * What a workshop's, area of interest's, course's or group's page shows
 * under Att göra: how many open tasks and published routines are there, and
 * the lists' filter that shows the same (`place`). At an area: what its groups answer for; at a steering
 * group: its area's, the steering group being its area; at an activity or
 * function group: what it answers for.
 *
 * @param {{workshopId?: string, groupId?: string}} where
 * @returns {Promise<{open: number, routines: number, place: string}>}
 */
export const sectionView = async ({ workshopId, groupId }) => {
  const groupWorkshops = await loadGroupWorkshops();
  const place = await placeFor({ workshopId, groupId }, groupWorkshops);
  const area = place.startsWith('area:') ? place.slice(5) : null;
  // The groups whose routines and tasks are here, counted in the database.
  const groupIds = area ? groupsAtWorkshop(groupWorkshops, area) : [groupId];
  const [open, routines] = await Promise.all([
    Tasks.find({ status: 'open', groupId: { $in: groupIds } }).countAsync(),
    Routines.find({ status: 'published', groupId: { $in: groupIds } }).countAsync(),
  ]);
  return { open, routines, place };
};

import { Meteor } from 'meteor/meteor';
import { Random } from 'meteor/random';
import { Routines } from '/imports/common/collections/routines';
import { Tasks } from '/imports/common/collections/tasks';
import { TaskLog } from '/imports/common/collections/taskLog';
import { Groups } from '/imports/common/collections/groups';
import {
  routineActions, saveMissing, publishMissing, hasChoices, activeChoices, ACTIVE_TASK_STATUSES, UNDERWAY_TASK_STATUSES, COMMENT_REQUIRED,
} from '/imports/common/lib/todoRules';
import { Spaces } from '/imports/common/collections/spaces';
import { todoChanges, changedFields, setChoices, keepUsedChoices } from './fields';
import { manages, meets } from './access';
import { recordChange } from '/imports/common/server/auditLog';
import { addLog } from './log';
import { storeImage, deleteImage } from './images';
import {
  refuse, missingError, conflictError, guardedUpdate, moveTo, checkContact, namesOf, choiceName,
} from './shared';

/**
 * Routines (plan/todo.md): anyone writes one as a draft, proposes it to a
 * group (or to none, and board chooses), and the group publishes it. Taking
 * and doing a published routine makes a task of it (tasks.js). Every change
 * is a line in its log. `actor` is from actorFor (access.js); each function
 * checks what the actor may (routineActions in common/lib/todoRules.js).
 */

export const getRoutine = async (routineId) => {
  const routine = await Routines.findOneAsync(routineId);
  if (!routine) throw new Meteor.Error('not-found', 'No such routine');
  return routine;
};

/**
 * Whether a task under way holds a choice (by key) of its routine: one for
 * none of them (no `choiceKeys`) holds them all, as one does a routine's
 * one implicit choice (key null), which every task of it holds.
 */
export const holds = (task, key) => key === null || !task.choiceKeys?.length || task.choiceKeys.includes(key);

/** Whether two tasks under way of a routine hold some choice both (holds). */
export const overlaps = (a, b) => (a.choiceKeys?.length ? a.choiceKeys : [null]).some((k) => holds(b, k));

/** The keys a task of a routine may hold: its choices', or its one implicit choice (null). */
export const slotsOf = (routine) => (hasChoices(routine) ? activeChoices(routine).map((c) => c.key) : [null]);

/**
 * Where routines stand, from one read of their tasks under way (posted,
 * taken, or waiting to be confirmed). Every routine has choices to take: its
 * own, or without them one implicit choice, the routine as a whole. Each is
 * under way when a task holds it (holds), the one worked on first, else the
 * oldest:
 *  - `slots`: each key (null for the implicit one) with its task under way,
 *    {taskId, status} or null;
 *  - `blocked` when every one is under way: one then acts on those tasks,
 *    not on the routine, however it has been edited since;
 *  - `underway`: the task, when blocked by one task alone, to go to;
 *  - `choices`, its own choices to be shown (`shown`, the default): each as
 *    its slot, with its space, its name and when it was last done; null
 *    without choices.
 * A routine not published has nothing under way. Without `shown` it is the
 * lock alone, for counting and for writes.
 *
 * @returns {Promise<Map<string, {slots: object[], blocked: boolean, underway: object|null, choices: object[]|null}>>} by routine id
 */
export const statesOf = async (routines, { shown = true } = {}) => {
  const published = routines.filter((r) => r.status === 'published');
  const withChoices = shown ? routines.filter(hasChoices) : [];
  const [tasks, lastDone, spaces] = await Promise.all([
    published.length
      ? Tasks.find(
        { routineId: { $in: published.map((r) => r._id) }, status: { $in: UNDERWAY_TASK_STATUSES } },
        { sort: { createdAt: 1, _id: 1 }, fields: { routineId: 1, status: 1, choiceKeys: 1 } },
      ).fetchAsync()
      : [],
    lastDoneOf(withChoices.filter((r) => r.status === 'published').map((r) => r._id)),
    namesOf(Spaces, withChoices.flatMap((r) => activeChoices(r).map((c) => c.spaceId))),
  ]);
  // The task under way holding a key: the one worked on first, else the oldest.
  const busyFor = (going, key) => {
    const holding = going.filter((t) => holds(t, key));
    const first = holding.find((t) => ACTIVE_TASK_STATUSES.includes(t.status)) || holding[0];
    return first ? { taskId: first._id, status: first.status } : null;
  };
  const tasksOf = Map.groupBy(tasks, (t) => t.routineId);
  return new Map(routines.map((routine) => {
    const going = tasksOf.get(routine._id) || [];
    const slots = slotsOf(routine).map((key) => ({ key, busy: busyFor(going, key) }));
    const blocked = slots.every((slot) => slot.busy);
    const one = blocked && slots.every((slot) => slot.busy.taskId === slots[0].busy.taskId);
    const choices = shown && hasChoices(routine)
      ? activeChoices(routine).map((c, i) => ({
        ...slots[i],
        spaceId: c.spaceId || null,
        label: choiceName(c, spaces),
        lastDoneAt: lastDone(routine._id, c.key),
      }))
      : null;
    return [routine._id, { slots, blocked, underway: one ? slots[0].busy : null, choices }];
  }));
};

/**
 * When each choice of these routines was last done: by a task for it, or by
 * one for none of them (holds). Gives a function of routine id and key.
 */
const lastDoneOf = async (routineIds) => {
  if (!routineIds.length) return () => null;
  const rows = await Tasks.rawCollection().aggregate([
    { $match: { routineId: { $in: routineIds }, status: 'done' } },
    { $unwind: { path: '$choiceKeys', preserveNullAndEmptyArrays: true } },
    { $group: { _id: { r: '$routineId', k: { $ifNull: ['$choiceKeys', null] } }, at: { $max: '$doneAt' } } },
  ]).toArray();
  const at = new Map(rows.map((r) => [`${r._id.r}/${r._id.k ?? ''}`, r.at]));
  return (routineId, key) => {
    const times = [at.get(`${routineId}/${key}`), at.get(`${routineId}/`)].filter(Boolean);
    return times.length ? new Date(Math.max(...times)) : null;
  };
};

/** The task under way holding any of these slot keys of a routine (`state` from statesOf), or null when all are free. */
export const busyOf = (state, keys) => state.slots.find((slot) => keys.includes(slot.key) && slot.busy)?.busy || null;

/** Where one routine stands (statesOf, with `opts`). */
export const routineState = async (routine, opts) => (await statesOf([routine], opts)).get(routine._id);

/** What the actor may do with a routine now; `state` when already read (routineState). */
export const actionsOnRoutine = async (routine, actor, state) => {
  const { blocked } = state || await routineState(routine, { shown: false });
  return routineActions(routine, {
    memberId: actor.memberId,
    isAdminish: actor.isAdminish,
    active: actor.active,
    manages: await manages(actor, routine.groupId),
    meets: meets(actor, routine),
    blocked,
    full: actor.full,
  });
};

const changedError = () => conflictError('routine');

/** Move a routine from one status to another, refused if someone changed it first. */
const move = (routine, to, $set, $unset) => moveTo(Routines, 'routine', routine, to, $set, $unset);

const requireAction = async (routine, actor, action) => {
  if (!(await actionsOnRoutine(routine, actor)).includes(action)) refuse();
};

/**
 * Create a routine: a draft, a proposal or, for one who manages its group,
 * published at once.
 *
 * @param {object} fields  as todoChanges takes them, and `image` ({imageBase64, mimeType}) if any
 * @param {{mode: 'draft'|'propose'|'publish'}} opts
 * @returns {Promise<string>} its id
 */
export const createRoutine = async (fields, { mode }, actor) => {
  if (!['draft', 'propose', 'publish'].includes(mode)) throw new Meteor.Error('bad-value', `Unknown mode "${mode}"`);
  if (!actor.active) refuse('Only active members may write routines');
  // Who wrote it is a member; the bare admin login has none.
  if (!actor.memberId) refuse('An account without a member can not write routines');
  const changes = await todoChanges(fields, { inherit: false });
  await setChoices(changes, fields.choices);
  const { $set } = changes;
  const missing = saveMissing($set);
  if (missing.length) throw missingError(missing, 'A routine needs');
  if (mode === 'publish') {
    if (!(await manages(actor, $set.groupId)) || !$set.groupId) refuse('Only its group may publish a routine');
    const lacks = publishMissing($set);
    if (lacks.length) throw missingError(lacks, 'To publish, a routine needs');
  }
  await checkContact($set, actor);
  const status = { draft: 'draft', propose: 'proposed', publish: 'published' }[mode];
  const now = new Date();
  // The image first: if it can not be stored, no routine is made.
  const routineId = Random.id();
  const image = fields.image ? await storeImage(fields.image, `routine-${routineId}-${Date.now()}`) : {};
  try {
    await Routines.insertAsync({
      _id: routineId, ...$set, ...image, status, createdByMemberId: actor.memberId, createdAt: now, updatedAt: now, statusChangedAt: now,
    });
  } catch (err) {
    await deleteImage(image.imageFileId);
    throw err;
  }
  await addLog({ routineId }, { type: mode === 'propose' ? 'proposed' : mode === 'publish' ? 'published' : 'created', memberId: actor.memberId, to: status, at: now });
  return routineId;
};

/**
 * Change a routine's fields, refused with 'conflict' if it changed since
 * `expectedUpdatedAt`. A published one must stay complete. Its tasks follow
 * it to a new group.
 */
export const updateRoutine = async (routineId, fields, actor, expectedUpdatedAt) => {
  const before = await getRoutine(routineId);
  await requireAction(before, actor, 'edit');
  if (expectedUpdatedAt !== undefined && (before.updatedAt?.getTime() ?? null) !== (expectedUpdatedAt?.getTime() ?? null)) {
    throw changedError();
  }
  const changes = await todoChanges(fields, { inherit: false });
  await setChoices(changes, fields.choices, before);
  const { $set, $unset } = changes;
  const after = { ...before, ...$set };
  for (const f of Object.keys($unset)) delete after[f];
  const missing = saveMissing(after);
  if (missing.length) throw missingError(missing, 'A routine needs');
  if (before.status === 'published') {
    const lacks = publishMissing(after);
    if (lacks.length) throw missingError(lacks, 'A published routine needs');
    // Moving it to another group is for those who manage that one too.
    if (!(await manages(actor, after.groupId))) refuse('You do not manage that group');
  }
  await checkContact(after, actor, before);
  // Refused if it was changed meanwhile, rather than saved over.
  await guardedUpdate(Routines, 'routine', before, Object.keys($unset).length ? { $set, $unset } : { $set }, { status: before.status });
  await keepUsedChoices(before, after);
  if ((before.groupId || null) !== (after.groupId || null)) {
    await Tasks.updateAsync({ routineId }, after.groupId ? { $set: { groupId: after.groupId } } : { $unset: { groupId: '' } }, { multi: true });
  }
  const fieldsChanged = changedFields(before, after);
  if (before.status !== 'draft' && fieldsChanged.length) {
    await addLog({ routineId }, { type: 'edited', memberId: actor.memberId, fields: fieldsChanged });
  }
};

/** Set or remove a routine's image (`image` null removes it). */
export const setRoutineImage = async (routineId, image, actor) => {
  const before = await getRoutine(routineId);
  await requireAction(before, actor, 'edit');
  const stored = image ? await storeImage(image, `routine-${routineId}-${Date.now()}`) : null;
  try {
    await guardedUpdate(Routines, 'routine', before, stored ? { $set: stored } : { $unset: { imageFileId: '', imageMimeType: '' } });
  } catch (err) {
    await deleteImage(stored?.imageFileId);
    throw err;
  }
  await deleteImage(before.imageFileId);
  if (before.status !== 'draft') await addLog({ routineId }, { type: 'edited', memberId: actor.memberId, fields: ['imageFileId'] });
};

/**
 * A transition of a routine: propose, publish, approve, reject, assign (a
 * group, `payload.groupId`), archive, restore, or a comment on its own.
 *
 * @param {{comment?: string, groupId?: string}} payload
 */
export const actOnRoutine = async (routineId, action, payload, actor) => {
  const routine = await getRoutine(routineId);
  await requireAction(routine, actor, action);
  const comment = payload?.comment;
  if (COMMENT_REQUIRED.includes(action) && !comment?.trim()) throw new Meteor.Error('bad-value', 'Say why');
  const log = (type, to) => addLog({ routineId }, { type, memberId: actor.memberId, comment, from: routine.status, to });
  switch (action) {
    case 'propose':
      await move(routine, 'proposed');
      return log('proposed', 'proposed');
    case 'publish':
    case 'approve': {
      const lacks = publishMissing(routine);
      if (lacks.length) throw missingError(lacks, 'To publish, a routine needs');
      await move(routine, 'published');
      return log(action === 'publish' ? 'published' : 'approved', 'published');
    }
    case 'reject':
      await move(routine, 'draft');
      return log('rejected', 'draft');
    case 'withdraw':
      await move(routine, 'draft');
      return log('withdrawn', 'draft');
    case 'assign': {
      const groupId = payload?.groupId;
      if (!groupId || !(await Groups.findOneAsync(groupId, { fields: { _id: 1 } }))) throw new Meteor.Error('not-found', 'No such group');
      await guardedUpdate(Routines, 'routine', routine, { $set: { groupId } }, { status: 'proposed' });
      return addLog({ routineId }, { type: 'assigned', memberId: actor.memberId, comment, to: groupId });
    }
    case 'archive':
      await move(routine, 'archived');
      return log('archived', 'archived');
    case 'restore':
      await move(routine, 'published');
      return log('restored', 'published');
    case 'comment': {
      // Text, a photo, or both, as on a task.
      if (!comment?.trim() && !payload?.image) throw new Meteor.Error('bad-value', 'A comment needs text or a photo');
      const image = payload?.image ? await storeImage(payload.image, `routine-${routineId}-comment-${Date.now()}`) : {};
      return addLog({ routineId }, { type: 'comment', memberId: actor.memberId, comment, ...image });
    }
    default:
      throw new Meteor.Error('bad-value', `Unknown action "${action}"`);
  }
};

/**
 * Remove a routine: a draft, by the one who wrote it; any routine without
 * tasks, by board and admin.
 */
export const removeRoutine = async (routineId, actor) => {
  const routine = await getRoutine(routineId);
  const mayRemove = (await actionsOnRoutine(routine, actor)).includes('remove')
    || (actor.isAdminish && !(await Tasks.findOneAsync({ routineId }, { fields: { _id: 1 } })));
  if (!mayRemove) refuse();
  // Its log goes with it, and the photos of its comments.
  const logImages = (await TaskLog.find({ routineId, imageFileId: { $exists: true } }, { fields: { imageFileId: 1 } }).fetchAsync())
    .map((l) => l.imageFileId);
  await Routines.removeAsync(routineId);
  await recordChange({ userId: actor.userId, domain: 'todo', action: 'remove', docId: routineId, before: routine });
  await TaskLog.removeAsync({ routineId });
  for (const fileId of [routine.imageFileId, ...logImages]) await deleteImage(fileId);
};

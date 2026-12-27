import { Meteor } from 'meteor/meteor';
import { Random } from 'meteor/random';
import { Routines } from '/imports/common/collections/routines';
import { Tasks } from '/imports/common/collections/tasks';
import { TaskLog } from '/imports/common/collections/taskLog';
import { Groups } from '/imports/common/collections/groups';
import {
  routineActions, saveMissing, publishMissing, ACTIVE_TASK_STATUSES,
} from '/imports/common/lib/todoRules';
import { todoChanges, changedFields, contactAllowed } from './fields';
import { manages, meets } from './access';
import { recordChange } from '/imports/common/server/auditLog';
import { addLog } from './log';
import { storeImage, deleteImage } from './images';

/**
 * Routines (plan/todo.md): anyone writes one as a draft, proposes it to a
 * group (or to none, and board chooses), and the group publishes it. Taking
 * and doing a published routine makes a task of it (tasks.js). Every change
 * is a line in its log. `actor` is from actorFor (access.js); each function
 * checks what the actor may (routineActions in common/lib/todoRules.js).
 */

const refuse = (why = 'You may not do this') => { throw new Meteor.Error('not-allowed', why); };

export const getRoutine = async (routineId) => {
  const routine = await Routines.findOneAsync(routineId);
  if (!routine) throw new Meteor.Error('not-found', 'No such routine');
  return routine;
};

/**
 * Where routines stand, from one read of their tasks: for each, the task of
 * it posted (open) or being worked on (taken, or waiting to be confirmed),
 * the one worked on first, else the oldest, with its step; one then takes or
 * does that task, not the routine, however it has been edited since. A
 * routine not published has none.
 *
 * @returns {Promise<Map<string, {taskId: string, status: string}>>} by routine id
 */
export const underwayOf = async (routines) => {
  const ids = routines.filter((r) => r.status === 'published').map((r) => r._id);
  const underway = new Map();
  if (!ids.length) return underway;
  const fields = { routineId: 1, status: 1 };
  const tasks = await Tasks.find(
    { routineId: { $in: ids }, status: { $in: ['open', ...ACTIVE_TASK_STATUSES] } },
    { sort: { createdAt: 1, _id: 1 }, fields },
  ).fetchAsync();
  for (const task of tasks) {
    const before = underway.get(task.routineId);
    if (!before || (!ACTIVE_TASK_STATUSES.includes(before.status) && ACTIVE_TASK_STATUSES.includes(task.status))) {
      underway.set(task.routineId, { taskId: task._id, status: task.status });
    }
  }
  return underway;
};

/** Where one routine stands (underwayOf). */
export const routineState = async (routine) => ({ underway: (await underwayOf([routine])).get(routine._id) || null });

/** The routine's task under way, if any (routineState). */
export const routineUnderway = async (routineId) => (await routineState(await getRoutine(routineId))).underway;

/** What the actor may do with a routine now; `state` when already read (routineState). */
export const actionsOnRoutine = async (routine, actor, state) => {
  const { underway } = state || await routineState(routine);
  return routineActions(routine, {
    memberId: actor.memberId,
    isAdminish: actor.isAdminish,
    active: actor.active,
    manages: await manages(actor, routine.groupId),
    meets: meets(actor, routine),
    underway: !!underway,
    full: actor.full,
  });
};

const requireAction = async (routine, actor, action) => {
  if (!(await actionsOnRoutine(routine, actor)).includes(action)) refuse();
};

const missingError = (missing, what) => new Meteor.Error('incomplete', `${what}: ${missing.join(', ')}`, { missing });

/**
 * Whom to ask must be one of the responsible group's. Only those who manage
 * the group may name one, as only they may see its members: when the name
 * is new (not `before`'s, nor the routine's a task inherits), the actor must
 * manage the group.
 */
const checkContact = async (doc, actor, before = null) => {
  const named = doc.contactMemberId && doc.contactMemberId !== before?.contactMemberId;
  if (named && !(await manages(actor, doc.groupId))) refuse('Only those who manage its group may name whom to ask');
  if (!(await contactAllowed(doc.contactMemberId, doc.groupId, actor))) {
    throw new Meteor.Error('bad-contact', 'Whom to ask must be a member of the responsible group');
  }
};

/** Move a routine from one status to another, refused if someone moved it first. */
const move = async (routine, to, $set = {}, $unset = {}) => {
  const now = new Date();
  const update = { $set: { ...$set, status: to, statusChangedAt: now, updatedAt: now } };
  if (Object.keys($unset).length) update.$unset = $unset;
  const n = await Routines.updateAsync({ _id: routine._id, status: routine.status }, update);
  if (!n) throw new Meteor.Error('conflict', 'Someone else changed this routine; reload it and try again');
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
  const { $set } = await todoChanges(fields, { inherit: false });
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
    throw new Meteor.Error('conflict', 'Someone else changed this routine; reload it and try again');
  }
  const { $set, $unset } = await todoChanges(fields, { inherit: false });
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
  $set.updatedAt = new Date();
  await Routines.updateAsync(routineId, Object.keys($unset).length ? { $set, $unset } : { $set });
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
  const update = image
    ? { $set: { ...(await storeImage(image, `routine-${routineId}-${Date.now()}`)), updatedAt: new Date() } }
    : { $set: { updatedAt: new Date() }, $unset: { imageFileId: '', imageMimeType: '' } };
  await Routines.updateAsync(routineId, update);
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
      const n = await Routines.updateAsync({ _id: routineId, status: 'proposed' }, { $set: { groupId, updatedAt: new Date() } });
      if (!n) throw new Meteor.Error('conflict', 'Someone else changed this routine; reload it and try again');
      return addLog({ routineId }, { type: 'assigned', memberId: actor.memberId, comment, to: groupId });
    }
    case 'archive':
      await move(routine, 'archived');
      return log('archived', 'archived');
    case 'restore':
      await move(routine, 'published');
      return log('restored', 'published');
    case 'comment':
      if (!comment?.trim()) throw new Meteor.Error('bad-value', 'A comment needs text');
      return addLog({ routineId }, { type: 'comment', memberId: actor.memberId, comment });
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
  await Routines.removeAsync(routineId);
  await recordChange({ userId: actor.userId, domain: 'todo', action: 'remove', docId: routineId, before: routine });
  await TaskLog.removeAsync({ routineId });
  await deleteImage(routine.imageFileId);
};

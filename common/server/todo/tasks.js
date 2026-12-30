import { Meteor } from 'meteor/meteor';
import { Random } from 'meteor/random';
import { Routines } from '/imports/common/collections/routines';
import { Tasks } from '/imports/common/collections/tasks';
import { TaskLog } from '/imports/common/collections/taskLog';
import { Groups } from '/imports/common/collections/groups';
import {
  taskActions, resolveTask, saveMissing, publishMissing, photoRequired, completedStatus, approvedStatus, doneTimeError, workersOf,
  hasChoices, activeChoices, UNDERWAY_TASK_STATUSES, COMMENT_REQUIRED,
} from '/imports/common/lib/todoRules';
import { todoChanges, changedFields } from './fields';
import { manages, meets, actorFor } from './access';
import { Members } from '/imports/common/collections/members';
import { recordChange } from '/imports/common/server/auditLog';
import { addLog } from './log';
import { storeImage, deleteImage } from './images';
import { getRoutine, actionsOnRoutine, routineState, overlaps, busyOf, slotsOf } from './routines';
import {
  refuse, missingError, conflictError, guardedUpdate, moveTo, checkContact,
} from './shared';

/**
 * Tasks (plan/todo.md): one time something is done, of a routine or on its
 * own. Created as a draft, a proposal, open for anyone (post) or taken by its
 * creator (self); from a routine taken (Ta) or done at once (Gjort). Then
 * taken, completed (Klar), confirmed or returned, released or closed. Every
 * transition is a line in its log. `actor` is from actorFor (access.js); each
 * function checks what the actor may (taskActions in common/lib/todoRules.js).
 */

const conflict = () => conflictError('task');

export const getTask = async (taskId) => {
  const task = await Tasks.findOneAsync(taskId);
  if (!task) throw new Meteor.Error('not-found', 'No such task');
  return task;
};

/** A task as shown, with its routine's fields where it has none, and the routine. */
export const resolvedTask = async (task) => {
  const routine = task.routineId ? await Routines.findOneAsync(task.routineId) : null;
  return { task: resolveTask(task, routine), routine };
};

/** What the actor may do with a task (resolved) now. */
export const actionsOnTask = async (resolved, actor) =>
  taskActions(resolved, {
    memberId: actor.memberId,
    isAdminish: actor.isAdminish,
    active: actor.active,
    manages: await manages(actor, resolved.groupId),
    meets: meets(actor, resolved),
    full: actor.full,
  });

const requireAction = async (resolved, actor, action) => {
  if (!(await actionsOnTask(resolved, actor)).includes(action)) refuse();
};

/**
 * Move a task from one status to another, refused if someone changed it
 * since it was read: moved it, edited it, or joined or left its helpers,
 * which a move that sets them would otherwise overwrite.
 */
const move = (task, to, $set, $unset) => moveTo(Tasks, 'task', task, to, $set, $unset);

/** When it was done, as reported: now if not given; refused as doneTimeError says. */
const doneTime = (at) => {
  if (!at) return new Date();
  const error = doneTimeError(at);
  if (error) throw new Meteor.Error(error, 'Not a time it can have been done');
  return at;
};

/**
 * The report of one who did it (Gjort or Klar): when, a comment and a photo,
 * which the task may require. The photo goes to the log line.
 */
const report = async (resolved, payload, baseName) => {
  if (photoRequired(resolved) && !payload?.image) {
    throw new Meteor.Error('photo-required', 'A photo of the result is required');
  }
  const image = payload?.image ? await storeImage(payload.image, baseName) : {};
  return { at: doneTime(payload?.at), comment: payload?.comment, image };
};

/**
 * Create a task of its own.
 *
 * @param {object} fields  as todoChanges takes them, `selfAssign` for a proposal,
 *   and `image` ({imageBase64, mimeType}) if any
 * @param {{mode: 'draft'|'propose'|'post'|'self'}} opts
 *   post: open for anyone; self: taken by its creator at once. Both publish
 *   it, which is for those who manage its group.
 * @returns {Promise<string>} its id
 */
export const createTask = async (fields, { mode }, actor) => {
  if (!['draft', 'propose', 'post', 'self'].includes(mode)) throw new Meteor.Error('bad-value', `Unknown mode "${mode}"`);
  if (!actor.active) refuse('Only active members may write tasks');
  // Who wrote it is a member; the bare admin login has none.
  if (!actor.memberId) refuse('An account without a member can not write tasks');
  const { $set } = await todoChanges(fields, { inherit: false });
  const missing = saveMissing($set);
  if (missing.length) throw missingError(missing, 'A task needs');
  if (mode === 'post' || mode === 'self') {
    if (!$set.groupId || !(await manages(actor, $set.groupId))) refuse('Only its group may publish a task');
    const lacks = publishMissing($set);
    if (lacks.length) throw missingError(lacks, 'To publish, a task needs');
  }
  // Taken at once, so only by one who holds what it asks, as for Ta.
  if (mode === 'self' && !meets(actor, $set)) refuse('You do not hold what the task requires');
  await checkContact($set, actor);
  const status = { draft: 'draft', propose: 'proposed', post: 'open', self: 'inProgress' }[mode];
  const now = new Date();
  // The image first: if it can not be stored, no task is made.
  const taskId = Random.id();
  const image = fields.image ? await storeImage(fields.image, `task-${taskId}-${Date.now()}`) : {};
  try {
    await Tasks.insertAsync({
      _id: taskId,
      ...$set,
      ...image,
      status,
      ...(mode === 'propose' && fields.selfAssign ? { selfAssign: true } : {}),
      ...(mode === 'self' ? { takenByMemberId: actor.memberId, takenAt: now } : {}),
      createdByMemberId: actor.memberId,
      createdAt: now,
      updatedAt: now,
      statusChangedAt: now,
    });
  } catch (err) {
    await deleteImage(image.imageFileId);
    throw err;
  }
  const type = { draft: 'created', propose: 'proposed', post: 'published', self: 'took' }[mode];
  await addLog({ taskId }, { type, memberId: actor.memberId, to: status, at: now });
  return taskId;
};

/** Refused: what one would take is held by a task under way (`busy`, {taskId}), the one to go to. */
const busyError = (busy) => new Meteor.Error('busy', 'A task of the routine is under way for that', { taskId: busy.taskId });

/**
 * After making a task of a routine that is now under way: if others were
 * made at the same moment (all found what they hold free), they are settled
 * in the order made: each stays unless one before it that stayed holds some
 * choice it holds too (overlaps); one that does is removed, refused as busy.
 * Every caller settles the same tasks the same way, so a task removed for
 * another does not in turn remove a third.
 */
export const keepFirstUnderway = async (routineId, taskId) => {
  const going = await Tasks.find(
    { routineId, status: { $in: UNDERWAY_TASK_STATUSES } },
    { sort: { createdAt: 1, _id: 1 }, fields: { _id: 1, choiceKeys: 1 } },
  ).fetchAsync();
  const stayed = [];
  for (const task of going) {
    const first = stayed.find((t) => overlaps(t, task));
    if (task._id === taskId) {
      if (!first) return;
      await Tasks.removeAsync(taskId);
      throw busyError({ taskId: first._id });
    }
    if (!first) stayed.push(task);
  }
};

/**
 * After making a task for choices (`keys`): if the routine was edited
 * meanwhile and offers one of them no more, the task is removed, refused as
 * changed. The edit checks the same after it is saved (keepUsedChoices).
 */
export const keepOffered = async (routineId, taskId, keys) => {
  if (!keys.some(Boolean)) return;
  const offered = activeChoices(await Routines.findOneAsync(routineId, { fields: { choices: 1 } })).map((c) => c.key);
  if (keys.every((k) => offered.includes(k))) return;
  await Tasks.removeAsync(taskId);
  throw conflictError('routine');
};

/**
 * The slot keys of a routine that a new task of it is for: the choices
 * `keys` names, in the routine's order, or without choices its one implicit
 * slot (slotsOf); refused when it has choices and none is given, or one is
 * not offered.
 *
 * @returns {(string|null)[]}
 */
const chosen = (routine, keys) => {
  if (!hasChoices(routine)) return slotsOf(routine);
  const wanted = [...new Set(keys || [])];
  if (!wanted.length) throw new Meteor.Error('choices-required', 'Say which it is for');
  const offered = activeChoices(routine).map((c) => c.key);
  if (wanted.some((k) => !offered.includes(k))) throw new Meteor.Error('bad-value', 'No such choice');
  return offered.filter((k) => wanted.includes(k));
};

/**
 * What Klar (or Gjort) on a task with choices (resolved: `choices`, keysOfTask)
 * says was done: the choices `keys` names among its own, at least one; those
 * left out are free again, and their keys go in the log. Without `keys`, all
 * of them.
 *
 * @returns {{$set: object, choicesLeft: string[]}}
 */
const narrowed = (task, keys) => {
  const own = (task.choices || []).map((c) => c.key);
  if (!own.length || !keys) return { $set: {}, choicesLeft: [] };
  const kept = own.filter((k) => keys.includes(k));
  if (!kept.length) throw new Meteor.Error('choices-required', 'Say which were done');
  return { $set: { choiceKeys: kept }, choicesLeft: own.filter((k) => !keys.includes(k)) };
};

/**
 * Make a task of a published routine: take it (Ta), report it done at once
 * (Gjort), or post it open for anyone (Lägg ut), which any active member may
 * who sees it is needed, with a comment on why. The task takes every field
 * from the routine; those who manage its group may edit it afterwards. None
 * of them for what a task under way holds (routineState): one acts on that
 * task. A routine with choices makes a task for those chosen (`choiceKeys`),
 * none of them under way; another may be under way for the others.
 *
 * @param {{mode: 'take'|'done'|'post', choiceKeys?: string[], at?: Date, comment?: string,
 *          image?: {imageBase64: string, mimeType: string}}} args
 * @returns {Promise<string>} the task's id
 */
export const taskFromRoutine = async (routineId, { mode, choiceKeys, ...payload }, actor) => {
  const routine = await getRoutine(routineId);
  if (!['take', 'done', 'post'].includes(mode)) throw new Meteor.Error('bad-value', `Unknown mode "${mode}"`);
  // Under way, the task is what one takes or does: say so, for a page
  // shown before it was posted or taken, to show it as it now is.
  const state = await routineState(routine, { shown: false });
  // Nothing left: say so before asking which.
  if (state.blocked) throw busyError(state.slots[0].busy);
  const keys = chosen(routine, choiceKeys);
  const busy = busyOf(state, keys);
  if (busy) throw busyError(busy);
  if (!(await actionsOnRoutine(routine, actor, state)).includes(mode)) refuse();
  const now = new Date();
  const base = {
    routineId,
    ...(routine.groupId ? { groupId: routine.groupId } : {}),
    ...(hasChoices(routine) ? { choiceKeys: keys } : {}),
    createdByMemberId: actor.memberId,
    createdAt: now,
    updatedAt: now,
    statusChangedAt: now,
  };
  if (mode === 'post') {
    const taskId = await Tasks.insertAsync({ ...base, status: 'open' });
    await keepOffered(routineId, taskId, keys);
    await keepFirstUnderway(routineId, taskId);
    await addLog({ taskId }, { type: 'published', memberId: actor.memberId, to: 'open', at: now, comment: payload.comment });
    return taskId;
  }
  if (mode === 'take') {
    const taskId = await Tasks.insertAsync({ ...base, status: 'inProgress', takenByMemberId: actor.memberId, takenAt: now });
    await keepOffered(routineId, taskId, keys);
    await keepFirstUnderway(routineId, taskId);
    await addLog({ taskId }, { type: 'took', memberId: actor.memberId, to: 'inProgress', at: now });
    return taskId;
  }
  const done = await report(routine, payload, `routine-${routineId}-done-${Date.now()}`);
  const taskId = await Tasks.insertAsync({ ...base, status: 'done', doneByMemberId: actor.memberId, doneAt: done.at });
  await keepOffered(routineId, taskId, keys);
  await addLog({ taskId }, {
    type: 'done', memberId: actor.memberId, to: 'done', at: now, comment: done.comment, ...done.image,
  });
  return taskId;
};

/**
 * Change a task's fields, refused with 'conflict' if it changed since
 * `expectedUpdatedAt`. On a task of a routine an empty field is the
 * routine's. A published task must stay complete.
 */
export const updateTask = async (taskId, fields, actor, expectedUpdatedAt) => {
  const before = await getTask(taskId);
  const { task: resolvedBefore, routine } = await resolvedTask(before);
  await requireAction(resolvedBefore, actor, 'edit');
  if (expectedUpdatedAt !== undefined && (before.updatedAt?.getTime() ?? null) !== (expectedUpdatedAt?.getTime() ?? null)) throw conflict();
  const inherit = !!before.routineId;
  const { $set, $unset } = await todoChanges(fields, { inherit });
  if (fields.selfAssign !== undefined && before.status === 'draft') $set.selfAssign = !!fields.selfAssign;
  const after = { ...before, ...$set };
  for (const f of Object.keys($unset)) delete after[f];
  const resolvedAfter = resolveTask(after, routine);
  const missing = saveMissing(resolvedAfter);
  if (missing.length) throw missingError(missing, 'A task needs');
  if (!['draft', 'proposed'].includes(before.status)) {
    const lacks = publishMissing(resolvedAfter);
    if (lacks.length) throw missingError(lacks, 'A published task needs');
    if (!(await manages(actor, resolvedAfter.groupId))) refuse('You do not manage that group');
  }
  await checkContact(resolvedAfter, actor, resolvedBefore);
  // Refused if it was taken, moved or changed meanwhile, rather than saved
  // over or not at all.
  await guardedUpdate(Tasks, 'task', before, Object.keys($unset).length ? { $set, $unset } : { $set }, { status: before.status });
  const fieldsChanged = changedFields(resolvedBefore, resolvedAfter);
  if (before.status !== 'draft' && fieldsChanged.length) {
    await addLog({ taskId }, { type: 'edited', memberId: actor.memberId, fields: fieldsChanged });
  }
};

/** Set or remove a task's own image (`image` null removes it, and a task of a routine shows the routine's). */
export const setTaskImage = async (taskId, image, actor) => {
  const before = await getTask(taskId);
  const { task: resolved } = await resolvedTask(before);
  await requireAction(resolved, actor, 'edit');
  const stored = image ? await storeImage(image, `task-${taskId}-${Date.now()}`) : null;
  try {
    await guardedUpdate(Tasks, 'task', before, stored ? { $set: stored } : { $unset: { imageFileId: '', imageMimeType: '' } });
  } catch (err) {
    await deleteImage(stored?.imageFileId);
    throw err;
  }
  await deleteImage(before.imageFileId);
  if (before.status !== 'draft') await addLog({ taskId }, { type: 'edited', memberId: actor.memberId, fields: ['imageFileId'] });
};

/**
 * A transition of a task, or a comment on its own:
 *  - propose, publish (open), doSelf (taken by its creator): from a draft;
 *  - approve, reject (back to a draft), assign (a group, `payload.groupId`): a proposal;
 *  - withdraw (back to a draft): a proposal, by the one who proposed it;
 *  - take, done (Gjort): an open task;
 *  - complete (Klar), release (Släpp): a task in progress, by the one who took it;
 *    Klar also by one who helps, for them all;
 *  - help (Hjälp till), leave (Sluta hjälpa till): a shared task in progress;
 *  - confirm, return (Komplettera): a task to be confirmed;
 *  - close: an open task or one in progress that is no longer needed.
 *
 * Gjort and Klar on a task with choices may name those done (`choiceKeys`),
 * leaving the others free.
 *
 * @param {{comment?: string, groupId?: string, at?: Date, image?: {imageBase64: string, mimeType: string},
 *          choiceKeys?: string[]}} payload
 */
export const actOnTask = async (taskId, action, payload, actor) => {
  const task = await getTask(taskId);
  const { task: resolved } = await resolvedTask(task);
  await requireAction(resolved, actor, action);
  const comment = payload?.comment;
  // Komplettera says what is missing, Avslå why not.
  if (COMMENT_REQUIRED.includes(action) && !comment?.trim()) throw new Meteor.Error('bad-value', 'Say why');
  const memberId = actor.memberId;
  const log = (type, to, extra = {}) => addLog({ taskId }, { type, memberId, comment, from: task.status, to, ...extra });
  const complete = () => {
    const lacks = publishMissing(resolved);
    if (lacks.length) throw missingError(lacks, 'To publish, a task needs');
  };
  switch (action) {
    case 'propose':
      await move(task, 'proposed');
      return log('proposed', 'proposed');
    case 'publish':
      complete();
      await move(task, 'open');
      return log('published', 'open');
    case 'doSelf': {
      complete();
      await move(task, 'inProgress', { takenByMemberId: memberId, takenAt: new Date() });
      return log('took', 'inProgress');
    }
    case 'approve': {
      complete();
      // The proposer gets it only if they hold what it asks; else it is open.
      const proposer = task.selfAssign ? await Members.findOneAsync(task.createdByMemberId) : null;
      const proposerMeets = !!proposer && meets(await actorFor({ member: proposer, active: true }), resolved);
      const to = approvedStatus(task, proposerMeets);
      await move(task, to, to === 'inProgress' ? { takenByMemberId: task.createdByMemberId, takenAt: new Date() } : {});
      return log('approved', to);
    }
    case 'reject':
      await move(task, 'draft');
      return log('rejected', 'draft');
    case 'withdraw':
      await move(task, 'draft');
      return log('withdrawn', 'draft');
    case 'assign': {
      const groupId = payload?.groupId;
      if (!groupId || !(await Groups.findOneAsync(groupId, { fields: { _id: 1 } }))) throw new Meteor.Error('not-found', 'No such group');
      await guardedUpdate(Tasks, 'task', task, { $set: { groupId } }, { status: 'proposed' });
      return addLog({ taskId }, { type: 'assigned', memberId, comment, to: groupId });
    }
    case 'take':
      await move(task, 'inProgress', { takenByMemberId: memberId, takenAt: new Date() });
      return log('took', 'inProgress');
    case 'help': {
      const n = await Tasks.updateAsync(
        { _id: taskId, status: 'inProgress', takenByMemberId: { $ne: memberId } },
        { $addToSet: { helperMemberIds: memberId }, $set: { updatedAt: new Date() } },
      );
      if (!n) throw conflict();
      return log('helped', 'inProgress');
    }
    case 'leave': {
      const n = await Tasks.updateAsync(
        { _id: taskId, status: 'inProgress', helperMemberIds: memberId },
        { $pull: { helperMemberIds: memberId }, $set: { updatedAt: new Date() } },
      );
      if (!n) throw conflict();
      return log('left', 'inProgress');
    }
    case 'done': {
      const only = narrowed(resolved, payload?.choiceKeys);
      const done = await report(resolved, payload, `task-${taskId}-done-${Date.now()}`);
      await move(task, 'done', { ...only.$set, doneByMemberId: memberId, doneAt: done.at });
      return log('done', 'done', { comment: done.comment, ...done.image, choicesLeft: only.choicesLeft });
    }
    case 'complete': {
      const only = narrowed(resolved, payload?.choiceKeys);
      const done = await report(resolved, payload, `task-${taskId}-done-${Date.now()}`);
      const to = completedStatus(resolved);
      // Those who helped are kept, the one who took it among them when a
      // helper said it was done, so that it is everyone's who did it.
      const helpers = workersOf(task).filter((id) => id !== memberId);
      await move(task, to,
        { ...only.$set, doneByMemberId: memberId, doneAt: done.at, ...(helpers.length ? { helperMemberIds: helpers } : {}) },
        to === 'done' ? { takenByMemberId: '', takenAt: '' } : {});
      return log('completed', to, { comment: done.comment, ...done.image, choicesLeft: only.choicesLeft });
    }
    case 'release': {
      // A task taken from a routine was never posted: released, it is closed,
      // and the routine is there to be taken again.
      // With others helping, the first of them goes on with it.
      const [next, ...rest] = task.helperMemberIds || [];
      if (next) {
        await move(task, 'inProgress', { takenByMemberId: next, takenAt: new Date(), helperMemberIds: rest });
        return log('released', 'inProgress');
      }
      const posted = !task.routineId || !!(await TaskLog.findOneAsync({ taskId, type: 'published' }, { fields: { _id: 1 } }));
      const to = posted ? 'open' : 'closed';
      await move(task, to, {}, { takenByMemberId: '', takenAt: '' });
      return log('released', to);
    }
    case 'confirm':
      await move(task, 'done', {}, { takenByMemberId: '', takenAt: '' });
      return log('confirmed', 'done');
    case 'return':
      // Back to the one who did it, in progress, with what is missing.
      await move(task, 'inProgress', { takenByMemberId: task.doneByMemberId || task.takenByMemberId, takenAt: new Date() });
      return log('returned', 'inProgress');
    case 'close':
      await move(task, 'closed', {}, { takenByMemberId: '', takenAt: '', helperMemberIds: '' });
      return log('closed', 'closed');
    case 'comment': {
      if (!comment?.trim() && !payload?.image) throw new Meteor.Error('bad-value', 'A comment needs text or a photo');
      const image = payload?.image ? await storeImage(payload.image, `task-${taskId}-comment-${Date.now()}`) : {};
      return addLog({ taskId }, { type: 'comment', memberId, comment, ...image });
    }
    default:
      throw new Meteor.Error('bad-value', `Unknown action "${action}"`);
  }
};

/**
 * Remove a task: a draft, by the one who wrote it; any task, by board and
 * admin. Its log and images go with it.
 */
export const removeTask = async (taskId, actor) => {
  const task = await getTask(taskId);
  const { task: resolved } = await resolvedTask(task);
  if (!actor.isAdminish && !(await actionsOnTask(resolved, actor)).includes('remove')) refuse();
  const logImages = (await TaskLog.find({ taskId, imageFileId: { $exists: true } }, { fields: { imageFileId: 1 } }).fetchAsync())
    .map((l) => l.imageFileId);
  await Tasks.removeAsync(taskId);
  await recordChange({ userId: actor.userId, domain: 'todo', action: 'remove', docId: taskId, before: task });
  await TaskLog.removeAsync({ taskId });
  for (const fileId of [task.imageFileId, ...logImages]) await deleteImage(fileId);
};

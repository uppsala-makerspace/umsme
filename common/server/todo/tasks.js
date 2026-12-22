import { Meteor } from 'meteor/meteor';
import { Random } from 'meteor/random';
import { Routines } from '/imports/common/collections/routines';
import { Tasks } from '/imports/common/collections/tasks';
import { TaskLog } from '/imports/common/collections/taskLog';
import { Groups } from '/imports/common/collections/groups';
import {
  taskActions, resolveTask, saveMissing, publishMissing, photoRequired, completedStatus, approvedStatus, doneTimeError,
} from '/imports/common/lib/todoRules';
import { todoChanges, changedFields, contactAllowed } from './fields';
import { manages, meets } from './access';
import { recordChange } from '/imports/common/server/auditLog';
import { addLog } from './log';
import { storeImage, deleteImage } from './images';
import { getRoutine, actionsOnRoutine, routineState } from './routines';

/**
 * Tasks (plan/todo.md): one time something is done, of a routine or on its
 * own. Created as a draft, a proposal, open for anyone (post) or taken by its
 * creator (self); from a routine taken (Ta) or done at once (Gjort). Then
 * taken, completed (Klar), confirmed or returned, released or closed. Every
 * transition is a line in its log. `actor` is from actorFor (access.js); each
 * function checks what the actor may (taskActions in common/lib/todoRules.js).
 */

const refuse = (why = 'You may not do this') => { throw new Meteor.Error('not-allowed', why); };
const missingError = (missing, what) => new Meteor.Error('incomplete', `${what}: ${missing.join(', ')}`, { missing });
const conflict = () => new Meteor.Error('conflict', 'Someone else changed this task; reload it and try again');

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

/** Move a task from one status to another, refused if someone moved it first. */
const move = async (task, to, $set = {}, $unset = {}) => {
  const now = new Date();
  const update = { $set: { ...$set, status: to, statusChangedAt: now, updatedAt: now } };
  if (Object.keys($unset).length) update.$unset = $unset;
  const n = await Tasks.updateAsync({ _id: task._id, status: task.status }, update);
  if (!n) throw conflict();
};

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

/**
 * Make a task of a published routine: take it (Ta), report it done at once
 * (Gjort), or post it open for anyone (Lägg ut), which any active member may
 * who sees it is needed, with a comment on why; only its group may give the
 * posted task `fields` of its own over the routine's. Taken or done while a
 * task of it is posted, it is that task that is taken or done.
 *
 * @param {{mode: 'take'|'done'|'post', fields?: object, at?: Date, comment?: string,
 *          image?: {imageBase64: string, mimeType: string}}} args
 * @returns {Promise<string>} the task's id
 */
export const taskFromRoutine = async (routineId, { mode, fields = {}, ...payload }, actor) => {
  const routine = await getRoutine(routineId);
  const action = { take: 'take', done: 'done', post: 'post' }[mode];
  if (!action) throw new Meteor.Error('bad-value', `Unknown mode "${mode}"`);
  const state = await routineState(routine);
  if (!(await actionsOnRoutine(routine, actor, state)).includes(action)) refuse();
  if (mode === 'post' && Object.keys(fields).length && !(await manages(actor, routine.groupId))) {
    refuse('Only its group may change what is posted');
  }
  if (mode !== 'post') {
    const { posted } = state;
    if (posted) {
      await actOnTask(posted._id, action, payload, actor);
      return posted._id;
    }
  }
  const now = new Date();
  const own = mode === 'post' ? (await todoChanges(fields, { inherit: true })).$set : {};
  const base = {
    ...own,
    routineId,
    ...(routine.groupId ? { groupId: routine.groupId } : {}),
    createdByMemberId: actor.memberId,
    createdAt: now,
    updatedAt: now,
    statusChangedAt: now,
  };
  if (mode === 'post') {
    const resolved = resolveTask(own, routine);
    await checkContact(resolved, actor, routine);
    const taskId = await Tasks.insertAsync({ ...base, status: 'open' });
    await addLog({ taskId }, { type: 'published', memberId: actor.memberId, to: 'open', at: now, comment: payload.comment });
    return taskId;
  }
  if (mode === 'take') {
    const taskId = await Tasks.insertAsync({ ...base, status: 'inProgress', takenByMemberId: actor.memberId, takenAt: now });
    await addLog({ taskId }, { type: 'took', memberId: actor.memberId, to: 'inProgress', at: now });
    return taskId;
  }
  const done = await report(routine, payload, `routine-${routineId}-done-${Date.now()}`);
  const taskId = await Tasks.insertAsync({ ...base, status: 'done', doneByMemberId: actor.memberId, doneAt: done.at });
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
  if (inherit) delete $unset.groupId;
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
  $set.updatedAt = new Date();
  await Tasks.updateAsync({ _id: taskId, status: before.status }, Object.keys($unset).length ? { $set, $unset } : { $set });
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
  const update = image
    ? { $set: { ...(await storeImage(image, `task-${taskId}-${Date.now()}`)), updatedAt: new Date() } }
    : { $set: { updatedAt: new Date() }, $unset: { imageFileId: '', imageMimeType: '' } };
  await Tasks.updateAsync(taskId, update);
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
 *  - confirm, return (Komplettera): a task to be confirmed;
 *  - close: an open task or one in progress that is no longer needed.
 *
 * @param {{comment?: string, groupId?: string, at?: Date, image?: {imageBase64: string, mimeType: string}}} payload
 */
export const actOnTask = async (taskId, action, payload, actor) => {
  const task = await getTask(taskId);
  const { task: resolved } = await resolvedTask(task);
  await requireAction(resolved, actor, action);
  const comment = payload?.comment;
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
      const to = approvedStatus(task);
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
      const n = await Tasks.updateAsync({ _id: taskId, status: 'proposed' }, { $set: { groupId, updatedAt: new Date() } });
      if (!n) throw conflict();
      return addLog({ taskId }, { type: 'assigned', memberId, comment, to: groupId });
    }
    case 'take':
      await move(task, 'inProgress', { takenByMemberId: memberId, takenAt: new Date() });
      return log('took', 'inProgress');
    case 'done': {
      const done = await report(resolved, payload, `task-${taskId}-done-${Date.now()}`);
      await move(task, 'done', { doneByMemberId: memberId, doneAt: done.at });
      return log('done', 'done', { comment: done.comment, ...done.image });
    }
    case 'complete': {
      const done = await report(resolved, payload, `task-${taskId}-done-${Date.now()}`);
      const to = completedStatus(resolved);
      await move(task, to, { doneByMemberId: memberId, doneAt: done.at }, to === 'done' ? { takenByMemberId: '', takenAt: '' } : {});
      return log('completed', to, { comment: done.comment, ...done.image });
    }
    case 'release': {
      // A task taken from a routine was never posted: released, it is closed,
      // and the routine is there to be taken again.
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
      if (!comment?.trim()) throw new Meteor.Error('bad-value', 'Say what is missing');
      await move(task, 'inProgress', { takenByMemberId: task.doneByMemberId || task.takenByMemberId, takenAt: new Date() });
      return log('returned', 'inProgress');
    case 'close':
      await move(task, 'closed', {}, { takenByMemberId: '', takenAt: '' });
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

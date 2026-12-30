import { Routines } from '/imports/common/collections/routines';
import { Tasks } from '/imports/common/collections/tasks';
import { TaskLog } from '/imports/common/collections/taskLog';

/**
 * Att göra (plan/todo.md): routines, tasks and their logs, as the domain
 * functions in common/server/todo/ leave them. A log line is given as
 * [type, memberId, at, comment?]; the first sets when it was created.
 */

const logLines = (subject, lines) =>
  Promise.all(lines.map(([type, memberId, at, comment]) =>
    TaskLog.insertAsync({ ...subject, type, memberId, at, ...(comment ? { comment } : {}) })));

/**
 * A routine. Its `log` defaults to one line for its status.
 *
 * @returns {Promise<string>} its id
 */
export const makeRoutine = async ({ status = 'published', createdByMemberId, createdAt, log, ...fields }) => {
  const routineId = await Routines.insertAsync({
    confirmation: 'none', resultPhoto: 'none', ...fields,
    status, createdByMemberId, createdAt, updatedAt: createdAt, statusChangedAt: createdAt,
  });
  const first = { draft: 'created', proposed: 'proposed', published: 'published', archived: 'published' }[status];
  await logLines({ routineId }, log || [[first, createdByMemberId, createdAt]]);
  return routineId;
};

/**
 * A task, of `routine` (a document with _id and groupId) or of its own. Its
 * status follows from what is given: takenBy in progress, doneBy done unless
 * the status says otherwise. The log is given whole. Of a routine with
 * choices, `choiceKeys` are the keys of those it is for.
 *
 * @returns {Promise<string>} its id
 */
export const makeTask = async ({
  routine = null, status, createdByMemberId, createdAt, takenBy, takenAt, helpers = [], doneBy, doneAt, log = [], choiceKeys = [], ...fields
}) => {
  const changedAt = log.length ? log[log.length - 1][2] : createdAt;
  const taskId = await Tasks.insertAsync({
    ...(routine ? { routineId: routine._id, groupId: routine.groupId } : { confirmation: 'none', resultPhoto: 'none', sharing: 'single' }),
    ...(choiceKeys.length ? { choiceKeys } : {}),
    ...fields,
    status,
    createdByMemberId,
    ...(takenBy ? { takenByMemberId: takenBy, takenAt: takenAt || createdAt } : {}),
    ...(helpers.length ? { helperMemberIds: helpers } : {}),
    ...(doneBy ? { doneByMemberId: doneBy, doneAt } : {}),
    createdAt,
    updatedAt: changedAt,
    statusChangedAt: changedAt,
  });
  await logLines({ taskId }, log);
  return taskId;
};

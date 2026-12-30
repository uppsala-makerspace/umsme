import { TaskLog } from '/imports/common/collections/taskLog';

/**
 * Add a line to the log of a task or a routine. Lines are never changed.
 *
 * @param {{taskId?: string, routineId?: string}} subject
 * @param {{type: string, memberId?: string, at?: Date, comment?: string, imageFileId?: string,
 *          imageMimeType?: string, from?: string, to?: string, fields?: string[], choicesLeft?: string[]}} entry
 * @returns {Promise<string>} the line's id
 */
export const addLog = (subject, { at = new Date(), comment, fields, choicesLeft, memberId, ...entry }) =>
  TaskLog.insertAsync({
    ...(subject.taskId ? { taskId: subject.taskId } : { routineId: subject.routineId }),
    ...entry,
    // None for the bare admin login, which has no member.
    ...(memberId ? { memberId } : {}),
    at,
    ...(comment?.trim() ? { comment: comment.trim() } : {}),
    ...(fields?.length ? { fields } : {}),
    ...(choicesLeft?.length ? { choicesLeft } : {}),
  });

/** The log of a task or a routine, oldest first. */
export const logOf = (subject) =>
  TaskLog.find(subject.taskId ? { taskId: subject.taskId } : { routineId: subject.routineId }, { sort: { at: 1 } }).fetchAsync();

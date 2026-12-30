import { Routines } from '/imports/common/collections/routines';
import { Tasks } from '/imports/common/collections/tasks';
import { resolveTask, activeChoices } from '/imports/common/lib/todoRules';
import { actionsOnTask, getTask, resolvedTask } from './tasks';
import { actionsOnRoutine, getRoutine, routineState } from './routines';
import { choiceLabel } from '/imports/common/lib/todoValues';
import { lookupFor, routinesOf, logView, tasksOfRoutine, workshopOf, taskChoicesOf } from './views';
import { todoImageUrl } from './images';

/** The names of a task's choices (resolved), in Swedish as admin is. */
const choiceNamesOf = (item, lookup) => taskChoicesOf(item, lookup).map((c) => choiceLabel(c.label, 'sv'));

/**
 * Att göra in the admin app, for board and admin (plan/todo.md): every
 * routine or task, drafts too, and one with what may be done with it, its
 * log and, for a routine, its tasks. `actor` is from actorFor with `full`.
 */

// The tasks of a routine its admin page lists at first.
export const ADMIN_ROUTINE_TASKS = 50;

/** Every routine (`kind` 'routine') or task, as rows of admin's list, the last changed first. */
export const adminList = async (kind) => {
  let items;
  let routines = new Map();
  if (kind === 'routine') {
    items = await Routines.find({}, { sort: { updatedAt: -1 } }).fetchAsync();
  } else {
    const tasks = await Tasks.find({}, { sort: { updatedAt: -1 } }).fetchAsync();
    routines = await routinesOf(tasks);
    items = tasks.map((t) => resolveTask(t, routines.get(t.routineId)));
  }
  const lookup = await lookupFor(items);
  return items.map((item) => ({
    _id: item._id,
    status: item.status,
    name: item.name || '',
    level: item.level || null,
    estimate: item.estimate || null,
    groupId: item.groupId || null,
    groupName: lookup.groups.get(item.groupId)?.sv || null,
    // The area its group belongs to.
    workshopName: lookup.workshops.get(workshopOf(item, lookup))?.sv || null,
    routineId: item.routineId || null,
    routineName: routines.get(item.routineId)?.name || null,
    // A task: the choices of its routine it is for; a routine: those it offers.
    choiceNames: choiceNamesOf(kind === 'routine' ? { choices: activeChoices(item) } : item, lookup).join(', ') || null,
    createdByName: lookup.members.get(item.createdByMemberId) || null,
    takenByName: lookup.members.get(item.takenByMemberId) || null,
    doneByName: lookup.members.get(item.doneByMemberId) || null,
    doneAt: item.doneAt || null,
    createdAt: item.createdAt || null,
    updatedAt: item.updatedAt || null,
    statusChangedAt: item.statusChangedAt || null,
  }));
};

/**
 * What admin's page of one routine or task shows besides its fields: what
 * the actor may do with it, the people it names, its log, and a routine's
 * tasks or a task's routine (whose fields an empty field of the task is).
 */
export const adminDetail = async (kind, id, actor) => {
  if (kind === 'routine') {
    const routine = await getRoutine(id);
    const state = await routineState(routine);
    const lookup = await lookupFor([routine]);
    return {
      actions: await actionsOnRoutine(routine, actor, state),
      underway: state.underway,
      choices: state.choices,
      createdByName: lookup.members.get(routine.createdByMemberId) || null,
      contactName: lookup.members.get(routine.contactMemberId) || null,
      imageUrl: todoImageUrl('routine', routine),
      tasks: await tasksOfRoutine(routine, 0, ADMIN_ROUTINE_TASKS),
      taskCount: await Tasks.countDocuments({ routineId: id }),
      log: await logView({ routineId: id }),
    };
  }
  const task = await getTask(id);
  const { task: resolved, routine } = await resolvedTask(task);
  const lookup = await lookupFor([resolved]);
  return {
    actions: await actionsOnTask(resolved, actor),
    createdByName: lookup.members.get(task.createdByMemberId) || null,
    takenByName: lookup.members.get(task.takenByMemberId) || null,
    doneByName: lookup.members.get(task.doneByMemberId) || null,
    helperNames: (task.helperMemberIds || []).map((m) => lookup.members.get(m)).filter(Boolean),
    choiceNames: choiceNamesOf(resolved, lookup),
    contactName: lookup.members.get(resolved.contactMemberId) || null,
    imageUrl: task.imageFileId ? todoImageUrl('task', task) : todoImageUrl('routine', routine),
    ownImage: !!task.imageFileId,
    routine: routine || null,
    log: await logView({ taskId: id }, routine),
  };
};

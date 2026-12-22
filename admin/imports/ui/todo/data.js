import { Meteor } from 'meteor/meteor';
import { useTracker } from 'meteor/react-meteor-data';
import { Routines } from '/imports/common/collections/routines';
import { Tasks } from '/imports/common/collections/tasks';
import { todoFields } from '/imports/common/lib/todoValues';

/**
 * Data for the pages of Att göra: one routine or task, whole, from a narrow
 * publication; the lists, the rest of a page and every write through the
 * methods in server/methods/todo.js. Only the containers use this.
 */

export const todoList = (kind) => Meteor.callAsync('todo.list', kind);
export const todoDetail = (kind, docId) => Meteor.callAsync('todo.detail', kind, docId);

/** One routine or task, whole, and a task's routine; none when there is no id (a new one). */
export const useTodoDoc = (kind, docId) => useTracker(() => {
  if (!docId) return { loading: false, doc: null, routine: null };
  const handle = Meteor.subscribe(kind === 'routine' ? 'admin.todo.routine' : 'admin.todo.task', docId);
  const doc = (kind === 'routine' ? Routines : Tasks).findOne(docId) || null;
  const routine = kind === 'task' && doc?.routineId ? Routines.findOne(doc.routineId) || null : null;
  return { loading: !handle.ready(), doc, routine };
}, [kind, docId]);

/** Create (resolves to its id, `mode` draft or publish/post), or update if a doc is given. */
export const saveTodo = (kind, values, doc, mode) => (doc
  ? Meteor.callAsync('todo.update', kind, doc._id, todoFields(values, { inherit: !!doc.routineId }), doc.updatedAt ?? null)
  : Meteor.callAsync('todo.create', kind, todoFields(values), mode));

export const actOnTodo = (kind, docId, action, payload) => Meteor.callAsync('todo.act', kind, docId, action, payload || {});
export const removeTodo = (kind, docId) => Meteor.callAsync('todo.remove', kind, docId);
export const uploadTodoImage = (kind, docId, file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(Meteor.callAsync('todo.uploadImage', kind, docId, String(reader.result).split(',')[1] || '', file.type));
  reader.onerror = () => reject(new Error('Could not read the file'));
  reader.readAsDataURL(file);
});
export const removeTodoImage = (kind, docId) => Meteor.callAsync('todo.removeImage', kind, docId);

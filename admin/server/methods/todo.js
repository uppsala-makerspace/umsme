import { Meteor } from 'meteor/meteor';
import { check, Match } from 'meteor/check';
import { requireRole, DOMAIN_ROLES } from '/imports/common/server/authz';
import { memberForUser } from '/imports/common/server/memberForUser';
import {
  actorFor, adminList, adminDetail,
  createRoutine, updateRoutine, setRoutineImage, actOnRoutine, removeRoutine,
  createTask, updateTask, setTaskImage, actOnTask, removeTask,
} from '/imports/common/server/todo';

/**
 * Att göra in admin (plan/todo.md): board and admin see every routine and
 * task, drafts too, and change any of them whatever its step
 * (withFullAccess in common/lib/todoRules.js). What one does for oneself,
 * taking and doing, is the app's; here are the group's handlings.
 */

const roles = DOMAIN_ROLES.todo;
const Kind = Match.OneOf('routine', 'task');

// The handlings admin offers: the group's, not taking or doing.
const ADMIN_ACTIONS = ['publish', 'approve', 'reject', 'assign', 'confirm', 'return', 'close', 'archive', 'restore', 'comment'];

const Text = Match.Maybe(String);
const TodoFields = {
  name: Text,
  instruction: Text,
  checklist: Match.Maybe([String]),
  groupId: Text,
  spaceId: Text,
  estimate: Text,
  level: Text,
  doneMeans: Text,
  contactMemberId: Text,
  requiredCertificateId: Text,
  requiredGroupId: Text,
  confirmation: Text,
  resultPhoto: Text,
  selfAssign: Match.Maybe(Boolean),
};

const Payload = Match.Maybe({ comment: Text, groupId: Text });

/** Who acts: the account's member (none for the bare admin login), with full access. */
const actorOf = async (userId) => {
  await requireRole(userId, roles);
  const user = await Meteor.users.findOneAsync(userId);
  return actorFor({ member: await memberForUser(user), userId, isAdminish: true, active: true, full: true });
};

Meteor.methods({
  /** Every routine or task, as rows of the list. */
  async 'todo.list'(kind) {
    check(kind, Kind);
    await requireRole(this.userId, roles);
    return adminList(kind);
  },

  /** What a routine's or a task's page shows besides its fields. */
  async 'todo.detail'(kind, docId) {
    check(kind, Kind);
    check(docId, String);
    return adminDetail(kind, docId, await actorOf(this.userId));
  },

  /** A new routine (mode draft or publish) or task (draft or post); resolves to its id. */
  async 'todo.create'(kind, fields, mode) {
    check(kind, Kind);
    check(fields, TodoFields);
    check(mode, String);
    const actor = await actorOf(this.userId);
    if (kind === 'routine') {
      if (!['draft', 'publish'].includes(mode)) throw new Meteor.Error('bad-value', `Unknown mode "${mode}"`);
      return createRoutine(fields, { mode }, actor);
    }
    if (!['draft', 'post'].includes(mode)) throw new Meteor.Error('bad-value', `Unknown mode "${mode}"`);
    return createTask(fields, { mode }, actor);
  },

  async 'todo.update'(kind, docId, fields, expectedUpdatedAt) {
    check(kind, Kind);
    check(docId, String);
    check(fields, TodoFields);
    check(expectedUpdatedAt, Match.Maybe(Date));
    const actor = await actorOf(this.userId);
    const update = kind === 'routine' ? updateRoutine : updateTask;
    await update(docId, fields, actor, expectedUpdatedAt ?? null);
  },

  /** One of the group's handlings (ADMIN_ACTIONS), with a comment or a group. */
  async 'todo.act'(kind, docId, action, payload) {
    check(kind, Kind);
    check(docId, String);
    check(action, String);
    check(payload, Payload);
    if (!ADMIN_ACTIONS.includes(action)) throw new Meteor.Error('bad-value', `Not done in admin: "${action}"`);
    const actor = await actorOf(this.userId);
    const act = kind === 'routine' ? actOnRoutine : actOnTask;
    await act(docId, action, payload || {}, actor);
  },

  async 'todo.remove'(kind, docId) {
    check(kind, Kind);
    check(docId, String);
    const actor = await actorOf(this.userId);
    await (kind === 'routine' ? removeRoutine : removeTask)(docId, actor);
  },

  async 'todo.uploadImage'(kind, docId, imageBase64, mimeType) {
    check(kind, Kind);
    check(docId, String);
    check(imageBase64, String);
    check(mimeType, String);
    const actor = await actorOf(this.userId);
    await (kind === 'routine' ? setRoutineImage : setTaskImage)(docId, { imageBase64, mimeType }, actor);
  },

  async 'todo.removeImage'(kind, docId) {
    check(kind, Kind);
    check(docId, String);
    const actor = await actorOf(this.userId);
    await (kind === 'routine' ? setRoutineImage : setTaskImage)(docId, null, actor);
  },
});

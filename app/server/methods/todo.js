import { Meteor } from "meteor/meteor";
import { check, Match } from "meteor/check";
import { Groups } from "/imports/common/collections/groups";
import { GroupMemberships } from "/imports/common/collections/groupMemberships";
import { Workshops } from "/imports/common/collections/workshops";
import { Spaces } from "/imports/common/collections/spaces";
import { Members } from "/imports/common/collections/members";
import { Certificates } from "/imports/common/collections/certificates";
import {
  manages, managedGroupIds,
  createRoutine, updateRoutine, setRoutineImage, actOnRoutine, removeRoutine,
  createTask, taskFromRoutine, updateTask, setTaskImage, actOnTask, removeTask,
  listView, overview, taskView, routineView, routineTasks, sectionView,
} from "/imports/common/server/todo";
import { findMemberForUser, todoActorFor } from "./utils";

/**
 * Att göra for members (plan/todo.md). Everyone sees what is published and
 * proposed; active members take, do and propose; those who manage a group
 * publish, approve, confirm and close its routines and tasks. What each may
 * do is decided in common/server/todo/ (taskActions and routineActions in
 * common/lib/todoRules.js); these methods only say who asks.
 */

const caller = async () => {
  const member = await findMemberForUser();
  if (!member) throw new Meteor.Error("not-found", "Member not found");
  return todoActorFor(member);
};

const Image = { imageBase64: String, mimeType: String };

const TodoFields = Match.ObjectIncluding({
  name: Match.Maybe(String),
  instruction: Match.Maybe(String),
  checklist: Match.Maybe([String]),
  groupId: Match.Maybe(String),
  workshopId: Match.Maybe(String),
  spaceId: Match.Maybe(String),
  estimate: Match.Maybe(String),
  level: Match.Maybe(String),
  doneMeans: Match.Maybe(String),
  contactMemberId: Match.Maybe(String),
  requiredCertificateId: Match.Maybe(String),
  requiredGroupId: Match.Maybe(String),
  confirmation: Match.Maybe(String),
  resultPhoto: Match.Maybe(String),
  selfAssign: Match.Maybe(Boolean),
  image: Match.Maybe(Image),
});

const Payload = Match.Maybe({
  comment: Match.Maybe(String),
  groupId: Match.Maybe(String),
  at: Match.Maybe(Date),
  image: Match.Maybe(Image),
});

const Filters = Match.Maybe({
  search: Match.Maybe(String),
  workshopId: Match.Maybe(String),
  level: Match.Maybe(String),
  status: Match.Maybe(String),
  kind: Match.Maybe(String),
  skip: Match.Maybe(Match.Integer),
});

Meteor.methods({
  // --- Reading ---------------------------------------------------------------

  "todo.overview": async () => overview(await caller()),

  "todo.list": async (view, filters) => {
    check(view, String);
    check(filters, Filters);
    return listView(view, await caller(), filters || {});
  },

  "todo.task": async (taskId) => {
    check(taskId, String);
    return taskView(taskId, await caller());
  },

  "todo.routine": async (routineId) => {
    check(routineId, String);
    return routineView(routineId, await caller());
  },

  /** More of the tasks made from a routine, for its page (Visa äldre): ten at a time from `skip`. */
  "todo.routineTasks": async (routineId, skip) => {
    check(routineId, String);
    check(skip, Match.Integer);
    return routineTasks(routineId, await caller(), Math.max(0, skip));
  },

  /** The open tasks and routines on a workshop's, area of interest's or group's page. */
  "todo.section": async (where) => {
    check(where, Match.OneOf({ workshopId: String }, { groupId: String }));
    return sectionView(where, await caller());
  },

  /**
   * What the forms choose among: every group (whether one manages it, and
   * whether as its member),
   * workshops and areas of interest with their steering group, spaces and
   * certificates.
   */
  "todo.choices": async () => {
    const actor = await caller();
    const managed = await managedGroupIds(actor);
    const groups = await Groups.find({}, { fields: { name: 1, type: 1, parentGroupId: 1 }, sort: { "name.sv": 1 } }).fetchAsync();
    const workshops = await Workshops.find({ status: { $ne: "decommissioned" } }, { fields: { name: 1, kind: 1, groupId: 1 }, sort: { "name.sv": 1 } }).fetchAsync();
    const spaces = await Spaces.find({}, { fields: { name: 1 }, sort: { "name.sv": 1 } }).fetchAsync();
    const certificates = await Certificates.find({}, { fields: { name: 1 }, sort: { "name.sv": 1 } }).fetchAsync();
    return {
      // `member`: an active member or the responsible of the group itself,
      // the others one manages being those one governs (from the steering
      // group above, or as board and admin).
      groups: groups.map((g) => ({
        ...g,
        manages: managed === null || managed.includes(g._id),
        member: actor.groupIds.has(g._id) || actor.responsibleOf.has(g._id),
      })),
      workshops,
      spaces,
      certificates,
      isAdminish: actor.isAdminish,
      active: actor.active,
    };
  },

  /**
   * Whom one may name as whom to ask for a group: its active members and
   * those of the steering group above it, shown only to those who manage the
   * group (who else may not see its members, nor name one). Board and admin
   * may name anyone, and search for them by name.
   */
  "todo.contactChoices": async (groupId, search) => {
    check(groupId, Match.Maybe(String));
    check(search, Match.Maybe(String));
    const actor = await caller();
    if (actor.isAdminish && search?.trim()) {
      const re = new RegExp(search.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      return Members.find({ name: re }, { fields: { name: 1 }, sort: { name: 1 }, limit: 20 }).fetchAsync();
    }
    if (!groupId || !actor.active || !(await manages(actor, groupId))) return [];
    const group = await Groups.findOneAsync(groupId, { fields: { parentGroupId: 1, type: 1 } });
    const groupIds = [groupId, ...(group?.type === "responsibility" && group.parentGroupId ? [group.parentGroupId] : [])];
    const memberIds = (await GroupMemberships.find({ groupId: { $in: groupIds }, state: "active" }, { fields: { memberId: 1 } }).fetchAsync())
      .map((m) => m.memberId);
    return Members.find({ _id: { $in: memberIds } }, { fields: { name: 1 }, sort: { name: 1 } }).fetchAsync();
  },

  // --- Tasks -----------------------------------------------------------------

  "todo.createTask": async (fields, mode) => {
    check(fields, TodoFields);
    check(mode, String);
    return createTask(fields, { mode }, await caller());
  },

  "todo.updateTask": async (taskId, fields, expectedUpdatedAt) => {
    check(taskId, String);
    check(fields, TodoFields);
    check(expectedUpdatedAt, Match.Maybe(Date));
    await updateTask(taskId, fields, await caller(), expectedUpdatedAt ?? undefined);
  },

  "todo.setTaskImage": async (taskId, image) => {
    check(taskId, String);
    check(image, Match.Maybe(Image));
    await setTaskImage(taskId, image || null, await caller());
  },

  "todo.actOnTask": async (taskId, action, payload) => {
    check(taskId, String);
    check(action, String);
    check(payload, Payload);
    await actOnTask(taskId, action, payload || {}, await caller());
  },

  "todo.removeTask": async (taskId) => {
    check(taskId, String);
    await removeTask(taskId, await caller());
  },

  /** Take a routine (Ta), report it done (Gjort), or post a task of it for anyone. */
  "todo.fromRoutine": async (routineId, mode, payload, fields) => {
    check(routineId, String);
    check(mode, String);
    check(payload, Payload);
    check(fields, Match.Maybe(TodoFields));
    return taskFromRoutine(routineId, { mode, fields: fields || {}, ...(payload || {}) }, await caller());
  },

  // --- Routines --------------------------------------------------------------

  "todo.createRoutine": async (fields, mode) => {
    check(fields, TodoFields);
    check(mode, String);
    return createRoutine(fields, { mode }, await caller());
  },

  "todo.updateRoutine": async (routineId, fields, expectedUpdatedAt) => {
    check(routineId, String);
    check(fields, TodoFields);
    check(expectedUpdatedAt, Match.Maybe(Date));
    await updateRoutine(routineId, fields, await caller(), expectedUpdatedAt ?? undefined);
  },

  "todo.setRoutineImage": async (routineId, image) => {
    check(routineId, String);
    check(image, Match.Maybe(Image));
    await setRoutineImage(routineId, image || null, await caller());
  },

  "todo.actOnRoutine": async (routineId, action, payload) => {
    check(routineId, String);
    check(action, String);
    check(payload, Payload);
    await actOnRoutine(routineId, action, payload || {}, await caller());
  },

  "todo.removeRoutine": async (routineId) => {
    check(routineId, String);
    await removeRoutine(routineId, await caller());
  },
});

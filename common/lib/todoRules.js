/**
 * Pure (client + server safe) rules for Att göra: routines and tasks, per
 * plan/todo.md. A routine is something that needs doing again and again; a
 * task is one time it is done, of a routine or on its own. A task of a routine
 * inherits the routine's fields and may override them, as an event does its
 * activity's (activityRules.js).
 *
 * Who may do what builds on the groups: those who manage a group's tasks are
 * its active members, for an activity group (a responsibility group) also the
 * active members of the steering group above it, and board and admin. Taking
 * and doing is for every active member of the association who holds what the
 * task requires.
 */

// How long a task is expected to take, in fixed steps.
export const ESTIMATES = ["5m", "15m", "30m", "1h", "2h", "halfDay", "day", "days"];

// How much one must decide oneself: follow the checklist, use one's own
// judgement, or work out the solution. Guidance, never a bar.
export const LEVELS = ["anyone", "experienced", "own"];

// Whether done is done, or confirmed afterwards by the group.
export const CONFIRMATIONS = ["none", "after"];

// Whether a photo of the result is asked for when it is done.
export const RESULT_PHOTOS = ["none", "optional", "required"];

// Whether others may help the one who took it: one at a time, or shared.
export const SHARINGS = ["single", "shared"];

/** Whether a task (resolved) lets others help the one who took it. */
export const isShared = (task) => task?.sharing === "shared";

/** Those working on a task: the one who took it and those who help. */
export const workersOf = (task) =>
  [task?.takenByMemberId, ...(task?.helperMemberIds || [])].filter(Boolean);

/** Those who did a task: the one who said it was done and those who helped. */
export const doersOf = (task) =>
  [task?.doneByMemberId, ...(task?.helperMemberIds || [])].filter(Boolean);

// The views of the one list, each a card of the overview (common/server/todo/views.js),
// in the overview's order, which the list's switcher follows.
export const VIEWS = ["all", "open", "routines", "mine", "inProgress", "proposed", "toConfirm", "done"];

export const ROUTINE_STATUSES = ["draft", "proposed", "published", "archived"];
export const TASK_STATUSES = ["draft", "proposed", "open", "inProgress", "toConfirm", "done", "closed"];

// The steps a task is still being worked in: a routine with one of its tasks
// in them can not be taken again until it is done or released.
export const ACTIVE_TASK_STATUSES = ["inProgress", "toConfirm"];

/**
 * A routine's choices offered now: those removed stay on it (`removed`), for
 * the tasks done of them to keep their names, but are offered no more.
 */
export const activeChoices = (routine) => (routine?.choices || []).filter((c) => !c.removed);

/** Whether a routine has choices (rooms or free ones), one of which a task of it is for. */
export const hasChoices = (routine) => activeChoices(routine).length > 0;

/**
 * The keys of the choices of its routine a task is for: its own
 * (`choiceKeys`), or without them every choice the routine offers, as a task
 * for none of them holds them all.
 */
export const keysOfTask = (task, routine) => (task?.choiceKeys?.length ? task.choiceKeys : activeChoices(routine).map((c) => c.key));

/**
 * The choices of its routine a task is for (keysOfTask), in the routine's
 * order, removed ones too: {key, spaceId?, label?}. A task keeps only the keys.
 */
export const choicesOfTask = (task, routine) => {
  const keys = keysOfTask(task, routine);
  return (routine?.choices || []).filter((c) => keys.includes(c.key));
};

// A routine's task under way: posted for anyone, or worked on (ACTIVE_TASK_STATUSES).
export const UNDERWAY_TASK_STATUSES = ["open", ...ACTIVE_TASK_STATUSES];

// The handlings that must say why: what is missing, or why not.
export const COMMENT_REQUIRED = ["return", "reject"];

// The entries of a task's or routine's log: one for every transition, an
// edit of its fields, or a comment on its own.
export const LOG_TYPES = [
  "created", "proposed", "assigned", "approved", "rejected", "published",
  "took", "helped", "left", "done", "completed", "released", "confirmed", "returned", "closed", "withdrawn",
  "archived", "restored", "edited", "comment",
];

// The fields a routine and a task share: on a task of a routine they
// override the routine's, on a task of its own they are its own. groupId is
// not among them: a task of a routine is always the routine's group's.
export const SHARED_FIELDS = [
  "name",
  "instruction",
  "imageFileId",
  "imageMimeType",
  "checklist",
  "spaceId",
  "estimate",
  "level",
  "doneMeans",
  "contactMemberId",
  "requiredCertificateId",
  "requiredGroupId",
  "confirmation",
  "resultPhoto",
  "sharing",
];

// Whether a task has a value of its own for a field. An empty text or list
// is no value.
const isSet = (value) => {
  if (value === undefined || value === null || value === "") return false;
  if (Array.isArray(value)) return value.length > 0;
  return true;
};

/** The fields of a task that it takes from its routine, having none of its own. */
export const inheritedFields = (task, routine) =>
  routine ? SHARED_FIELDS.filter((f) => !isSet(task?.[f]) && isSet(routine[f])) : [];

// How far ahead (a phone's clock a little fast) and back a reported time of
// Gjort or Klar may be.
export const DONE_TIME_AHEAD_MS = 5 * 60000;
export const DONE_TIME_BACK_DAYS = 366;

/**
 * Why a reported time of Gjort or Klar is refused, as the error code the app
 * translates: 'time-invalid', 'time-future' or 'time-too-old'; null when it
 * will do.
 */
export const doneTimeError = (at, now = new Date()) => {
  if (!(at instanceof Date) || Number.isNaN(at.getTime())) return "time-invalid";
  if (at.getTime() > now.getTime() + DONE_TIME_AHEAD_MS) return "time-future";
  if (at.getTime() < now.getTime() - DONE_TIME_BACK_DAYS * 86400000) return "time-too-old";
  return null;
};

/**
 * A task as it is shown: its own values, and the routine's where it has none.
 * The image goes with its type, so both come from the same place.
 */
export const resolveTask = (task, routine) => {
  if (!routine) return { ...task };
  const resolved = { ...task, groupId: routine.groupId };
  for (const field of inheritedFields(task, routine)) {
    if (field === "imageMimeType") continue;
    resolved[field] = routine[field];
    if (field === "imageFileId") resolved.imageMimeType = routine.imageMimeType;
  }
  if (!resolved.groupId) delete resolved.groupId;
  // The choices it is for, as the routine names them.
  const choices = choicesOfTask(task, routine);
  if (choices.length) resolved.choices = choices;
  return resolved;
};

/** What a routine or a task (resolved) lacks to be saved at all, even as a draft. */
export const saveMissing = (item) => {
  const missing = [];
  if (!item?.name?.trim?.()) missing.push("name");
  if (!item?.instruction?.trim?.()) missing.push("instruction");
  if (!ESTIMATES.includes(item?.estimate)) missing.push("estimate");
  if (!LEVELS.includes(item?.level)) missing.push("level");
  return missing;
};

/**
 * What a routine or a task (resolved) lacks to be published, by its level:
 * the more one must decide oneself, the more the result and whom to ask must
 * be described; steps are welcome, never required. And a group, which
 * answers for it.
 */
export const publishMissing = (item) => {
  const missing = saveMissing(item);
  if (!item?.groupId) missing.push("groupId");
  if (["experienced", "own"].includes(item?.level) && !item.doneMeans?.trim()) missing.push("doneMeans");
  if (item?.level === "own" && !item.contactMemberId) missing.push("contactMemberId");
  return missing;
};

/**
 * Whether someone manages the routines and tasks of a group: publishes,
 * approves, edits, confirms, closes and archives them. Its active members, its
 * responsible, for an activity group also the active members of the steering
 * group above it, and board and admin. Those of no group (an unspecified
 * proposal) only board and admin.
 *
 * @param {{isAdminish: boolean, group: object|null, isResponsible?: boolean,
 *          membershipState?: string|null, parentMembershipState?: string|null}} args
 */
export const managesGroup = ({ isAdminish, group, isResponsible = false, membershipState = null, parentMembershipState = null }) =>
  !!isAdminish ||
  (!!group && (
    !!isResponsible
    || membershipState === "active"
    || (group.type === "responsibility" && !!group.parentGroupId && parentMembershipState === "active")
  ));

/**
 * Whether someone holds what a routine or task (resolved) asks of those who
 * take it: its certificate and its group.
 *
 * @param {object} item
 * @param {{certificateIds: Set<string>, groupIds: Set<string>}} holds
 *   the certificates one holds now and the groups one is an active member of.
 */
export const meetsRequirements = (item, { certificateIds, groupIds }) =>
  (!item?.requiredCertificateId || certificateIds.has(item.requiredCertificateId))
  && (!item?.requiredGroupId || groupIds.has(item.requiredGroupId));

/** Whether done with Gjort is enough: no confirmation is asked for. */
export const doneAtOnce = (item) => (item?.confirmation || "none") === "none";

/** Whether a photo of the result must come with Gjort and Klar. */
export const photoRequired = (item) => item?.resultPhoto === "required";

/** Where a task goes when the one who took it says it is done (Klar). */
export const completedStatus = (task) => (doneAtOnce(task) ? "done" : "toConfirm");

/** Where an approved proposal goes: to its proposer, if they wanted to do it, or open. */
export const approvedStatus = (task, proposerMeets = true) => (task?.selfAssign && proposerMeets ? "inProgress" : "open");

/**
 * Board and admin in the admin app, where they look after Att göra as a
 * whole: they may also change a routine or task whatever its step (to put a
 * mistake right in one that is done or archived), and publish a draft someone
 * else wrote, once it is complete. Removing is decided by removeTask and
 * removeRoutine.
 */
const withFullAccess = (item, actions) => {
  const out = [...actions];
  if (!out.includes("edit")) out.push("edit");
  if (item?.status === "draft" && !out.includes("publish") && !publishMissing(item).length) out.push("publish");
  return out;
};

/**
 * The actions someone may take on a task (resolved) now.
 *
 * @param {object} task
 * @param {{memberId: string, isAdminish: boolean, active: boolean, manages: boolean, meets: boolean, full?: boolean}} who
 *   `manages` from managesGroup for the task's group, `meets` from meetsRequirements,
 *   `full` for board and admin in the admin app (withFullAccess).
 * @returns {string[]}
 */
export const taskActions = (task, { memberId, isAdminish, active, manages, meets, full = false }) => {
  const actions = [];
  const isCreator = !!memberId && task?.createdByMemberId === memberId;
  const isTaker = !!memberId && task?.takenByMemberId === memberId;
  const isHelper = !!memberId && (task?.helperMemberIds || []).includes(memberId);
  const isDoer = !!memberId && task?.doneByMemberId === memberId;
  const canDo = (active || isAdminish) && meets;
  switch (task?.status) {
    case "draft":
      if (isCreator) {
        actions.push("edit", "remove");
        if (active || isAdminish) actions.push("propose");
        // Gör själv takes it at once, so asks what Ta does.
        if (manages && !publishMissing(task).length) actions.push("publish", ...(canDo ? ["doSelf"] : []));
      }
      break;
    case "proposed":
      if (manages) actions.push("edit", "reject");
      if (manages && task.groupId) actions.push("approve");
      if (isAdminish && !task.groupId) actions.push("assign");
      // The proposer takes it back as a draft, to change it and propose again,
      // which only an active member may.
      if (isCreator && (active || isAdminish)) actions.push("withdraw");
      break;
    case "open":
      if (canDo) actions.push("take");
      if (canDo && doneAtOnce(task)) actions.push("done");
      if (manages) actions.push("edit", "close");
      break;
    case "inProgress":
      // Any of those working on it says it is done, for them all.
      if (isTaker) actions.push("complete", "release");
      if (isHelper) actions.push("complete", "leave");
      if (isShared(task) && canDo && !isTaker && !isHelper) actions.push("help");
      if (manages) actions.push("edit", "close");
      break;
    case "toConfirm":
      if (manages) actions.push("confirm", "return");
      break;
    default:
      break;
  }
  if (task?.status !== "draft" && (manages || isCreator || isTaker || isHelper || isDoer)) actions.push("comment");
  return full ? withFullAccess(task, actions) : actions;
};

/**
 * The actions someone may take on a routine now.
 *
 * @param {object} routine
 * @param {{memberId: string, isAdminish: boolean, active: boolean, manages: boolean, meets: boolean,
 *          blocked: boolean, full?: boolean}} who
 *   `blocked` when nothing of it is left to take: every choice of it (or the
 *   routine as a whole) held by a task under way (UNDERWAY_TASK_STATUSES).
 *   One then acts on those tasks, not on the routine.
 * @returns {string[]}
 */
export const routineActions = (routine, { memberId, isAdminish, active, manages, meets, blocked, full = false }) => {
  const actions = [];
  const isCreator = !!memberId && routine?.createdByMemberId === memberId;
  const canDo = (active || isAdminish) && meets;
  switch (routine?.status) {
    case "draft":
      if (isCreator) {
        actions.push("edit", "remove");
        if (active || isAdminish) actions.push("propose");
        if (manages && !publishMissing(routine).length) actions.push("publish");
      }
      break;
    case "proposed":
      if (manages) actions.push("edit", "reject");
      if (manages && routine.groupId) actions.push("approve");
      if (isAdminish && !routine.groupId) actions.push("assign");
      if (isCreator && (active || isAdminish)) actions.push("withdraw");
      break;
    case "published":
      // While a task of it is under way (posted, taken or waiting to be
      // confirmed) that task is what one takes or does, not the routine.
      if (!blocked) {
        if (canDo) actions.push("take");
        if (canDo && doneAtOnce(routine)) actions.push("done");
        // Any active member may see that it is needed and post it, open for
        // anyone, without doing it.
        if (active || isAdminish) actions.push("post");
      }
      if (manages) actions.push("edit", "archive");
      break;
    case "archived":
      if (manages) actions.push("restore");
      break;
    default:
      break;
  }
  if (routine?.status !== "draft" && (manages || isCreator)) actions.push("comment");
  return full ? withFullAccess(routine, actions) : actions;
};

const UNDER_THE_GROUP = ["proposed", "open", "inProgress", "published"];

/**
 * Why someone can not do what they may look for on a routine or task (resolved)
 * now, for those it concerns: Ändra for one who wrote or took it or manages
 * some group; Ta and Gjort for one it is open to. Nothing once it is done or
 * waits to be confirmed: there is nothing left to do, as its step says. Each a code the app
 * says in words (todoWhy_<code>): what one can do instead where there is
 * something.
 *
 * @param {object} item
 * @param {"task"|"routine"} kind
 * @param {{memberId: string, isAdminish: boolean, active: boolean, manages: boolean, meets: boolean,
 *          managesAny: boolean, blocked?: boolean}} who
 * @param {string[]} actions  what they may do (taskActions, routineActions)
 * @returns {string[]}
 */
export const whyNot = (item, kind, who, actions) => {
  const reasons = [];
  const status = item?.status;
  const isCreator = !!who.memberId && item?.createdByMemberId === who.memberId;
  const involved = isCreator || (!!who.memberId && [...workersOf(item), item?.doneByMemberId].includes(who.memberId));
  if (!actions.includes("edit") && UNDER_THE_GROUP.includes(status)) {
    // Withdrawing it is for one who may propose it again.
    if (status === "proposed" && isCreator && actions.includes("withdraw")) reasons.push("editProposed");
    else if (involved) reasons.push("editGroupHas");
    else if (who.managesAny) reasons.push("editOtherGroup");
  }
  // A routine with a task under way says where that task is instead.
  const takeable = (kind === "task" && status === "open") || (kind === "routine" && status === "published" && !who.blocked);
  if (takeable && !actions.includes("take")) {
    if (!who.active && !who.isAdminish) reasons.push("takeNotActive");
    else if (!who.meets) reasons.push("takeRequirements");
  }
  // One in progress that others may help with, as Ta for an open one.
  const helpable = kind === "task" && status === "inProgress" && isShared(item)
    && !workersOf(item).includes(who.memberId);
  if (helpable && !actions.includes("help")) {
    if (!who.active && !who.isAdminish) reasons.push("helpNotActive");
    else if (!who.meets) reasons.push("helpRequirements");
  }
  if (takeable && actions.includes("take") && !actions.includes("done") && !doneAtOnce(item)) reasons.push("doneConfirmedAfter");
  return reasons;
};

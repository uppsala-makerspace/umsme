import { resolveTask, saveMissing, publishMissing } from "./todoRules";

/**
 * The form's values of a routine or a task, and the fields sent from them.
 * Every value is a string (a list of strings for the steps), '' when not set:
 * on a task of a routine '' is the routine's value.
 */
export const TEXTS = [
  "name", "instruction", "doneMeans", "groupId", "spaceId", "estimate", "level",
  "contactMemberId", "requiredCertificateId", "requiredGroupId", "confirmation", "resultPhoto", "sharing",
];

/** The values of `doc` (its own, not resolved), or of a new one with `defaults`. */
export const todoValues = (doc, defaults = {}) => {
  const source = { ...defaults, ...(doc || {}) };
  const values = Object.fromEntries(TEXTS.map((f) => [f, source[f] || ""]));
  values.checklist = source.checklist?.length ? [...source.checklist] : [""];
  values.selfAssign = !!source.selfAssign;
  if (!doc) {
    values.confirmation = values.confirmation || "none";
    values.resultPhoto = values.resultPhoto || "none";
    values.sharing = values.sharing || "single";
  }
  return values;
};

/** The fields to send: texts trimmed, the steps without empty ones. */
export const todoFields = (values, { inherit = false } = {}) => {
  const fields = Object.fromEntries(TEXTS.map((f) => [f, (values[f] || "").trim()]));
  fields.checklist = values.checklist.map((s) => s.trim()).filter(Boolean);
  fields.selfAssign = !!values.selfAssign;
  // A task of a routine is always the routine's group's.
  if (inherit) delete fields.groupId;
  return fields;
};

/**
 * What is missing, as the server will say: to save at all, and to publish.
 * On a task of a routine an empty field is the routine's (`routineFields`,
 * with its group).
 */
export const todoMissing = (values, routineFields = null) => {
  const own = todoFields(values, { inherit: !!routineFields });
  const resolved = routineFields ? resolveTask(own, routineFields) : own;
  return { save: saveMissing(resolved), publish: publishMissing(resolved) };
};

import { resolveTask, saveMissing, publishMissing, activeChoices } from "./todoRules";
import { localized } from "./groupRules";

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
  // A routine's choices: a space or a free text each, '' for the other, and
  // which it is (`type`), so that one emptied stays what it was.
  // Those removed are not in the form; the server keeps them.
  values.choices = activeChoices(source)
    .map((c) => ({ key: c.key || "", spaceId: c.spaceId || "", label: c.label || "", type: c.spaceId ? "space" : "text" }));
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
  fields.choices = (values.choices || [])
    .map((c) => ({ key: c.key || "", spaceId: c.spaceId || "", label: (c.label || "").trim() }))
    .filter((c) => c.spaceId || c.label);
  // A task of a routine is always the routine's group's, and its choices the routine's.
  if (inherit) {
    delete fields.groupId;
    delete fields.choices;
  }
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

/**
 * A routine's choices in its form: each a room (`spaceId`) or a free text,
 * all of one kind. A new one, still empty, says which by `type`.
 */
export const choiceType = (choice) => choice.type || (choice.spaceId ? "space" : "text");

/** The kind of a routine's choices, "space" or "text", as the first is; null while there are none. */
export const choicesKind = (choices) => (choices.length ? choiceType(choices[0]) : null);

/** Whether choices mix rooms and free texts, which a routine may not. */
export const mixedChoices = (choices) => choices.some((c) => c.spaceId) && choices.some((c) => !c.spaceId);

/** A new, empty choice of a kind, for the form. */
export const newChoice = (type) => ({ key: "", spaceId: "", label: "", type });

/** A list with item `i` moved `by` places (-1 up, 1 down). */
export const moveItem = (list, i, by) => {
  const next = [...list];
  [next[i], next[i + by]] = [next[i + by], next[i]];
  return next;
};

/** A choice's name: a free one's text, a space's name ({sv, en}) in the language. */
export const choiceLabel = (label, lang) => (typeof label === "string" ? label : localized(label, lang)) || "";

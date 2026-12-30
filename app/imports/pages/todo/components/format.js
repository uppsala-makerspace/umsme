import { localized } from "/imports/common/lib/groupRules";
import { choiceLabel } from "/imports/common/lib/todoValues";
import { day, clock } from "/imports/common/lib/activityValues";

/**
 * Words and small helpers shared by the pages of Att göra (plan/todo.md).
 * Meteor-free, so that the pure components and their stories can use them.
 */

/** Where a row or page links to. */
export const itemPath = (row) => `/todo/${row.kind}/${row._id}`;

/** A view's address, with its filters. */
export const viewPath = (view) => `/todo/list/${view}`;

/** The text of a translation key for an estimate, level, status or view. */
export const estimateText = (t, estimate) => (estimate ? t(`todoEstimate_${estimate}`) : "");
export const levelText = (t, level) => (level ? t(`todoLevel_${level}`) : "");
export const statusText = (t, status, kind = "task") =>
  t(kind === "routine" ? `todoRoutineStatus_${status}` : `todoStatus_${status}`);

/** Where it belongs, for the line under its name: the workshop, else the group, else nothing. */
export const placeText = (row, lang) =>
  localized(row.workshopName, lang) || localized(row.groupName, lang) || "";

/** The line under a row's name: where, how long, which level. */
export const metaLine = (row, t, lang) =>
  [placeText(row, lang), estimateText(t, row.estimate), levelText(t, row.level)].filter(Boolean).join(" · ");

/** Names as one says them: Anna; Anna och Bo; Anna, Bo och Erik; Anna, Bo och 2 till. */
export const namesText = (t, names) => {
  const [a, b, c] = names;
  if (names.length <= 1) return a || "";
  if (names.length === 2) return t("todoNamesTwo", { a, b });
  if (names.length === 3) return t("todoNamesThree", { a, b, c });
  return t("todoNamesMore", { a, b, count: names.length - 2 });
};

// The others on a row (`others` from the server, without oneself), or
// everyone on it where the row does not say.
const othersOf = (row) => row.others || [
  row.status === "inProgress" ? row.takenByName : row.doneByName,
  ...(row.helperNames || []),
].filter(Boolean);

/**
 * Who has it or did it: "Du och Anna håller på", "Erik Ek håller på",
 * "Gjord av dig". On its page (`page`) a done one says when, one to be
 * confirmed that it waits. Null where no one is on it.
 */
export const peopleText = (t, row, { page = false } = {}) => {
  const others = othersOf(row);
  const names = namesText(t, others);
  const { mine } = row;
  // With oneself first: "Du, Erik och Bo"; as the object "dig, Erik och Bo".
  const withYou = namesText(t, [t("todoYou"), ...others]);
  const withYouObject = namesText(t, [t("todoYouObject"), ...others]);
  if (!mine && !others.length) return null;
  switch (row.status) {
    case "inProgress":
      if (mine) return others.length ? t("todoTakenByYouAnd", { names: withYou }) : t("todoTakenByYou");
      return t("todoTakenBy", { name: names });
    case "toConfirm":
      if (mine && others.length) return t(page ? "todoDoneByYouAndWaiting" : "todoDoneByYouAnd", { names: withYouObject });
      if (mine) return t(page ? "todoDoneByYouWaiting" : "todoDoneByYou");
      return t(page ? "todoDoneByWaiting" : "todoDoneBy_name", { name: names });
    case "done": {
      const at = dateTime(row.doneAt);
      if (page) {
        if (mine && others.length) return t("todoDoneByYouAndAt", { names: withYouObject, at });
        if (mine) return t("todoDoneByYouAt", { at });
        return t("todoDoneByAt", { name: names, at });
      }
      return [mine ? withYou : names, at].filter(Boolean).join(" · ");
    }
    default:
      return null;
  }
};

/** A day and time the Swedish way: 2026-12-21 14:05. */
export const dateTime = (date) => (date ? `${day(new Date(date))} ${clock(new Date(date))}` : "");

/** Whether a row not yet taken is confirmed afterwards, as its row and page say. */
export const confirmedAfter = (row) =>
  row.confirmation === "after" && ["open", "published", "proposed", "draft"].includes(row.status);

/** The day of a date, for grouping: 2026-12-21. */
export const dayOf = (date) => dateTime(date).slice(0, 10);

/** Today, yesterday or the day, for a heading of done ones. */
export const dayHeading = (t, day, now = new Date()) => {
  const today = dayOf(now);
  const yesterday = dayOf(new Date(now.getTime() - 86400000));
  if (day === today) return t("todoToday");
  if (day === yesterday) return t("todoYesterday");
  return day;
};

/** A value for <input type="datetime-local"> in the phone's time. */
export const localInputValue = (date) => dateTime(date).replace(" ", "T");

/** Fields named in a sentence: "rubrik, instruktion". */
export const fieldsText = (t, fields) => fields.map((f) => t(`todoField_${f}`)).join(", ");

/** What one must hold to take it: its certificate and group, named. */
export const requiresText = (row, lang) =>
  [localized(row.requiredCertificateName, lang), localized(row.requiredGroupName, lang)].filter(Boolean).join(", ");

/** A choice's name: a free one's text, a space's name in the language. */
export const choiceText = (choice, lang) => choiceLabel(choice.label, lang);

/** When a choice was last done, or that it never was. */
export const lastDoneText = (t, at) => (at ? t("todoChoiceLastDone", { when: whenText(t, at) }) : t("todoChoiceNeverDone"));

/** A task's name with the choices it is for: "Städa en toalett · Toalett 2, Toalett 4". */
export const nameText = (row, lang) => {
  const chosen = row.kind === "task" && row.choices?.length ? row.choices.map((c) => choiceText(c, lang)).join(", ") : "";
  return [row.name, chosen].filter(Boolean).join(" · ");
};

/** How many of a routine's choices are under way, and of how many: {busy, total}, or null without choices. */
export const choicesBusy = (row) => (row.kind === "routine" && row.choices?.length
  ? { busy: row.choices.filter((c) => c.busy).length, total: row.choices.length }
  : null);

/** The method error's text, or the general one. */
export const errorText = (t, err) => {
  if (!err) return null;
  if (err.error === "photo-required") return t("todoPhotoRequiredError");
  if (err.error === "conflict") return t("todoConflictError");
  if (err.error === "busy") return t("todoBusyError");
  if (err.error === "choices-required") return t("todoChoicesRequiredError");
  if (err.error === "not-allowed") return t("todoNotAllowedError");
  if (err.error === "not-found") return t("todoNotFound");
  if (["time-invalid", "time-future", "time-too-old"].includes(err.error)) return t(`todoError_${err.error}`);
  if (err.error === "incomplete" && err.details?.missing?.length) {
    return t("todoMissingToPublish", { fields: fieldsText(t, err.details.missing) });
  }
  if (err.error === "bad-contact") return t("todoBadContactError");
  return err.reason || err.message || t("todoGeneralError");
};

/** When, the short way: "idag 14:05", "igår 09:12", else the day and time. */
export const whenText = (t, date, now = new Date()) => {
  if (!date) return "";
  const day = dayOf(date);
  const heading = dayHeading(t, day, now);
  return heading === day ? dateTime(date) : `${heading.toLowerCase()} ${dateTime(date).slice(11)}`;
};

import { localized } from "/imports/common/lib/groupRules";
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

/** The method error's text, or the general one. */
/** Fields named in a sentence: "rubrik, instruktion". */
export const fieldsText = (t, fields) => fields.map((f) => t(`todoField_${f}`)).join(", ");

export const errorText = (t, err) => {
  if (!err) return null;
  if (err.error === "photo-required") return t("todoPhotoRequiredError");
  if (err.error === "conflict") return t("todoConflictError");
  if (err.error === "underway") return t("todoUnderwayError");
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

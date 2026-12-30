import React, { useEffect, useRef } from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { CheckCircleIcon } from "@heroicons/react/24/solid";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { itemPath, metaLine, statusText, confirmedAfter, peopleText, requiresText, nameText, choicesBusy } from "./format";

/** A small pill after a name: a routine, a step, or that it is confirmed afterwards. */
export const Badge = ({ tone = "outline", children }) => {
  const tones = {
    outline: "text-brand-green border-brand-green",
    dark: "text-white bg-gray-800 border-gray-800",
    darkOutline: "text-gray-800 border-gray-800",
    grey: "text-gray-600 border-gray-400",
    done: "text-gray-600 bg-gray-100 border-gray-100",
    amber: "text-amber-800 bg-amber-50 border-amber-300",
    progress: "text-white bg-sky-700 border-sky-700",
  };
  return (
    <span className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${tones[tone]}`}>
      {children}
    </span>
  );
};

Badge.propTypes = { tone: PropTypes.string, children: PropTypes.node };

/**
 * The badges of a row: a routine, or a task of one (a time it is done), its
 * step unless open or published, a
 * draft's or proposal's, and whether it is confirmed afterwards.
 */
export const Badges = ({ row, showStatus = true, showConfirmation = true }) => {
  const { t } = useTranslation();
  const tones = { draft: "grey", proposed: "amber", inProgress: "progress", toConfirm: "amber", done: "done", closed: "done", archived: "done" };
  return (
    <>
      {row.kind === "routine" && <Badge tone="dark">{t("todoRoutine")}</Badge>}
      {row.kind === "task" && row.routineId && (
        <Badge tone="darkOutline"><ArrowPathIcon className="w-3 h-3" aria-hidden="true" />{t("todoFromRoutine")}</Badge>
      )}
      {showStatus && tones[row.status] && (
        <Badge tone={tones[row.status]}>{row.status === "inProgress" ? t("todoInProgressPill") : statusText(t, row.status, row.kind)}</Badge>
      )}
      {showConfirmation && confirmedAfter(row) && (
        <Badge>{t("todoConfirmationBadge")}</Badge>
      )}
    </>
  );
};

Badges.propTypes = { row: PropTypes.object.isRequired, showStatus: PropTypes.bool, showConfirmation: PropTypes.bool };

// The row's one button, alike whatever it does: only its word tells Ta from Gjort.
const rowButton = "flex-shrink-0 text-sm font-semibold px-3 py-1.5 rounded border-0 bg-brand-green text-white cursor-pointer disabled:opacity-50";

/**
 * The one handling a row offers, the rest being on its page: Gjort on a
 * routine done at once (not confirmed afterwards), as one mostly reports
 * such a chore after doing it; Ta on everything else.
 */
export const rowAction = (row) => {
  if (row.kind === "routine" && row.actions.includes("done")) return "done";
  if (row.actions.includes("take")) return "take";
  return null;
};

export const RowButton = ({ row, busy, onAction }) => {
  const { t } = useTranslation();
  const action = rowAction(row);
  if (!action) return null;
  return (
    <button type="button" className={rowButton} disabled={busy}
      onClick={() => onAction(row, action)}>
      {action === "done" ? t("todoDone") : t("todoTake")}
    </button>
  );
};

RowButton.propTypes = { row: PropTypes.object.isRequired, busy: PropTypes.bool, onAction: PropTypes.func.isRequired };

/**
 * Where a routine's task under way is (`underway`: posted, taken or waiting
 * to be confirmed), in place of the row's button: one takes or does that
 * task, not the routine. A link to it.
 */
// In progress in the colour a row in progress has, the others grey.
const PILL_TONES = {
  open: "border-gray-400 text-gray-700 hover:bg-gray-50",
  inProgress: "border-sky-700 text-sky-800 hover:bg-sky-50",
  toConfirm: "border-amber-300 text-amber-800 bg-amber-50",
};

// A pill linking on, in the tone of what it says.
const PILL = "flex-shrink-0 text-xs font-semibold px-2 py-1 rounded-full border no-underline whitespace-nowrap";

export const UnderwayLink = ({ underway, className = "" }) => {
  const { t } = useTranslation();
  return (
    <Link to={itemPath({ kind: "task", _id: underway.taskId })}
      className={`${PILL} ${PILL_TONES[underway.status] || PILL_TONES.open} ${className}`}>
      {t(`todoUnderwayPill_${underway.status}`)}&nbsp;→
    </Link>
  );
};

UnderwayLink.propTypes = { underway: PropTypes.shape({ taskId: PropTypes.string, status: PropTypes.string }).isRequired, className: PropTypes.string };

/**
 * A routine with choices, every one under way: how many, linking to the
 * routine's page, where each says where its task is.
 */
const AllBusyLink = ({ row, count }) => {
  const { t } = useTranslation();
  return (
    <Link to={itemPath(row)}
      className={`${PILL} ${PILL_TONES.inProgress}`}>
      {t("todoChoicesBusy", count)}&nbsp;→
    </Link>
  );
};

AllBusyLink.propTypes = { row: PropTypes.object.isRequired, count: PropTypes.object.isRequired };

/**
 * One routine or task in a list: its name and badges, where, how long and
 * which level, or who has it or did it, and the one handling the row offers
 * (for a routine with a task under way, where that task is instead).
 * `highlight`, the one just written, is framed in green and scrolled to.
 */
// The steps a row names before its other words, those that ask something in
// yellow; one in progress, whoever does it, is a filled pill instead.
const ROW_STEPS = { draft: "text-gray-700", proposed: "text-amber-700", toConfirm: "text-amber-700", closed: "text-gray-700", archived: "text-gray-700" };

const TodoRow = ({ row, busy, onAction, highlight }) => {
  const { t, i18n } = useTranslation();
  const ref = useRef(null);
  useEffect(() => {
    if (highlight) ref.current?.scrollIntoView?.({ block: "center" });
  }, [highlight]);
  const lang = i18n.language || "sv";
  // Under the name one grey line: the step where it says something, then
  // who has it or did it, else where, how long and which level, and that it
  // is confirmed afterwards. Only routine and from-routine are badges.
  let meta = metaLine(row, t, lang);
  if (confirmedAfter(row)) {
    meta = [meta, t("todoConfirmationBadge")].filter(Boolean).join(" · ");
  }
  meta = peopleText(t, row) ?? meta;
  // A routine with choices says how many are under way, while some are free.
  const busyCount = choicesBusy(row);
  if (busyCount?.busy && !row.blocked) meta = [meta, t("todoChoicesBusy", busyCount)].filter(Boolean).join(" · ");
  // One's own draft or proposal says so in place of the step.
  const own = row.mine && { draft: t("todoYourDraft"), proposed: t("todoProposedByYou") }[row.status];
  const step = ROW_STEPS[row.status];
  const progress = row.status === "inProgress";
  // What waits on one, a task one has taken, says "you" in red in every
  // list, as the red number on Mina counts it (waitingOn).
  const waitsOnMe = row.mine && progress;
  const frame = highlight ? "border-2 border-brand-green" : "border-gray-200";
  return (
    <li ref={ref} className={`flex items-center gap-3 mb-2 p-3 rounded-lg bg-white border ${frame}`}>
      {row.status === "done" && <CheckCircleIcon className="w-6 h-6 text-brand-green flex-shrink-0" aria-hidden="true" />}
      <Link to={itemPath(row)} className="flex-1 min-w-0 no-underline text-inherit">
        <span className="flex flex-wrap items-center gap-2">
          <span className="font-semibold leading-snug">{nameText(row, lang)}</span>
          <Badges row={row} showStatus={false} showConfirmation={false} />
        </span>
        <span className="block text-xs text-gray-500 mt-0.5">
          {waitsOnMe && <span className="sr-only">{t("todoRowWaitsOnYou")}: </span>}
          {progress && <span className="mr-1.5"><Badge tone="progress">{t("todoInProgressPill")}</Badge></span>}
          {step && <span className={`font-semibold ${step}`}>{own || statusText(t, row.status, row.kind)}</span>}
          {step && meta && " · "}
          <span className={waitsOnMe ? "font-semibold text-red-600" : progress ? "font-semibold text-gray-700" : undefined}>{meta}</span>
        </span>
      {requiresText(row, lang) && (
          <span className="block text-xs text-gray-500 mt-0.5">{t("todoRequires", { what: requiresText(row, lang) })}</span>
        )}
      </Link>
      {/* Nothing left to take: where its task is, or how many of its choices are under way. */}
      {row.blocked
        ? (row.underway ? <UnderwayLink underway={row.underway} /> : <AllBusyLink row={row} count={busyCount} />)
        : <RowButton row={row} busy={busy} onAction={onAction} />}
    </li>
  );
};

TodoRow.propTypes = {
  row: PropTypes.object.isRequired,
  busy: PropTypes.bool,
  onAction: PropTypes.func,
  highlight: PropTypes.bool,
};

TodoRow.defaultProps = { highlight: false, busy: false, onAction: () => {} };

export default TodoRow;

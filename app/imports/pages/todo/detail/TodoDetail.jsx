import React, { useState } from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import MainContent from "../../../components/MainContent";
import Card from "../../activities/components/Card";
import { spaceMapUrl, DEFAULT_SPACE_COLOR_NAME } from "/imports/utils/spaceColors";
import Loader from "../../../components/Loader";
import { localized } from "/imports/common/lib/groupRules";
import { choiceLabel } from "/imports/common/lib/todoValues";
import { Badges, UnderwayLink } from "../components/TodoRow";
import { PhotoField } from "../components/Dialogs";
import {
  estimateText, levelText, dateTime, whenText, statusText, itemPath, peopleText, requiresText, fieldsText, nameText, choiceText, lastDoneText,
} from "../components/format";
import { ChevronRightIcon, QuestionMarkCircleIcon } from "@heroicons/react/24/outline";

// The handlings shown as buttons, in this order; the first that is there is
// the main one: Gjort where one may report it at once, else Ta. Editing and
// assigning come with their forms.
const BUTTONS = [
  "done", "take", "help", "post", "complete", "confirm", "approve", "assign", "publish", "doSelf", "propose",
  "edit", "withdraw", "return", "release", "leave", "reject", "close", "archive", "restore", "remove",
];


/** One line of the log: who did what and when, with its comment and photo. */
const LogLine = ({ line, last, kind }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  const what = line.type === "assigned"
    ? t("todoLog_assigned", { group: localized(line.to, lang) })
    : t(kind === "routine" && line.type === "published" ? "todoLog_publishedRoutine" : `todoLog_${line.type}`);
  return (
    <li className={`border-l-4 pl-3 py-1 mb-2 ${last ? "border-brand-green" : "border-gray-200"}`}>
      <span className="block text-sm"><b>{what}</b>{line.memberName ? ` · ${line.memberName}` : ""}</span>
      <span className="block text-xs text-gray-500">{dateTime(line.at)}</span>
      {line.type === "edited" && line.fields?.length > 0 && (
        <span className="block text-xs text-gray-500">{fieldsText(t, line.fields)}</span>
      )}
      {line.choicesLeft?.length > 0 && (
        <span className="block text-xs text-gray-500">{t("todoLogChoicesLeft", { names: line.choicesLeft.map((label) => choiceLabel(label, lang)).join(", ") })}</span>
      )}
      {line.comment && <span className="block text-sm italic whitespace-pre-line">”{line.comment}”</span>}
      {line.imageUrl && (
        <a href={line.imageUrl} target="_blank" rel="noreferrer">
          <img src={line.imageUrl} alt={t("todoResultPhoto")} className="mt-1 w-32 h-24 object-cover rounded" />
        </a>
      )}
    </li>
  );
};

LogLine.propTypes = { line: PropTypes.object.isRequired, last: PropTypes.bool, kind: PropTypes.string };

// How a task of a routine reads in its list: its step, in yellow where it waits on someone.
const TASK_STEP_TONES = { open: "text-brand-green-dark", inProgress: "text-gray-800", toConfirm: "text-amber-700", done: "text-gray-500", closed: "text-gray-500" };

/** One task made from a routine, as a small card that opens it: its step, who and when. */
const RoutineTaskCard = ({ task }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  const who = task.status !== "closed" && `todoTaskBy_${task.status}`;
  return (
    <li>
      <Link to={itemPath({ kind: "task", _id: task.taskId })}
        className="flex items-center gap-3 px-3 py-2 rounded-lg border border-gray-200 bg-surface no-underline text-inherit hover:border-gray-300">
        <span className="flex-1 min-w-0">
          <span className={`block text-sm font-semibold ${TASK_STEP_TONES[task.status] || "text-gray-800"}`}>
            {statusText(t, task.status)}
            {task.choiceNames?.length > 0 && <span className="font-normal text-gray-700"> · {task.choiceNames.map((label) => choiceLabel(label, lang)).join(", ")}</span>}
          </span>
          <span className="block text-xs text-gray-500">
            {who && task.byName && <>{t(who, { name: task.byName })} · </>}
            <span className="whitespace-nowrap">{whenText(t, task.at)}</span>
          </span>
        </span>
        <ChevronRightIcon className="w-4 h-4 flex-shrink-0 text-gray-400" aria-hidden="true" />
      </Link>
    </li>
  );
};

RoutineTaskCard.propTypes = { task: PropTypes.object.isRequired };

/** A choice's name, to its space on the map where it is one. */
const ChoiceName = ({ choice }) => {
  const { i18n } = useTranslation();
  const text = choiceText(choice, i18n.language || "sv");
  return choice.spaceMap
    ? <Link to={spaceMapUrl(choice.spaceMap.spaceId, DEFAULT_SPACE_COLOR_NAME, choice.spaceMap.floor)}>{text}&nbsp;→</Link>
    : <span>{text}</span>;
};

ChoiceName.propTypes = { choice: PropTypes.object.isRequired };

/** A routine's choices on its page: each with when it was last done, or where its task under way is. */
const RoutineChoices = ({ choices }) => {
  const { t } = useTranslation();
  return (
    <ul className="list-none p-0 m-0 flex flex-col gap-2">
      {choices.map((c) => (
        <li key={c.key} className="flex items-center gap-3 px-3 py-2 rounded-lg border border-gray-200 bg-surface">
          <span className="flex-1 min-w-0">
            <span className="block text-sm font-semibold"><ChoiceName choice={c} /></span>
            <span className="block text-xs text-gray-500">
              {lastDoneText(t, c.lastDoneAt)}
            </span>
          </span>
          {c.busy && <UnderwayLink underway={c.busy} />}
        </li>
      ))}
    </ul>
  );
};

RoutineChoices.propTypes = { choices: PropTypes.array.isRequired };

/** Writing a line in the log on its own: a comment, a photo, or both. */
const CommentForm = ({ busy, onComment }) => {
  const { t } = useTranslation();
  const [comment, setComment] = useState("");
  const [image, setImage] = useState(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const submit = async (event) => {
    event.preventDefault();
    if (!comment.trim() && !image) return;
    const ok = await onComment({ comment: comment.trim() || undefined, image: image || undefined });
    if (ok) {
      setComment("");
      setImage(null);
      setPhotoOpen(false);
    }
  };
  return (
    <form onSubmit={submit} className="mt-2">
      <div className="flex gap-2 items-center rounded-full border-2 border-gray-200 bg-white pl-4 pr-1 py-1">
        <input type="text" value={comment} onChange={(e) => setComment(e.target.value)} maxLength={2000} disabled={busy}
          placeholder={t("todoWriteLog")} aria-label={t("todoWriteLog")} className="flex-1 border-0 outline-none text-base bg-transparent min-w-0" />
        <button type="button" onClick={() => setPhotoOpen(!photoOpen)} aria-label={t("todoResultPhoto")} title={t("todoResultPhoto")}
          className="bg-transparent border-0 cursor-pointer text-lg px-1">📷</button>
        <button type="submit" disabled={busy || (!comment.trim() && !image)}
          className="py-1.5 px-3 rounded-full bg-brand-green text-white border-0 font-semibold cursor-pointer disabled:bg-gray-300">
          {t("todoSend")}
        </button>
      </div>
      {photoOpen && <div className="mt-2"><PhotoField id="todo-comment-photo" image={image} onChange={setImage} disabled={busy} /></div>}
    </form>
  );
};

CommentForm.propTypes = { busy: PropTypes.bool, onComment: PropTypes.func.isRequired };

/**
 * A routine's or a task's page: at the top its name, who has it now and the
 * handlings one may take (for a routine with a task under way, where that
 * task is instead); then cards, as on the pages of activities, a
 * task's banded in sand and a routine's in grey: how to do it (steps numbered, what done means set apart), the
 * facts as a table, a routine's tasks, three at first and ten more at a time, and the log, where
 * those involved may write a line.
 */
const TodoDetail = ({ loading, error, data, busy, notice, actionError, onAction, onComment, moreTasks, onMoreTasks }) => {
  const [whyOpen, setWhyOpen] = useState(false);
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  if (loading) return <MainContent><Loader /></MainContent>;
  if (!data) return <MainContent><p className="text-red-600">{error || t("todoNotFound")}</p></MainContent>;

  const buttons = BUTTONS.filter((a) => data.actions.includes(a));
  const whyNot = data.whyNot || [];
  const requires = requiresText(data, lang);

  const kind = data.kind === "routine" ? "routine" : "task";
  // A routine's tasks: the first page with the page, more as they are loaded.
  const routineTasks = {
    rows: [...(data.tasks?.rows || []), ...(moreTasks?.rows || [])],
    more: moreTasks ? moreTasks.more : !!data.tasks?.more,
    loading: !!moreTasks?.loading,
  };
  const whenDone = [
    data.confirmation === "after" ? t("todoConfirmationAfter") : t("todoConfirmationNone"),
    data.resultPhoto === "required" ? t("todoPhotoRequiredText") : null,
    data.resultPhoto === "optional" ? t("todoPhotoOptionalText") : null,
  ].filter(Boolean).join(" ");
  // Where: its workshop, to its page, and its space, on the map; a space
  // named as the workshop is offered as the map only.
  const workshopName = localized(data.workshopName, lang);
  const spaceName = localized(data.spaceName, lang);
  const where = [
    workshopName && data.workshopId && <Link key="w" to={`/workshops/${data.workshopId}`}>{workshopName}&nbsp;→</Link>,
    spaceName && (data.spaceMap ? (
      <Link key="s" to={spaceMapUrl(data.spaceMap.spaceId, DEFAULT_SPACE_COLOR_NAME, data.spaceMap.floor)}>
        {spaceName === workshopName ? t("todoOnMap") : spaceName}&nbsp;→
      </Link>
    ) : spaceName !== workshopName && <span key="s">{spaceName}</span>),
  ].filter(Boolean);
  const groupName = localized(data.groupName, lang);
  // The facts, label and value, in a table rather than each under a heading.
  const facts = [
    data.routineId && data.routineName && [t("todoRoutine"), <Link to={itemPath({ kind: "routine", _id: data.routineId })}>{data.routineName}&nbsp;→</Link>],
    data.kind === "task" && data.choices?.length > 0 && [t("todoChoicesLabel"), (
      <span className="flex flex-col gap-1">{data.choices.map((c) => <ChoiceName key={c.key} choice={c} />)}</span>
    )],
    where.length > 0 && [t("todoWhere"), <span className="flex flex-col gap-1">{where}</span>],
    [t("todoResponsible"), groupName && data.groupId ? <Link to={`/groups/${data.groupId}`}>{groupName}&nbsp;→</Link> : t("todoNoGroup")],
    data.contactName && [t("todoContact"), data.contactName],
    requires && [t("todoRequirements"), requires],
    [t("todoWhenDone"), whenDone],
    data.sharing === "shared" && [t("todoSharingLabel"), t("todoSharing_shared")],
    data.helperNames?.length > 0 && [t("todoHelpers"), data.helperNames.join(", ")],
  ].filter(Boolean);
  // How those helping each other agree, by Hjälp till and for those on it.
  const coordinate = data.actions.includes("help")
    || (data.sharing === "shared" && data.status === "inProgress" && data.mine);

  // Who has it or did it, "you" when it is one's own (`mine`).
  const { mine } = data;
  let who = peopleText(t, data, { page: true });
  if (data.status === "proposed") {
    if (mine) who = data.selfAssign ? t("todoProposedByYouSelf") : t("todoProposedByYou");
    else who = data.selfAssign ? t("todoProposedBySelf", { name: data.createdByName || "" }) : t("todoProposedBy", { name: data.createdByName || "" });
  }

  return (
    <MainContent>
      {data.imageUrl && <img src={data.imageUrl} alt="" className="w-full h-48 object-cover rounded-lg mt-2" />}
      <h1 className="text-2xl font-bold mt-2 mb-1">{nameText(data, lang)}</h1>
      {/* How long and which level, its badges at the right of the same line;
          its step only where no line below says who has it or did it, but
          in progress always, as its row has it. */}
      <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
        <span className="text-sm text-gray-600">
          {[estimateText(t, data.estimate), levelText(t, data.level)].filter(Boolean).join(" · ")}
        </span>
        <span className="flex flex-wrap justify-end gap-2 ml-auto"><Badges row={data} showStatus={!who || data.status === "inProgress"} /></span>
      </div>
      {who && <p className="text-sm font-semibold mt-0 mb-2">{who}</p>}
      {notice && <p className="text-sm rounded bg-green-50 border border-green-200 text-green-800 p-2" role="status">{notice}</p>}
      {(actionError || error) && <p className="text-sm text-red-600" role="alert">{actionError || error}</p>}

      {/* A routine with a task under way: that task is what one takes or does. */}
      {data.kind === "routine" && data.underway && (
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-3 mb-4 p-3 rounded-lg bg-white border border-gray-200 text-sm">
          <span className="flex-1 min-w-0">{t(`todoUnderway_${data.underway.status}`)}</span>
          <Link to={itemPath({ kind: "task", _id: data.underway.taskId })} className="font-semibold text-brand-green no-underline hover:underline whitespace-nowrap">
            {t("todoUnderwayLink")}&nbsp;→
          </Link>
        </p>
      )}
      {(buttons.length > 0 || whyNot.length > 0) && (
        <div className="mt-3 mb-4">
          <div className="flex flex-wrap items-center gap-2">
            {buttons.map((action, i) => (
              <button key={action} type="button" disabled={busy} onClick={() => onAction(action)}
                className={`py-2 px-4 rounded-lg font-semibold cursor-pointer disabled:opacity-50 ${
                  i === 0 ? "bg-brand-green text-white border-0" : action === "remove" ? "bg-white text-red-700 border border-red-300" : "bg-white text-gray-800 border border-gray-300"
                }`}>
                {t(`todoAction_${action}`)}
              </button>
            ))}
            {/* Why one can not do what one may look for: folded out on request. */}
            {whyNot.length > 0 && (
              <button type="button" onClick={() => setWhyOpen((o) => !o)} aria-expanded={whyOpen} aria-controls="todo-why"
                aria-label={t("todoWhyTitle")} title={t("todoWhyTitle")}
                className="ml-auto p-1 bg-transparent border-0 cursor-pointer text-gray-600 hover:text-gray-900">
                <QuestionMarkCircleIcon className="w-7 h-7" aria-hidden="true" />
              </button>
            )}
          </div>
          {coordinate && <p className="text-sm text-gray-600 mt-2 mb-0">{t("todoCoordinateHint")}</p>}
          {whyOpen && whyNot.length > 0 && (
            <div id="todo-why" className="mt-2 rounded-lg bg-white border border-gray-200 p-3 text-sm">
              <p className="m-0 mb-1 font-semibold">{t("todoWhyTitle")}</p>
              <ul className="m-0 pl-5 list-disc">
                {whyNot.map((code) => (
                  <li key={code} className="mb-1">{t(`todoWhy_${code}`, { group: groupName || t("todoWhyBoard"), requires })}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      <Card title={t("todoInstruction")} kind={kind}>
        <p className="m-0 whitespace-pre-line">{data.instruction}</p>
        {data.checklist?.length > 0 && (
          <ol className="list-none p-0 mt-4 mb-0">
            {data.checklist.map((step, i) => (
              <li key={i} className="flex items-start gap-3 mb-2">
                <span className="flex-shrink-0 w-6 h-6 rounded-full bg-gray-800 text-white text-xs font-bold flex items-center justify-center">{i + 1}</span>
                <span className="pt-0.5">{step}</span>
              </li>
            ))}
          </ol>
        )}
        {data.doneMeans && (
          <div className="mt-4 border-l-4 border-brand-green bg-green-50 rounded-r px-3 py-2">
            <span className="block text-xs font-semibold uppercase tracking-wider text-green-800 mb-1">{t("todoDoneMeans")}</span>
            <p className="m-0 whitespace-pre-line">{data.doneMeans}</p>
          </div>
        )}
      </Card>

      <Card title={t("todoFacts")} kind={kind}>
        <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
          {facts.map(([label, value]) => (
            <React.Fragment key={label}>
              <dt className="text-gray-500">{label}</dt>
              <dd className="m-0">{value}</dd>
            </React.Fragment>
          ))}
        </dl>
      </Card>

      {data.kind === "routine" && data.choices?.length > 0 && (
        <Card title={t("todoChoicesLabel")} kind="routine">
          <RoutineChoices choices={data.choices} />
        </Card>
      )}

      {data.kind === "routine" && (
        <Card title={t("todoRoutineTasks")} kind="routine">
          {routineTasks.rows.length === 0 ? (
            <p className="m-0 text-gray-500">{t("todoRoutineNoTasks")}</p>
          ) : (
            <ul className="list-none p-0 m-0 flex flex-col gap-2">
              {routineTasks.rows.map((r) => <RoutineTaskCard key={r.taskId} task={r} />)}
            </ul>
          )}
          {routineTasks.more && (
            <button type="button" onClick={onMoreTasks} disabled={routineTasks.loading}
              className="w-full mt-3 py-2 rounded-lg bg-white border border-gray-300 cursor-pointer disabled:opacity-50">
              {routineTasks.loading ? t("loading") : t("todoLoadMore")}
            </button>
          )}
        </Card>
      )}

      <Card title={t("todoLog")} kind={kind}>
        <ol className="list-none p-0 m-0">
          {data.log.map((line, i) => <LogLine key={line._id} line={line} last={i === data.log.length - 1} kind={data.kind} />)}
        </ol>
        {data.actions.includes("comment") && <CommentForm busy={busy} onComment={onComment} />}
      </Card>
    </MainContent>
  );
};

TodoDetail.propTypes = {
  loading: PropTypes.bool,
  error: PropTypes.string,
  data: PropTypes.object,
  busy: PropTypes.bool,
  notice: PropTypes.string,
  actionError: PropTypes.string,
  onAction: PropTypes.func,
  onComment: PropTypes.func,
  moreTasks: PropTypes.shape({ rows: PropTypes.array, more: PropTypes.bool, loading: PropTypes.bool }),
  onMoreTasks: PropTypes.func,
};

TodoDetail.defaultProps = {
  loading: false, error: null, data: null, busy: false, notice: null, actionError: null,
  onAction: () => {}, onComment: async () => true, moreTasks: null, onMoreTasks: () => {},
};

export default TodoDetail;

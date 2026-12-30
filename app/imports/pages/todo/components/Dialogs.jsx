import React, { useState } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";
import { downscaleImage } from "/imports/lib/images";
import Button from "/imports/components/Button";
import { doneTimeError, DONE_TIME_AHEAD_MS, DONE_TIME_BACK_DAYS } from "/imports/common/lib/todoRules";
import { localInputValue, choiceText, lastDoneText } from "./format";

/** A sheet over the page: closed by its Cancel or a tap beside it. */
export const Sheet = ({ title, onCancel, children }) => (
  <div className="fixed inset-0 bg-black bg-opacity-50 flex items-end sm:items-center justify-center z-50 p-4" onClick={onCancel}>
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="bg-white rounded-lg max-w-md w-full p-4 max-h-[90vh] overflow-y-auto"
      onClick={(event) => event.stopPropagation()}
    >
      <h2 className="text-lg font-semibold mt-0 mb-3">{title}</h2>
      {children}
    </div>
  </div>
);

Sheet.propTypes = { title: PropTypes.string.isRequired, onCancel: PropTypes.func.isRequired, children: PropTypes.node };

const label = "block text-sm font-semibold text-gray-700 mb-1";
const field = "w-full border border-gray-300 rounded px-3 py-2 text-base box-border";

/**
 * A photo chosen on the phone, made smaller (1600 px, JPEG) before it is
 * sent: { imageBase64, mimeType } as the methods take it, or null.
 */
export const PhotoField = ({ id, image, onChange, required, disabled }) => {
  const { t } = useTranslation();
  const [error, setError] = useState(null);
  const choose = async (file) => {
    setError(null);
    if (!file) return;
    try {
      const { base64, mimeType } = await downscaleImage(file);
      onChange({ imageBase64: base64, mimeType });
    } catch (err) {
      setError(t("imageFailed"));
    }
  };
  return (
    <div className="mb-3">
      <label htmlFor={id} className={label}>
        {t("todoResultPhoto")} <span className="font-normal text-gray-500">{required ? t("todoRequired") : t("todoOptional")}</span>
      </label>
      {image ? (
        <div className="flex items-center gap-3">
          <img src={`data:${image.mimeType};base64,${image.imageBase64}`} alt="" className="w-20 h-20 object-cover rounded" />
          <button type="button" className="text-sm underline bg-transparent border-0 cursor-pointer" onClick={() => onChange(null)} disabled={disabled}>
            {t("todoRemovePhoto")}
          </button>
        </div>
      ) : (
        <input id={id} type="file" accept="image/*" capture="environment" disabled={disabled}
          onChange={(e) => choose(e.target.files?.[0])} className="block text-sm" />
      )}
      {error && <p className="text-sm text-red-600 mt-1">{error}</p>}
    </div>
  );
};

PhotoField.propTypes = {
  id: PropTypes.string.isRequired,
  image: PropTypes.object,
  onChange: PropTypes.func.isRequired,
  required: PropTypes.bool,
  disabled: PropTypes.bool,
};

/**
 * Which of a routine's choices (or a task's) it is for, ticked, in their
 * order: each with when it was last done, those under way greyed with
 * where they are. `selected` are the keys ticked.
 */
export const ChoicesField = ({ choices, selected, onChange, disabled, legend }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  const toggle = (key) => onChange(selected.includes(key) ? selected.filter((k) => k !== key) : [...selected, key]);
  return (
    <fieldset className="mb-3 border-0 p-0 m-0">
      <legend className={label}>{legend || t("todoChoicesPick")} <span className="font-normal text-gray-500">{t("todoRequired")}</span></legend>
      <ul className="list-none p-0 m-0 flex flex-col gap-1">
        {choices.map((c) => {
          const busy = !!c.busy;
          const id = `todo-choice-${c.key}`;
          return (
            <li key={c.key}>
              <label htmlFor={id} className={`flex items-center gap-3 px-3 py-2 rounded border ${busy ? "border-gray-200 bg-gray-50 text-gray-400" : "border-gray-300 cursor-pointer"}`}>
                <input id={id} type="checkbox" className="w-5 h-5 shrink-0" checked={selected.includes(c.key)}
                  disabled={disabled || busy} onChange={() => toggle(c.key)} />
                <span className="flex-1 min-w-0">
                  <span className="block font-semibold">{choiceText(c, lang)}</span>
                  {c.lastDoneAt !== undefined && (
                    <span className="block text-xs text-gray-500">
                      {lastDoneText(t, c.lastDoneAt)}
                    </span>
                  )}
                </span>
                {busy && <span className="shrink-0 text-xs font-semibold px-2 py-0.5 rounded-full border border-gray-300">{t(`todoUnderwayPill_${c.busy.status}`)}</span>}
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
};

ChoicesField.propTypes = {
  choices: PropTypes.arrayOf(PropTypes.shape({
    key: PropTypes.string.isRequired,
    label: PropTypes.oneOfType([PropTypes.string, PropTypes.object]),
    busy: PropTypes.shape({ taskId: PropTypes.string, status: PropTypes.string }),
    lastDoneAt: PropTypes.oneOfType([PropTypes.instanceOf(Date), PropTypes.string]),
  })).isRequired,
  selected: PropTypes.arrayOf(PropTypes.string).isRequired,
  onChange: PropTypes.func.isRequired,
  disabled: PropTypes.bool,
  legend: PropTypes.string,
};

/**
 * Gjort and Klar: who did it (you), when (now, which one may change), a
 * photo of the result, which the task may require, and a comment.
 */
export const ReportDialog = ({ name, photo, choices, preselect, busy, error, onSubmit, onCancel }) => {
  const { t } = useTranslation();
  const [at, setAt] = useState(() => localInputValue(new Date()));
  // Which choices were done: on a routine none at first, on a task all it is for.
  const [picked, setPicked] = useState(() => (choices && preselect ? choices.map((c) => c.key) : []));
  const missingChoice = !!choices && !picked.length;
  const [comment, setComment] = useState("");
  const [image, setImage] = useState(null);
  const required = photo === "required";
  const missingPhoto = required && !image;
  // The server's bounds (doneTimeError), said here before it is sent.
  const earliest = new Date(Date.now() - DONE_TIME_BACK_DAYS * 86400000);
  const chosen = at ? new Date(at) : null;
  const timeError = chosen && doneTimeError(chosen);
  const submit = (event) => {
    event.preventDefault();
    if (missingPhoto || timeError || missingChoice) return;
    onSubmit({
      at: chosen || new Date(), comment: comment.trim() || undefined, image: image || undefined, ...(choices ? { choiceKeys: picked } : {}),
    });
  };
  return (
    <Sheet title={name} onCancel={onCancel}>
      <form onSubmit={submit}>
        {choices && (
          <ChoicesField choices={choices} selected={picked} onChange={setPicked} disabled={busy}
            legend={preselect ? t("todoChoicesDone") : undefined} />
        )}
        <p className="text-sm mb-3"><span className={label + " inline"}>{t("todoDoneBy")}</span> {t("todoYou")}</p>
        <div className="mb-3">
          <label htmlFor="todo-report-at" className={label}>{t("todoWhen")}</label>
          <input id="todo-report-at" type="datetime-local" className={field} value={at}
            min={localInputValue(earliest)} max={localInputValue(new Date(Date.now() + DONE_TIME_AHEAD_MS))}
            aria-invalid={!!timeError} aria-describedby={timeError ? "todo-report-at-error" : undefined}
            onChange={(e) => setAt(e.target.value)} disabled={busy} />
          {timeError && <p id="todo-report-at-error" className="text-sm text-red-600 mt-1 mb-0">{t(`todoError_${timeError}`)}</p>}
        </div>
        {photo !== "none" && <PhotoField id="todo-report-photo" image={image} onChange={setImage} required={required} disabled={busy} />}
        <div className="mb-3">
          <label htmlFor="todo-report-comment" className={label}>
            {t("comment")} <span className="font-normal text-gray-500">{t("todoOptional")}</span>
          </label>
          <textarea id="todo-report-comment" className={field} rows={3} maxLength={2000} value={comment}
            onChange={(e) => setComment(e.target.value)} disabled={busy} />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2 justify-end mt-4">
          <Button type="button" variant="secondary" onClick={onCancel}>{t("cancel")}</Button>
          <Button type="submit" disabled={busy || missingPhoto || !!timeError || missingChoice}>{t("todoRegister")}</Button>
        </div>
      </form>
    </Sheet>
  );
};

ReportDialog.propTypes = {
  name: PropTypes.string.isRequired,
  photo: PropTypes.oneOf(["none", "optional", "required"]),
  // The choices to say which were done (ChoicesField), and whether all are ticked at first.
  choices: PropTypes.array,
  preselect: PropTypes.bool,
  busy: PropTypes.bool,
  error: PropTypes.string,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

ReportDialog.defaultProps = { photo: "none", choices: null, preselect: false, busy: false, error: null };

/**
 * A handling that may or must say why: release, close, reject, return
 * (Komplettera, which must say what is missing), approve, confirm, archive.
 */
export const ActionDialog = ({ title, text, confirmLabel, commentRequired, noComment, groups, choices, busy, error, onSubmit, onCancel }) => {
  const { t } = useTranslation();
  const [comment, setComment] = useState("");
  const [groupId, setGroupId] = useState("");
  const [picked, setPicked] = useState([]);
  const missing = (commentRequired && !comment.trim()) || (groups && !groupId) || (choices && !picked.length);
  const payload = () => ({ comment: comment.trim() || undefined, ...(groups ? { groupId } : {}), ...(choices ? { choiceKeys: picked } : {}) });
  return (
    <Sheet title={title} onCancel={onCancel}>
      <form onSubmit={(e) => { e.preventDefault(); if (!missing) onSubmit(payload()); }}>
        {text && <p className="text-sm text-gray-700 mt-0">{text}</p>}
        {choices && <ChoicesField choices={choices} selected={picked} onChange={setPicked} disabled={busy} />}
        {groups && (
          <div className="mb-3">
            <label htmlFor="todo-action-group" className={label}>{t("todoGroupLabel")}</label>
            <select id="todo-action-group" className={field} value={groupId} onChange={(e) => setGroupId(e.target.value)} disabled={busy}>
              <option value="">{t("todoChoose")}</option>
              {groups.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
            </select>
          </div>
        )}
        {!noComment && (
          <>
            <label htmlFor="todo-action-comment" className={label}>
              {t("comment")} <span className="font-normal text-gray-500">{commentRequired ? t("todoRequired") : t("todoOptional")}</span>
            </label>
            <textarea id="todo-action-comment" className={field} rows={3} maxLength={2000} value={comment}
              onChange={(e) => setComment(e.target.value)} disabled={busy} />
          </>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2 justify-end mt-4">
          <Button type="button" variant="secondary" onClick={onCancel}>{t("cancel")}</Button>
          <Button type="submit" disabled={busy || missing}>{confirmLabel}</Button>
        </div>
      </form>
    </Sheet>
  );
};

ActionDialog.propTypes = {
  title: PropTypes.string.isRequired,
  text: PropTypes.string,
  confirmLabel: PropTypes.string.isRequired,
  commentRequired: PropTypes.bool,
  // Only a confirmation, as for removing, which keeps no log.
  noComment: PropTypes.bool,
  // A group to choose ({ value, label }), as for assigning a proposal.
  groups: PropTypes.arrayOf(PropTypes.shape({ value: PropTypes.string, label: PropTypes.string })),
  // A routine's choices to pick (ChoicesField), as for Ta and Lägg ut.
  choices: PropTypes.array,
  busy: PropTypes.bool,
  error: PropTypes.string,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

ActionDialog.defaultProps = { text: null, commentRequired: false, noComment: false, groups: null, choices: null, busy: false, error: null };

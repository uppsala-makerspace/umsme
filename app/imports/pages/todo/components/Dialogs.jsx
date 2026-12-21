import React, { useState } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";
import { downscaleImage } from "/imports/lib/images";
import Button from "/imports/components/Button";
import { doneTimeError, DONE_TIME_AHEAD_MS, DONE_TIME_BACK_DAYS } from "/imports/common/lib/todoRules";
import { localInputValue } from "./format";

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
 * Gjort and Klar: who did it (you), when (now, which one may change), a
 * photo of the result, which the task may require, and a comment.
 */
export const ReportDialog = ({ name, photo, busy, error, onSubmit, onCancel }) => {
  const { t } = useTranslation();
  const [at, setAt] = useState(() => localInputValue(new Date()));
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
    if (missingPhoto || timeError) return;
    onSubmit({ at: chosen || new Date(), comment: comment.trim() || undefined, image: image || undefined });
  };
  return (
    <Sheet title={name} onCancel={onCancel}>
      <form onSubmit={submit}>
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
          <Button type="submit" disabled={busy || missingPhoto || !!timeError}>{t("todoRegister")}</Button>
        </div>
      </form>
    </Sheet>
  );
};

ReportDialog.propTypes = {
  name: PropTypes.string.isRequired,
  photo: PropTypes.oneOf(["none", "optional", "required"]),
  busy: PropTypes.bool,
  error: PropTypes.string,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

ReportDialog.defaultProps = { photo: "none", busy: false, error: null };

/**
 * A handling that may or must say why: release, close, reject, return
 * (Komplettera, which must say what is missing), approve, confirm, archive.
 */
export const ActionDialog = ({ title, text, confirmLabel, commentRequired, noComment, groups, busy, error, onSubmit, onCancel }) => {
  const { t } = useTranslation();
  const [comment, setComment] = useState("");
  const [groupId, setGroupId] = useState("");
  const missing = (commentRequired && !comment.trim()) || (groups && !groupId);
  const payload = () => ({ comment: comment.trim() || undefined, ...(groups ? { groupId } : {}) });
  return (
    <Sheet title={title} onCancel={onCancel}>
      <form onSubmit={(e) => { e.preventDefault(); if (!missing) onSubmit(payload()); }}>
        {text && <p className="text-sm text-gray-700 mt-0">{text}</p>}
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
  busy: PropTypes.bool,
  error: PropTypes.string,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

ActionDialog.defaultProps = { text: null, commentRequired: false, noComment: false, groups: null, busy: false, error: null };

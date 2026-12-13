import React, { useState } from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { localized } from "/imports/common/lib/groupRules";
import MainContent from "../../../components/MainContent";
import Loader from "../../../components/Loader";
import Button from "../../../components/Button";
import Input from "../../../components/Input";

const pill = "inline-block text-xs font-semibold rounded-full py-0.5 px-2";
const FEE_PILLS = {
  paid: ["coursePaid", "bg-green-100 text-green-800"],
  unpaid: ["courseUnpaid", "bg-amber-100 text-amber-800"],
  waived: ["courseWaived", "bg-gray-100 text-gray-700"],
};

/**
 * A semester's participants, for the course's steering group: each with who
 * enrolled or pays for them, the fee's status (paid, unpaid, waived; nothing
 * for a free semester) and how many of the semester's events so far they came
 * to. A filter for the unpaid; adding a participant (by member number, or for
 * admin and board by name); taking one off; waiving a fee, or taking that back.
 * Callbacks return promises and throw the server's error, shown here.
 */
const SemesterRoster = ({ loading, error, data, onFind, onAdd, onRemove, onWaive }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  const [onlyUnpaid, setOnlyUnpaid] = useState(false);
  const [query, setQuery] = useState("");
  const [found, setFound] = useState(null);
  const [failure, setFailure] = useState(null);
  const [busy, setBusy] = useState(false);
  const [removing, setRemoving] = useState(null);

  if (loading) return <MainContent><Loader /></MainContent>;
  if (error || !data) return <MainContent><p className="text-red-600 text-center p-8">{error}</p></MainContent>;

  const run = async (action) => {
    setBusy(true);
    setFailure(null);
    try {
      await action();
      return true;
    } catch (err) {
      setFailure(err.reason || err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const { course, semester, participants } = data;
  const shown = onlyUnpaid ? participants.filter((p) => p.fee === "unpaid") : participants;

  return (
    <MainContent>
      <Link to={`/workshops/${course._id}`} className="text-sm text-gray-600 no-underline hover:underline">&larr; {localized(course.name, lang)}</Link>
      <h2 className="text-2xl mt-1 mb-1">{localized(semester.name, lang)}</h2>
      <p className="m-0 mb-4 text-sm text-gray-600">{t("courseParticipantsCount", { count: participants.length })}</p>

      {!semester.free && (
        <label className="flex items-center gap-2 mb-3 text-sm cursor-pointer">
          <input type="checkbox" className="w-4 h-4 accent-brand-green" checked={onlyUnpaid} onChange={(e) => setOnlyUnpaid(e.target.checked)} />
          {t("courseOnlyUnpaid")}
        </label>
      )}

      <ul className="list-none p-0 m-0 mb-6">
        {shown.map((p) => (
          <li key={p._id} className="py-2 border-b border-gray-100">
            <div className="flex items-center gap-2">
              <span className="flex-1 min-w-0">
                <span className="block font-semibold">{p.name}</span>
                {p.payerName && <span className="block text-xs text-gray-500">{t("courseEnrolledBy", { name: p.payerName })}</span>}
              </span>
              <span className="text-xs text-gray-600 whitespace-nowrap">{t("courseAttended", { attended: p.attended, of: p.eventsSoFar })}</span>
              {FEE_PILLS[p.fee] && <span className={`${pill} ${FEE_PILLS[p.fee][1]}`}>{t(FEE_PILLS[p.fee][0])}</span>}
            </div>
            <div className="flex gap-3 mt-1">
              {(p.fee === "unpaid" || p.fee === "waived") && (
                <button type="button" disabled={busy} className="bg-transparent border-none p-0 text-xs text-gray-700 underline cursor-pointer"
                  onClick={() => run(() => onWaive(p._id, p.fee === "unpaid"))}>
                  {t(p.fee === "unpaid" ? "courseWaive" : "courseUnwaive")}
                </button>
              )}
              <button type="button" disabled={busy} className="bg-transparent border-none p-0 text-xs text-red-700 underline cursor-pointer"
                onClick={() => setRemoving(p._id)}>
                {t("courseRemoveParticipant")}
              </button>
            </div>
            {removing === p._id && (
              <div role="group" aria-label={t("courseRemoveParticipant")} className="mt-2 p-3 rounded-lg bg-yellow-50 border border-yellow-300 text-yellow-900">
                <p className="m-0 mb-2 text-sm">{t("courseRemoveConfirm", { name: p.name })}</p>
                <div className="flex gap-2">
                  <Button type="button" variant="danger" className="flex-1" disabled={busy}
                    onClick={async () => { if (await run(() => onRemove(p._id))) setRemoving(null); }}>
                    {t("courseRemoveParticipant")}
                  </Button>
                  <Button type="button" variant="secondary" className="flex-1" disabled={busy} onClick={() => setRemoving(null)}>{t("cancel")}</Button>
                </div>
              </div>
            )}
          </li>
        ))}
        {shown.length === 0 && <li className="py-2 text-gray-500">{t("courseNoParticipants")}</li>}
      </ul>

      <h3 className="text-lg mb-2">{t("courseAddParticipant")}</h3>
      <form className="flex gap-2 items-start" onSubmit={async (e) => { e.preventDefault(); await run(async () => setFound(await onFind(query))); }}>
        <Input id="courseFind" className="mb-0 flex-1" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("courseFindPlaceholder")} aria-label={t("courseAddParticipant")} />
        <Button type="submit" disabled={busy || !query.trim()}>{t("courseFind")}</Button>
      </form>
      {found && (
        <ul className="list-none p-0 m-0 mt-2">
          {found.length === 0 && <li className="text-sm text-gray-500">{t("courseFoundNone")}</li>}
          {found.map((m) => (
            <li key={m._id} className="flex items-center gap-2 py-1">
              <span className="flex-1">{m.name} ({m.mid})</span>
              <button type="button" disabled={busy} className="bg-transparent border-none p-0 text-sm font-semibold text-brand-green cursor-pointer"
                onClick={async () => { if (await run(() => onAdd(m._id))) { setFound(null); setQuery(""); } }}>
                {t("courseAdd")}
              </button>
            </li>
          ))}
        </ul>
      )}
      {failure && <p role="alert" className="m-0 mt-2 text-sm text-red-600">{failure}</p>}
    </MainContent>
  );
};

SemesterRoster.propTypes = {
  loading: PropTypes.bool,
  error: PropTypes.string,
  data: PropTypes.shape({ course: PropTypes.object, semester: PropTypes.object, participants: PropTypes.array }),
  onFind: PropTypes.func.isRequired,
  onAdd: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
  onWaive: PropTypes.func.isRequired,
};

export default SemesterRoster;

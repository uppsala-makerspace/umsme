import React, { useState } from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { localized } from "/imports/common/lib/groupRules";
import { zonedDay } from "/imports/common/lib/days";
import Button from "../../../components/Button";
import Card from "../../activities/components/Card";
import { TextField, DayField, SelectField, CheckField, Row } from "../../activities/components/fields";

const pill = "inline-block text-xs font-semibold rounded-full py-0.5 px-2";
const link = "bg-transparent border-none p-0 text-sm font-semibold text-brand-green cursor-pointer no-underline hover:underline";

const emptyForm = { nameSv: "", nameEn: "", start: "", end: "", storeItemId: "", enrolmentOpen: true };
const formOf = (s) => ({
  nameSv: s.name?.sv || "", nameEn: s.name?.en || "", start: zonedDay(new Date(s.start)), end: zonedDay(new Date(s.end)),
  storeItemId: s.storeItemId || "", enrolmentOpen: !!s.enrolmentOpen,
});

/**
 * A course's semesters (common/server/courses/), latest first: when each is,
 * what it costs, and for the member whom they may enrol (themselves, their
 * family), each enrolled or not and, where the semester costs, whether paid.
 * Enrolling is apart from paying: one enrols here, and pays in the web shop
 * ("Pay", with those unpaid chosen). For one who keeps the course
 * (`canManage`): adding and changing a semester, and its participants' page.
 *
 * Callbacks return promises and throw the server's error, shown here.
 */
const CourseSemesters = ({ courseId, data, onEnrol, onUnenrol, onSave, onRemove }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  const [editing, setEditing] = useState(null); // { _id|null, values }
  const [chosen, setChosen] = useState({}); // semesterId -> Set of memberIds to enrol
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  if (!data) return null;
  const { semesters = [], canManage, storeItems = [] } = data;
  if (!semesters.length && !canManage) return null;

  const run = async (action) => {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      setError(err.reason || err.message);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const when = (s) => `${new Date(s.start).toLocaleDateString(lang === "sv" ? "sv-SE" : "en-GB", { timeZone: "Europe/Stockholm" })} – ${new Date(s.end).toLocaleDateString(lang === "sv" ? "sv-SE" : "en-GB", { timeZone: "Europe/Stockholm" })}`;
  const priceText = (price) => (!price ? t("courseFree") : price.chosen ? t("activityCostChosen") : t("courseFee", { amount: price.amount }));
  const toggle = (semesterId, memberId) => setChosen((c) => {
    const set = new Set(c[semesterId] || []);
    if (set.has(memberId)) set.delete(memberId); else set.add(memberId);
    return { ...c, [semesterId]: set };
  });

  const form = editing && (
    <div className="p-3 mb-3 border border-gray-300 rounded-lg">
      <Row>
        <TextField id="semesterNameSv" label={t("courseSemesterNameSv")} value={editing.values.nameSv}
          onChange={(v) => setEditing((e) => ({ ...e, values: { ...e.values, nameSv: v } }))} />
        <TextField id="semesterNameEn" label={t("courseSemesterNameEn")} value={editing.values.nameEn}
          onChange={(v) => setEditing((e) => ({ ...e, values: { ...e.values, nameEn: v } }))} />
      </Row>
      <Row>
        <DayField id="semesterStart" label={t("courseSemesterStart")} value={editing.values.start}
          onChange={(v) => setEditing((e) => ({ ...e, values: { ...e.values, start: v } }))} />
        <DayField id="semesterEnd" label={t("courseSemesterEnd")} value={editing.values.end}
          onChange={(v) => setEditing((e) => ({ ...e, values: { ...e.values, end: v } }))} />
      </Row>
      <SelectField id="semesterItem" label={t("courseSemesterItem")} hint={t("courseSemesterItemHint")}
        value={editing.values.storeItemId} empty={t("courseFree")}
        options={storeItems.map((i) => ({ value: i._id, label: `${localized(i.name, lang)}${typeof i.price === "number" ? ` (${i.price} kr)` : ""}` }))}
        onChange={(v) => setEditing((e) => ({ ...e, values: { ...e.values, storeItemId: v } }))} />
      <CheckField id="semesterOpen" label={t("courseSemesterOpen")} checked={editing.values.enrolmentOpen}
        onChange={(v) => setEditing((e) => ({ ...e, values: { ...e.values, enrolmentOpen: v } }))} />
      {error && <p role="alert" className="m-0 mb-2 text-sm text-red-600">{error}</p>}
      <div className="flex gap-2">
        <Button type="button" variant="secondary" className="flex-1" disabled={busy} onClick={() => { setEditing(null); setError(null); }}>{t("cancel")}</Button>
        <Button type="button" className="flex-1" disabled={busy || !editing.values.nameSv.trim() || !editing.values.start || !editing.values.end}
          onClick={async () => { if (await run(() => onSave(editing._id, editing.values))) setEditing(null); }}>
          {t("save")}
        </Button>
      </div>
    </div>
  );

  return (
    <Card title={t("courseSemesters")} kind="activity"
      actions={canManage && !editing && (
        <button type="button" className={link} onClick={() => { setEditing({ _id: null, values: emptyForm }); setError(null); }}>
          + {t("courseSemesterNew")}
        </button>
      )}>
      {editing && !editing._id && form}
      {semesters.length === 0 && !editing && <p className="m-0 text-sm text-gray-500">{t("courseNoSemesters")}</p>}
      <ul className="list-none p-0 m-0">
        {semesters.map((s) => {
          const toEnrol = s.mine.filter((m) => !m.enrolmentId);
          const unpaid = s.mine.filter((m) => m.fee === "unpaid");
          const picked = chosen[s._id] || new Set();
          return (
            <li key={s._id} className="py-3 border-b border-gray-100 last:border-b-0">
              <div className="flex items-start gap-2">
                <div className="flex-1 min-w-0">
                  <span className="block font-semibold">{localized(s.name, lang)}</span>
                  <span className="block text-sm text-gray-600">{when(s)} · {priceText(s.price)}</span>
                </div>
                {canManage && (
                  <span className="flex gap-3 flex-shrink-0">
                    <button type="button" className={link} onClick={() => { setEditing({ _id: s._id, values: formOf(s) }); setError(null); }}>{t("edit")}</button>
                    <Link to={`/workshops/${courseId}/semesters/${s._id}`} className={link}>{t("courseParticipants")}</Link>
                  </span>
                )}
              </div>
              {editing?._id === s._id && <div className="mt-2">{form}</div>}
              {/* The member's own and their family's standing. */}
              {s.mine.some((m) => m.enrolmentId) && (
                <ul className="list-none p-0 m-0 mt-2">
                  {s.mine.filter((m) => m.enrolmentId).map((m) => (
                    <li key={m.memberId} className="flex items-center gap-2 py-1 text-sm">
                      <span className="flex-1 min-w-0">{m.name}</span>
                      <span className={`${pill} bg-teal-50 text-teal-800`}>{t("courseEnrolled")}</span>
                      {m.fee === "unpaid" && <span className={`${pill} bg-amber-100 text-amber-800`}>{t("courseUnpaid")}</span>}
                      {m.fee === "paid" && <span className={`${pill} bg-green-100 text-green-800`}>{t("coursePaid")}</span>}
                      {m.fee !== "paid" && (
                        <button type="button" disabled={busy} className="bg-transparent border-none p-0 text-xs text-red-700 underline cursor-pointer"
                          onClick={() => run(() => onUnenrol(m.enrolmentId))}>
                          {t("courseUnenrol")}
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {unpaid.length > 0 && s.itemCode && (
                <Link to={`/store/${s.itemCode}?semester=${s._id}`} className="inline-block mt-2 no-underline">
                  <Button type="button">{t("coursePay")}</Button>
                </Link>
              )}
              {/* Enrolling, while the semester takes enrolments. */}
              {s.open && toEnrol.length > 0 && (
                <div role="group" aria-label={t("courseEnrol")} className="mt-3 p-3 rounded-lg bg-gray-50 border border-gray-200">
                  <p className="m-0 mb-2 text-sm font-semibold">{t("courseEnrolWho")}</p>
                  {toEnrol.map((m) => (
                    <label key={m.memberId} className="flex items-center gap-2 mb-1 cursor-pointer text-sm">
                      <input type="checkbox" className="w-4 h-4 accent-brand-green" checked={picked.has(m.memberId)} onChange={() => toggle(s._id, m.memberId)} />
                      <span>{m.name}{m.self ? ` (${t("courseYou")})` : ""}</span>
                    </label>
                  ))}
                  <p className="m-0 mt-1 mb-2 text-xs text-gray-600">{t(s.price ? "courseEnrolHintFee" : "courseEnrolHintFree")}</p>
                  <Button type="button" disabled={busy || picked.size === 0}
                    onClick={async () => { if (await run(() => onEnrol(s._id, [...picked]))) setChosen((c) => ({ ...c, [s._id]: new Set() })); }}>
                    {t("courseEnrol")}
                  </Button>
                </div>
              )}
              {canManage && editing?._id === s._id && (
                <button type="button" disabled={busy} className="mt-2 bg-transparent border-none p-0 text-sm text-red-700 underline cursor-pointer"
                  onClick={async () => { if (await run(() => onRemove(s._id))) setEditing(null); }}>
                  {t("courseSemesterRemove")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {error && !editing && <p role="alert" className="m-0 mt-2 text-sm text-red-600">{error}</p>}
    </Card>
  );
};

CourseSemesters.propTypes = {
  courseId: PropTypes.string.isRequired,
  data: PropTypes.shape({ semesters: PropTypes.array, canManage: PropTypes.bool, storeItems: PropTypes.array }),
  onEnrol: PropTypes.func.isRequired,
  onUnenrol: PropTypes.func.isRequired,
  onSave: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
};

export default CourseSemesters;

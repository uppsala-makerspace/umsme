import React, { useState } from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { localized } from "/imports/common/lib/groupRules";
import { StatePill } from "./RegistrationBox";
import Card from "./Card";
import Button from "../../../components/Button";

const pillButton = "text-xs rounded-full py-1 px-3 border bg-white cursor-pointer";

/**
 * Adding one who came without a seat: a search by membership number (or name,
 * `byName`, for board and admin), and the members found, each to add.
 */
const AddAttendee = ({ byName, busy, onFind, onAdd }) => {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState(null);
  const search = async (e) => {
    e.preventDefault();
    if (!query.trim()) return;
    setFound(await onFind(query.trim()));
  };
  const add = async (memberId) => {
    await onAdd(memberId);
    setFound(null);
    setQuery("");
  };
  return (
    <div className="mt-3 pt-3 border-t border-gray-100">
      <form onSubmit={search} className="flex gap-2">
        <input
          aria-label={t("participantsAddSearch")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          inputMode={byName ? "text" : "numeric"}
          placeholder={t(byName ? "participantsAddByNumberOrName" : "participantsAddByNumber")}
          className="flex-1 min-w-0 bg-white border border-gray-300 rounded py-1.5 px-2 text-sm"
        />
        <button type="submit" disabled={busy} className={`${pillButton} border-brand-green text-brand-green`}>
          {t("participantsAddSearch")}
        </button>
      </form>
      {found && found.length === 0 && <p className="m-0 mt-2 text-sm text-gray-500">{t("participantsAddNone")}</p>}
      {found && found.length > 0 && (
        <ul className="list-none p-0 m-0 mt-2">
          {found.map((m) => (
            <li key={m._id} className="flex items-center gap-2 py-1">
              <span className="flex-1 min-w-0 text-sm">{m.name} <span className="text-gray-500">#{m.mid}</span></span>
              <button type="button" disabled={busy} onClick={() => add(m._id)} className={`${pillButton} border-brand-green text-brand-green`}>
                {t("participantsAddCame")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

AddAttendee.propTypes = {
  byName: PropTypes.bool,
  busy: PropTypes.bool,
  onFind: PropTypes.func.isRequired,
  onAdd: PropTypes.func.isRequired,
};

/**
 * The event's participants, for those who keep it: who has a seat or queues,
 * and all through its day, who came,
 * with a button each, a search to add one who came without a seat, and one to
 * close it (confirmed in place, saying how many not marked become no-shows). Once no
 * longer recorded, closed or its day over (`attendance.reopenable`), it may be
 * opened again to correct it, until closed again. With a certificate the event
 * gives (`certificate`), who holds it or has asked for it, and for a host who
 * may certify it a way to the request through which they certify or comment
 * (and back to `returnTo`); and a warning when none of the hosts may.
 * Who has paid for it in the web shop is marked; those who paid without
 * signing up (`otherPayers`) follow below the list.
 */
const ParticipantList = ({
  participants, otherPayers = [], attendance, takesRegistrations = true, busy, onAttended, onClose, onReopen,
  certificate = null, returnTo = null, onCertify, onFindMembers, onAddAttendee,
}) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  // Closing is confirmed in place, saying how many not marked become no-shows.
  const [confirmingClose, setConfirmingClose] = useState(false);
  if (!participants) return null;
  const recording = attendance?.open;
  const unmarked = participants.filter((p) => ["approved", "checkedIn"].includes(p.state)).length;
  // Below the name: the certificate held (green), or a request commented on
  // and not confirmed (red: not passed yet), linked for a host who may certify it to the request, where
  // they comment or certify as on any; else, to one who came, a button to the
  // request through which they certify or comment (made if there is none). A
  // request of one not marked as come is linked, or said.
  const request = (id) => `/certifier-requests/${id}${returnTo ? `?returnTo=${encodeURIComponent(returnTo)}` : ""}`;
  const certificateLine = (p) => {
    if (!certificate) return null;
    const name = localized(certificate.name, lang);
    if (p.certificate === "held" || p.certificate === "commented") {
      const held = p.certificate === "held";
      return (
        <Link to={certificate.mayCertify ? request(p.attestationId) : `/certificates/${certificate._id}`}
          className={`text-xs no-underline hover:underline ${held ? "text-green-700" : "text-red-700"}`}>
          {t(held ? "participantsCertificateLink" : "participantsCommentLink", { name })} &rarr;
        </Link>
      );
    }
    if (certificate.mayCertify && p.state === "attended") {
      return (
        <button type="button" disabled={busy} onClick={() => onCertify(p.memberId)}
          className={`${pillButton} border-green-700 text-green-800`}>
          {t("participantsCertifyOrComment")}
        </button>
      );
    }
    if (p.certificate !== "pending") return null;
    return certificate.mayCertify ? (
      <Link to={request(p.attestationId)} className="text-xs font-semibold text-red-700 no-underline hover:underline">
        {t("participantsAskedForCertificate")} &rarr;
      </Link>
    ) : <span className="text-xs text-gray-500">{t("participantsAskedForCertificate")}</span>;
  };
  // Last on the row: marking one as come, or taking it back.
  const attendanceButton = (p) => {
    if (!recording) return null;
    // `enrolled`: one of a course semester's participants, not signed up.
    if (["approved", "checkedIn", "noShow", "enrolled"].includes(p.state)) {
      return (
        <button type="button" disabled={busy} onClick={() => onAttended(p.memberId, true)}
          className={`${pillButton} border-brand-green text-brand-green`}>
          {t("participantsCame")}
        </button>
      );
    }
    if (p.state === "attended") {
      return (
        <button type="button" disabled={busy} onClick={() => onAttended(p.memberId, false)}
          className={`${pillButton} border-gray-300 text-gray-600`}>
          {t("participantsUndo")}
        </button>
      );
    }
    return null;
  };
  return (
    <Card
      title={attendance?.course?.semester
        ? t("participantsOfSemester", { semester: localized(attendance.course.semester.name, lang) })
        : t("participants")} kind="event"
      actions={(attendance?.reopenable || attendance?.closable) && (
        <span className="flex gap-3">
          {attendance.reopenable && (
            <button type="button" disabled={busy} onClick={onReopen}
              className="bg-transparent border-none p-0 text-sm font-semibold text-brand-green cursor-pointer">
              {t("participantsReopenAttendance")}
            </button>
          )}
          {attendance.closable && (
            <button type="button" disabled={busy || confirmingClose} onClick={() => setConfirmingClose(true)}
              className="bg-transparent border-none p-0 text-sm font-semibold text-brand-green cursor-pointer">
              {t("participantsCloseAttendance")}
            </button>
          )}
        </span>
      )}
    >
      {confirmingClose && attendance?.closable && (
        <div className="mb-3 p-3 rounded-lg bg-yellow-50 border border-yellow-300 text-yellow-900" role="group" aria-label={t("participantsCloseAttendance")}>
          <p className="m-0 mb-2 text-sm">
            {unmarked ? t("participantsCloseConfirm", { count: unmarked }) : t("participantsCloseConfirmNone")}
          </p>
          <div className="flex gap-3">
            <Button type="button" variant="danger" disabled={busy}
              onClick={async () => { await onClose(); setConfirmingClose(false); }}>
              {t("participantsCloseAttendance")}
            </Button>
            <Button type="button" variant="secondary" disabled={busy} onClick={() => setConfirmingClose(false)}>
              {t("cancel")}
            </Button>
          </div>
        </div>
      )}
      {attendance?.closed && <p className="m-0 mb-2 text-sm text-gray-500">{t("participantsAttendanceClosed")}</p>}
      {certificate?.noCertifierHost && (
        <p className="m-0 mb-2 text-sm rounded bg-amber-50 border border-amber-200 text-amber-900 p-2">{t("participantsNoCertifierHost")}</p>
      )}
      {participants.length === 0 ? (
        <p className="text-gray-500 m-0">{t(takesRegistrations ? "participantsNone" : "participantsNoRegistration")}</p>
      ) : (
        <ul className="list-none p-0 m-0">
          {participants.map((p) => {
            const below = certificateLine(p);
            const button = attendanceButton(p);
            return (
              <li key={p.memberId} className="py-2 border-b border-gray-100">
                <div className="flex items-center gap-2">
                  <span className="flex-1 min-w-0">{p.name}</span>
                  {p.paid && (
                    <span className="text-xs font-semibold rounded-full py-0.5 px-2 bg-green-100 text-green-800">{t("participantPaid")}</span>
                  )}
                  <StatePill state={p.state} />
                </div>
                {p.info && <span className="block text-xs text-gray-500">{p.info}</span>}
                {(below || button) && (
                  <div className="flex items-center gap-2 mt-1">
                    <div className="flex-1 min-w-0 flex flex-wrap items-center gap-2">{below}</div>
                    {button}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {otherPayers?.length > 0 && (
        <div className="mt-3 pt-3 border-t border-gray-100">
          <h4 className="m-0 mb-1 text-sm font-semibold text-gray-700">{t(takesRegistrations ? "participantsOtherPayers" : "participantsPayers")}</h4>
          <ul className="list-none p-0 m-0">
            {otherPayers.map((p, i) => (
              <li key={i} className="py-1 text-sm">
                <span className="flex items-center gap-2">
                  <span className="flex-1 min-w-0">{p.name}</span>
                  <span className="text-xs font-semibold rounded-full py-0.5 px-2 bg-green-100 text-green-800">{t("participantPaid")}</span>
                </span>
                {p.comment && <span className="block text-xs text-gray-500">{p.comment}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
      {/* At an event of a course its participants are the semester's: none is added. */}
      {recording && onFindMembers && !attendance?.course && (
        <AddAttendee byName={!!attendance.searchByName} busy={busy} onFind={onFindMembers} onAdd={onAddAttendee} />
      )}
      {recording && <p className="m-0 mt-2 text-xs text-gray-500">{t("participantsHint")}</p>}
    </Card>
  );
};

ParticipantList.propTypes = {
  // Without registration nobody signs up, which is said rather than "nobody yet".
  takesRegistrations: PropTypes.bool,
  participants: PropTypes.array,
  otherPayers: PropTypes.arrayOf(PropTypes.shape({ name: PropTypes.string, amount: PropTypes.number, comment: PropTypes.string })),
  attendance: PropTypes.object,
  busy: PropTypes.bool,
  onAttended: PropTypes.func,
  onClose: PropTypes.func,
  onReopen: PropTypes.func,
  certificate: PropTypes.shape({ _id: PropTypes.string, name: PropTypes.object, mayCertify: PropTypes.bool, noCertifierHost: PropTypes.bool }),
  returnTo: PropTypes.string,
  onCertify: PropTypes.func,
  onFindMembers: PropTypes.func,
  onAddAttendee: PropTypes.func,
};

export default ParticipantList;

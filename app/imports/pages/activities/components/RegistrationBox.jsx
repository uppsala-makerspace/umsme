import React, { useState } from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import Button from "../../../components/Button";
import { localized } from "/imports/common/lib/groupRules";
import { eventWhen } from "./format";
import Card from "./Card";

// Red while one has a seat at an event to come, to stand out (as the red
// counts of what waits on the reader); green once one has been.
const STATE_TONES = {
  approved: "bg-red-600 text-white",
  checkedIn: "bg-red-600 text-white",
  attended: "bg-green-100 text-green-800",
  queued: "bg-amber-100 text-amber-800",
  enrolled: "bg-teal-50 text-teal-800",
};

/** A member's registration state as a small pill. */
export const StatePill = ({ state }) => {
  const { t } = useTranslation();
  if (!state) return null;
  return (
    <span className={`inline-block text-xs font-semibold rounded-full py-0.5 px-2 ${STATE_TONES[state] || "bg-gray-100 text-gray-600"}`}>
      {t(`registrationState_${state}`)}
    </span>
  );
};

const at = (date, lang) => eventWhen({ start: date, end: date }, lang).replace(/–.*$/, "");

/**
 * Signing up for an event: the seats left and the queue, one's own
 * registration, and what one may do: sign up (with the information asked
 * for), take a free seat from the queue, check in, withdraw.
 */
const RegistrationBox = ({ registration, busy, error, onRegister, onWithdraw, onTakeSeat, onCheckIn, onRegisterFor, onWithdrawFor }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  const [info, setInfo] = useState("");
  if (!registration) return null;
  const { mine, seats, seatsLeft, queued, open } = registration;
  const pending = mine && ["approved", "checkedIn", "queued"].includes(mine.state);
  const full = seatsLeft === 0;
  const certificateMissing = !!registration.certificate && !registration.certificate.held;
  const labMissing = !!registration.lab && !registration.lab.held;
  // At an event of a course, only the semester's participants sign up.
  const course = registration.course || null;
  const notEnrolled = !!course && !course.enrolled;
  const blocked = certificateMissing || labMissing || registration.member === false || !!registration.registerAgainAt || notEnrolled;
  return (
    <Card
      title={t(registration.required ? "registrationRequired" : "registrationOptional")} kind="event"
      actions={mine && <StatePill state={mine.state} />}
    >
      {/* Optional: say so, so that nobody stays away for not having registered. */}
      {!registration.required && <p className="m-0 mb-2 text-sm">{t("registrationOptionalInfo")}</p>}
      {/* Over: no seats to offer; that registration has closed is said below. */}
      {!registration.ended && (
        <p className="m-0 mb-3 text-sm text-gray-600">
          {seats === null
            ? t("registrationNoLimit")
            : t("registrationSeatsLeft", { count: seatsLeft, seats })}
          {queued > 0 && ` · ${t("registrationQueued", { count: queued })}`}
        </p>
      )}
      {error && <p className="text-red-600 text-sm mb-3">{error}</p>}

      {mine?.state === "queued" && registration.canTakeSeat && (
        <div className="mb-3">
          <p className="m-0 mb-2 text-sm">{t("registrationSeatFree")}</p>
          <Button disabled={busy} onClick={onTakeSeat}>{t("registrationTakeSeat")}</Button>
        </div>
      )}
      {registration.canCheckIn && (
        <div className="mb-3">
          <p className="m-0 mb-2 text-sm">{t("registrationCheckInNow", { deadline: at(registration.checkIn.closes, lang) })}</p>
          <Button disabled={busy} onClick={onCheckIn}>{t("registrationCheckIn")}</Button>
        </div>
      )}
      {mine?.state === "approved" && registration.checkIn && !registration.canCheckIn && new Date(registration.checkIn.opens) > new Date() && (
        <p className="m-0 mb-3 text-sm text-gray-600">
          {t("registrationCheckInLater", { opens: at(registration.checkIn.opens, lang), closes: at(registration.checkIn.closes, lang) })}
        </p>
      )}

      {!pending && open && (
        full && !registration.queueAllowed ? (
          <p className="m-0 text-sm font-semibold">{t("registrationFull")}</p>
        ) : (
          <form onSubmit={(e) => { e.preventDefault(); onRegister(info); }}>
            {/* Why one may not sign up, above the greyed-out button. */}
            {notEnrolled && (
              <p className="m-0 mb-3 text-sm">
                {t("registrationCourseOnly")}{" "}
                <Link to={`/workshops/${course._id}`} className="text-brand-green font-semibold no-underline hover:underline">
                  {t("registrationCourseSemesters")}
                </Link>
              </p>
            )}
            {certificateMissing && (
              <p className="m-0 mb-3 text-sm">
                {t("registrationLacksCertificate")}{" "}
                <Link to={`/certificates/${registration.certificate._id}`} className="text-brand-green font-semibold no-underline hover:underline">
                  {localized(registration.certificate.name, lang)}
                </Link>
              </p>
            )}
            {labMissing && <p className="m-0 mb-3 text-sm">{t("registrationLacksLab")}</p>}
            {registration.registerAgainAt && (
              <p className="m-0 mb-3 text-sm">{t("registrationAgainLater", { at: at(registration.registerAgainAt, lang) })}</p>
            )}
            {!registration.member && (
              <p className="m-0 mb-3 text-sm">{t(`registrationNotMember_${registration.notMemberReason}`)}</p>
            )}
            {registration.infoRequired && !blocked && (
              <label className="block mb-3">
                <span className="block mb-1 text-sm font-bold">{t("registrationInfo")}</span>
                <textarea
                  rows={2} required value={info} onChange={(e) => setInfo(e.target.value)}
                  placeholder={registration.infoPlaceholder}
                  className="bg-surface border border-black rounded py-2 px-3 text-base font-mono w-full box-border"
                />
              </label>
            )}
            <Button type="submit" disabled={busy || blocked}>
              {t(full ? "registrationJoinQueue" : registration.required ? "registrationSignUp" : "registrationImComing")}
            </Button>
          </form>
        )
      )}
      {!pending && !open && !mine && <p className="m-0 text-sm text-gray-500">{t("registrationClosed")}</p>}
      {registration.canWithdraw && (
        <button type="button" disabled={busy} onClick={onWithdraw}
          className="mt-3 bg-transparent border-none p-0 text-sm text-red-700 underline cursor-pointer">
          {t(mine.state === "queued" ? "registrationLeaveQueue" : "registrationWithdraw")}
        </button>
      )}
      {/* The payer of a family signs up its members enrolled in the semester:
          children who do not log in themselves. */}
      {course?.family?.length > 0 && (
        <div className="mt-4 pt-3 border-t border-gray-100">
          <h4 className="m-0 mb-1 text-sm font-semibold text-gray-700">{t("registrationFamily")}</h4>
          <ul className="list-none p-0 m-0">
            {course.family.map((f) => (
              <li key={f.memberId} className="flex items-center gap-2 py-1">
                <span className="flex-1 min-w-0">{f.name}</span>
                {f.mine && <StatePill state={f.mine.state} />}
                {!f.mine && open && !(full && !registration.queueAllowed) && (
                  <button type="button" disabled={busy} onClick={() => onRegisterFor(f.memberId)}
                    className="text-xs rounded-full py-1 px-3 border bg-white cursor-pointer border-brand-green text-brand-green">
                    {t(full ? "registrationJoinQueue" : "registrationSignUp")}
                  </button>
                )}
                {f.canWithdraw && (
                  <button type="button" disabled={busy} onClick={() => onWithdrawFor(f.memberId)}
                    className="bg-transparent border-none p-0 text-xs text-red-700 underline cursor-pointer">
                    {t("registrationWithdraw")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
};

RegistrationBox.propTypes = {
  registration: PropTypes.object,
  busy: PropTypes.bool,
  error: PropTypes.string,
  onRegister: PropTypes.func,
  onWithdraw: PropTypes.func,
  onTakeSeat: PropTypes.func,
  onCheckIn: PropTypes.func,
  /** At an event of a course: sign up, or withdraw, a member of one's family (memberId). */
  onRegisterFor: PropTypes.func,
  onWithdrawFor: PropTypes.func,
};

export default RegistrationBox;

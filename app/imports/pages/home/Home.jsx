import React from "react";
import { useTranslation } from "react-i18next";
import { Link } from 'react-router-dom';
import {
  MagnifyingGlassIcon,
  DocumentTextIcon,
  BookOpenIcon,
  UserGroupIcon,
  ShoppingBagIcon,
  SparklesIcon,
} from "@heroicons/react/24/outline";
import Button from "../../components/Button";
import InfoCard from "../../components/InfoCard";
import Loader from "../../components/Loader";
import Logo from "../../components/Logo";
import MainContent from "../../components/MainContent";
import { daysBetween } from "/imports/common/lib/dateUtils";

/**
 * The cards for a member without an active membership, side by side: the
 * activities and the web shop, open to them too.
 */
const OpenCards = ({ activityCount }) => {
  const { t } = useTranslation();
  return (
    <section className="mt-6 mb-2 grid grid-cols-2 gap-3">
      <InfoCard
        to="/activities"
        Icon={SparklesIcon}
        title={t("activities")}
        subtitle={activityCount > 0 ? t("activitiesCountSubtitle", { count: activityCount }) : undefined}
      />
      <InfoCard to="/store" Icon={ShoppingBagIcon} title={t("store")} />
    </section>
  );
};

/**
 * Home view shows current status of a signed in user. Five situations may occur:
 * 1. Email not verified - user needs to verify their email first
 * 2. No memberName indicating that the user should provide a member profile (the member object)
 * 3. Pending family invite - user needs to accept or decline
 * 4. The member has no active membership: the activities and the web shop as cards below the button
 * 5. The member has an active membership
 *
 * @param {string} memberName a name or an empty string
 * @param {object} memberStatus information about active membership etc.
 * @param {boolean} verified whether the user's email is verified
 * @param {object} invite pending family invite (if any)
 * @param {function} onAcceptInvite callback to accept family invite
 * @param {function} onDeclineInvite callback to decline family invite
 * @param {Date|null} liabilityDate date of approved liability (null if not approved)
 * @param {number} groupsToApprove join requests waiting for the member's approval, red on the Groups card
 * @param {boolean} liabilityOutdated whether the approved liability is outdated
 * @returns {React.JSX.Element}
 */
export default ({ loading, memberName, memberStatus, verified, invite, onAcceptInvite, onDeclineInvite, liabilityDate, liabilityOutdated, isFamily, registered, excluded, expensesAllowed, hasNewMessages, messageCount, announcementCount, latestMessageDate, latestAnnouncementDate, hasNewMessage, hasNewAnnouncement, groupCount, myGroupCount, groupsToApprove, activityCount, expensesToApprove }) => {
  const { t, i18n } = useTranslation();

  if (loading) {
    return <MainContent>
      <Logo />
      <Loader />
    </MainContent>;
  }

  if (excluded) {
    const name = memberName?.split(" ")[0];
    return <MainContent>
      <Logo />
      <h3 className="text-center">{name ? `${t("welcome")} ${name}!` : `${t("welcome")}!`}</h3>
      <p className="flex flex-col items-center text-center mt-5 mb-4">{t("membershipSuspended")}</p>
      <p className="flex flex-col items-center text-center mt-2 mb-4 text-sm text-gray-600">{t("suspendedContactBoard")}</p>
    </MainContent>;
  }

  let daysLeftOfLab = null;
  if (memberStatus && (memberStatus.labEnd || memberStatus.memberEnd)) {
    const endDate = memberStatus.labEnd || memberStatus.memberEnd;
    daysLeftOfLab = daysBetween(new Date(), endDate);
  }
  const timeToRenew = typeof daysLeftOfLab === "number" &&
    daysLeftOfLab >= 0 && daysLeftOfLab < 14;

  const name = memberName?.split(" ")[0];
  const activeMembership = memberStatus && memberStatus.memberEnd >= new Date();

  if (!verified) {
    return <MainContent>
      <Logo />
      <h3 className="text-center">{t("welcome")}!</h3>
      <p className="flex flex-col items-center text-center mt-5 mb-4">{t("emailNotVerifiedText1")}</p>
      <p className="flex flex-col items-center text-center mt-5 mb-4">{t("emailNotVerifiedText2")}</p>
      <Link to="/waitforemailverification" className="w-full block no-underline text-center">
        <Button fullWidth>{t("verifyEmailButton")}</Button>
      </Link>
    </MainContent>;
  }

  // A pending family invitation, before the profile: one added to a family by
  // name (invite.memberName) becomes that member by saying yes.
  if (invite) {
    return <MainContent>
      <Logo />
      <h3 className="text-center">{t("welcome")}{name ? ` ${name}` : ""}!</h3>
      <p className="flex flex-col items-center text-center mt-5 mb-4">
        {invite.memberName
          ? t("familyAddedText", { payer: invite.payerName || "", name: invite.memberName })
          : t("familyInviteFrom", { payer: invite.payerName || "" })}
      </p>
      <div className="flex flex-col gap-3">
        <Button fullWidth onClick={onAcceptInvite}>
          {t(invite.memberName ? "familyAddedYes" : "acceptInvite")}
        </Button>
        <Button variant="secondary" fullWidth onClick={onDeclineInvite}>
          {t(invite.memberName ? "familyAddedNo" : "declineInvite")}
        </Button>
      </div>
    </MainContent>;
  }

  if (memberName === '') {
    return <MainContent>
      <Logo />
      <h3 className="text-center">{t("welcome")}!</h3>
      <p className="flex flex-col items-center text-center mt-5 mb-4">{t("noNameText1")}</p>
      <p className="flex flex-col items-center text-center mt-5 mb-4">{t("noNameText2")}</p>
      <Link to="/profile" className="w-full block no-underline text-center">
        <Button fullWidth>{t("addNameButton")}</Button>
      </Link>
    </MainContent>;
  }


  if (activeMembership) {
    const liabilityNeedsAttention = !liabilityDate || liabilityOutdated;

    return <MainContent>
      <Logo />
      <h3 className="text-center">{t("greeting2")} {name}!</h3>
      <section className="mt-4 mb-2 grid grid-cols-2 gap-3">
        <InfoCard
          to="/activities"
          Icon={SparklesIcon}
          title={t("activities")}
          subtitle={activityCount > 0 ? t("activitiesCountSubtitle", { count: activityCount }) : undefined}
        />
        <InfoCard
          to="/groups"
          Icon={UserGroupIcon}
          title={t("groups")}
          subtitle={
            groupCount > 0
              ? t("groupsCountSubtitle", { count: groupCount })
              : undefined
          }
          badge={myGroupCount}
          alert={groupsToApprove}
          alertLabel={t("groupRequestsToApprove", { n: groupsToApprove })}
        />
        <InfoCard to="/tool" Icon={MagnifyingGlassIcon} title={t("viewTools")} />
        <InfoCard
          to={expensesToApprove > 0 ? "/expenses?tab=approve" : "/expenses"}
          Icon={DocumentTextIcon}
          title={t("expenses")}
          disabled={!expensesAllowed}
          badge={expensesAllowed ? expensesToApprove : 0}
          badgeTone="red"
        />
        <InfoCard to="/store" Icon={ShoppingBagIcon} title={t("store")} />
        <InfoCard
          href="https://tutorial.uppsalamakerspace.se"
          Icon={BookOpenIcon}
          title={t("tutorials")}
        />
      </section>
      {(messageCount > 0 || announcementCount > 0) && (
        <Link
          to="/messages"
          className={`block mt-4 mb-2 px-4 py-3 rounded-lg no-underline text-inherit border ${hasNewMessages ? "border-brand-green bg-green-50" : "border-gray-200 bg-gray-50"} hover:shadow-sm`}
        >
          <div className="flex items-center justify-between mb-2">
            <span className="flex items-center gap-2 font-medium">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                fill="none"
                viewBox="0 0 24 24"
                strokeWidth={1.5}
                stroke="currentColor"
                className="w-5 h-5 flex-shrink-0"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21.75 6.75v10.5a2.25 2.25 0 0 1-2.25 2.25h-15a2.25 2.25 0 0 1-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25m19.5 0v.243a2.25 2.25 0 0 1-1.07 1.916l-7.5 4.615a2.25 2.25 0 0 1-2.36 0L3.32 8.91a2.25 2.25 0 0 1-1.07-1.916V6.75"
                />
              </svg>
              {t("viewMessages")}
            </span>
            {hasNewMessages && (
              <span className="text-xs font-bold uppercase px-2 py-0.5 rounded bg-brand-green text-white">
                {t("newIndicator")}
              </span>
            )}
          </div>
          <div className="flex flex-col gap-1 text-sm">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                {hasNewAnnouncement && (
                  <span className="inline-block w-2 h-2 rounded-full bg-brand-green flex-shrink-0"></span>
                )}
                <span className="text-gray-700">{t("tagAnnouncements")} ({announcementCount})</span>
              </span>
              {latestAnnouncementDate && (
                <span className="text-xs text-gray-500">
                  {new Date(latestAnnouncementDate).toLocaleDateString(i18n.language === "sv" ? "sv-SE" : "en-US")}
                </span>
              )}
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                {hasNewMessage && (
                  <span className="inline-block w-2 h-2 rounded-full bg-brand-green flex-shrink-0"></span>
                )}
                <span className="text-gray-700">{t("tagPrivateMessages")} ({messageCount})</span>
              </span>
              {latestMessageDate && (
                <span className="text-xs text-gray-500">
                  {new Date(latestMessageDate).toLocaleDateString(i18n.language === "sv" ? "sv-SE" : "en-US")}
                </span>
              )}
            </div>
          </div>
        </Link>
      )}
      {!registered && (
        <p className="flex flex-col items-center text-center mt-5 mb-4">{t("notRegisteredText")}</p>
      )}
      {timeToRenew && (
        <div>
          <p className="flex flex-col items-center text-center mt-5 mb-4">
            {t("AlertEndDate")}
            {daysLeftOfLab} {t("days")}
          </p>
          {isFamily ? (
            <p className="flex flex-col items-center text-center mb-4 text-gray-600">
              {t("familyRenewalWarning")}
            </p>
          ) : (
            <Link to="/membership" className="w-full block no-underline text-center">
              <Button fullWidth>{t("RenewMembership")}</Button>
            </Link>
          )}
        </div>
      )}
      {liabilityNeedsAttention && (
        <>
          <p className="flex flex-col items-center text-center mt-5 mb-4">
            {liabilityOutdated ? t("homeLiabilityOutdated") : t("homeLiabilityNotApproved")}
          </p>
          <Link to="/liability" className="w-full block no-underline text-center">
            <Button fullWidth>{t("homeLiabilityButton")}</Button>
          </Link>
        </>
      )}
    </MainContent>;
  } else if (daysLeftOfLab < 0) {
    return <MainContent>
      <Logo />
      <h3 className="text-center">{t("welcome")} {name}!</h3>
      <p className="flex flex-col items-center text-center mt-5 mb-4">{t("expiredMembershipText1")}</p>
      <p className="flex flex-col items-center text-center mt-5 mb-4">{t("expiredMembershipText2")}</p>
      <Link to="/payment" className="w-full block no-underline text-center">
        <Button fullWidth>{t("renewMembership")}</Button>
      </Link>
      <OpenCards activityCount={activityCount} />
    </MainContent>;
  } else {
    return <MainContent>
      <Logo />
      <h3 className="text-center">{t("welcome")} {name}!</h3>
      <p className="flex flex-col items-center text-center mt-5 mb-4">{t("noMembershiptext1")}</p>
      <p className="flex flex-col items-center text-center mt-5 mb-4">{t("noMembershiptext2")}</p>
      <Link to="/payment" className="w-full block no-underline text-center">
        <Button fullWidth>{t("getMembership")}</Button>
      </Link>
      <OpenCards activityCount={activityCount} />
    </MainContent>;
  }
};
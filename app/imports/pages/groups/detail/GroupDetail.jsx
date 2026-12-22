import React, { useState } from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  HashtagIcon,
  WrenchScrewdriverIcon,
  BookOpenIcon,
  ClipboardDocumentListIcon,
  UserPlusIcon,
  NoSymbolIcon,
} from "@heroicons/react/24/outline";
import MainContent from "../../../components/MainContent";
import Loader from "../../../components/Loader";
import Markdown from "../../../components/Markdown";
import InfoCard from "../../../components/InfoCard";
import GroupTypeTag from "../../../components/GroupTypeTag";
import SpaceMapSection from "../../../components/SpaceMapSection";
import { localized } from "/imports/common/lib/groupRules";
import { getSlackChannelUrl } from "/imports/utils/slack";
import ActivityLinks from "../../activities/components/ActivityLinks";

const GroupDetail = ({
  loading,
  error,
  actionError,
  data,
  slackTeam,
  slackChannelIds,
  onJoin,
  onLeave,
  onApprove,
  onReject,
  onLookupMember,
  onAddMember,
  onRemoveMember,
  // Its section Att göra (pages/todo/section), under its activities.
  todo = null,
}) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  // The number being typed, and the member it resolved to — the dialog opens
  // only once a lookup has produced a name to confirm.
  const [memberNumber, setMemberNumber] = useState("");
  const [candidate, setCandidate] = useState(null);
  const [lookupError, setLookupError] = useState(null);
  const [busy, setBusy] = useState(false);
  // The member the responsible is about to remove, held until they confirm.
  const [removeCandidate, setRemoveCandidate] = useState(null);

  // The server speaks English error codes; the member reading the screen does
  // not. Falls back to the server's reason for anything unmapped.
  const ADD_MEMBER_ERRORS = {
    "not-found": "memberNumberNotFound",
    "not-active-member": "memberNotActiveGeneric",
    "already-member": "memberAlreadyInGroupGeneric",
    "not-authorized": "notAuthorizedToAdd",
  };
  const addMemberError = (err) => {
    const key = ADD_MEMBER_ERRORS[err?.error];
    return key ? t(key) : err?.reason || err?.message;
  };

  if (loading) {
    return (
      <MainContent>
        <Loader />
      </MainContent>
    );
  }

  if (error || !data?.group) {
    return (
      <MainContent>
        <p className="text-center text-red-600 p-8">{error || t("noGroups")}</p>
      </MainContent>
    );
  }

  const {
    group,
    members,
    responsibleName,
    parentGroup,
    childGroups,
    relatedGroups = [],
    workshop,
    canSeeMembers,
    canRemoveMembers = false,
    canJoin,
    canApprove,
    pendingRequests,
    expenseAccounts = [],
    activities = [],
    canCreateActivity = false,
    mapView,
  } = data;

  const slackUrl = group.slackChannel
    ? getSlackChannelUrl(group.slackChannel, slackTeam, slackChannelIds)
    : undefined;

  const joinLabel = group.joinPolicy === "open" ? t("joinGroup") : t("requestJoinGroup");
  const closedToRequests = group.myState === null && group.canRequestToJoin === false;

  return (
    <MainContent>

      {group.imageUrl && (
        <img
          src={group.imageUrl}
          alt={localized(group.name, lang)}
          className="w-full max-h-64 object-cover rounded-lg mb-4"
        />
      )}

      <div className="flex items-center justify-between gap-3 mb-1">
        <h2 className="text-2xl m-0">{localized(group.name, lang)}</h2>
        {group.myCanEdit && (
          <Link
            to={`/groups/${group._id}/edit`}
            className="flex-shrink-0 text-sm font-semibold text-brand-green no-underline hover:underline"
          >
            {t("edit")}
          </Link>
        )}
      </div>
      {/* The same tag the groups list uses, so a type keeps its colour when
          you click into it. */}
      <p className="flex flex-wrap items-center gap-x-1 text-sm text-gray-500 mt-0 mb-4">
        <GroupTypeTag type={group.type} />
        {/* No manual spaces here: in a flex row whitespace-only children are
            dropped, so gap-x-1 does the spacing. */}
        {parentGroup && (
          <>
            <span>·</span>
            <span>{t("partOfGroup")}</span>
            <Link to={`/groups/${parentGroup._id}`} className="text-brand-green no-underline hover:underline">
              {localized(parentGroup.name, lang)}
            </Link>
          </>
        )}
      </p>

      {localized(group.description, lang) && (
        <Markdown className="text-gray-700 mb-6" startLevel={3}>
          {localized(group.description, lang)}
        </Markdown>
      )}

      {actionError && (
        <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm">
          {actionError}
        </div>
      )}

      {/* Own membership actions. The join button is disabled without an
          active makerspace membership (the server enforces the same rule). */}
      {/* One's membership in a white box under a heading: whether the group
          looks for members or is full, whether it takes requests, and what
          one can do (join, withdraw, leave). */}
      <section className="mb-6 p-4 rounded-lg bg-white border border-gray-200">
        <h3 className="text-base font-bold mt-0 mb-3">{t("groupMembershipHeading")}</h3>
        {/* Whether the group is looking for members or full, from its limits. */}
        {group.staffing === "seeking" && (
          <p className="flex items-center gap-2 mt-0 mb-3 font-semibold text-orange-600">
            <UserPlusIcon className="w-6 h-6 flex-shrink-0" aria-hidden="true" />
            {t("groupSeeking")}
          </p>
        )}
        {group.staffing === "full" && (
          <p className="flex items-center gap-2 mt-0 mb-3 font-semibold text-gray-700">
            <NoSymbolIcon className="w-6 h-6 flex-shrink-0" aria-hidden="true" />
            {t("groupFull")}
          </p>
        )}
        {closedToRequests && (
          <p className="text-gray-600 text-sm m-0">
            {t("groupClosedToRequests")}
          </p>
        )}
        {group.myState === null && group.canRequestToJoin !== false && (
          <button
            onClick={onJoin}
            disabled={!canJoin}
            className={`w-full py-3 px-4 rounded-lg font-semibold border-none ${
              canJoin
                ? "bg-brand-green text-white cursor-pointer hover:opacity-90"
                : "bg-gray-200 text-gray-400 cursor-not-allowed"
            }`}
          >
            {joinLabel}
          </button>
        )}
        {group.myState === "pending" && (
          <div className="flex items-center justify-between p-4 rounded-lg bg-amber-50 border border-amber-200">
            <span className="text-amber-800 text-sm">{t("pendingApproval")}</span>
            <button
              onClick={onLeave}
              className="text-sm text-red-600 bg-transparent border-none cursor-pointer hover:underline"
            >
              {t("withdrawRequest")}
            </button>
          </div>
        )}
        {group.myState === "active" && !group.myIsResponsible && (
          <p className="text-gray-700 text-sm mt-0 mb-3">{t("groupYouAreMember")}</p>
        )}
        {group.myState === "active" && !group.myIsResponsible && (
          <button
            onClick={onLeave}
            className="w-full py-2 px-4 rounded-lg bg-white text-red-600 border border-red-300 cursor-pointer hover:bg-red-50"
          >
            {t("leaveGroup")}
          </button>
        )}
        {group.myIsResponsible && (
          <div className="p-3 rounded-lg bg-green-50 border border-green-200 text-green-800 text-sm">
            {t("youAreResponsible")}
          </div>
        )}
      </section>

      {/* The Workshop, Slack and Guides cards. With a map (function groups
          with an explicit space, or steering/activity groups whose connected
          workshop has spaces) they share the map-integrated section; without
          one, they stand alone in a plain grid — no empty map card. Guides are
          only for function groups (others get them via their workshop). */}
      {(() => {
        const showGuides =
          group.type === "function" && group.guidesUrl;
        const hasRules = !!localized(group.rules, lang);
        const cards = (
          <>
            {workshop && (
              <InfoCard
                to={`/workshops/${workshop._id}`}
                Icon={WrenchScrewdriverIcon}
                title={t(workshop.kind === "course" ? "course" : workshop.kind === "areaOfInterest" ? "areaOfInterest" : "workshop")}
                subtitle={localized(workshop.name, lang)}
              />
            )}
            {group.slackChannel && (
              <InfoCard
                href={slackUrl}
                Icon={HashtagIcon}
                title={t("slackChannel")}
                subtitle={`#${group.slackChannel}`}
              />
            )}
            {hasRules && (
              <InfoCard
                to={`/groups/${group._id}/rules`}
                Icon={ClipboardDocumentListIcon}
                title={t("rules")}
              />
            )}
            {showGuides && (
              <InfoCard href={group.guidesUrl} Icon={BookOpenIcon} title={t("tutorials")} />
            )}
          </>
        );
        if (mapView) {
          return <SpaceMapSection mapView={mapView}>{cards}</SpaceMapSection>;
        }
        if (workshop || group.slackChannel || showGuides || hasRules) {
          return <section className="mb-6 grid grid-cols-2 gap-3">{cards}</section>;
        }
        return null;
      })()}

      {/* Adding by membership number (approvers only). Same authority as
          approving a request, so it sits with them. */}
      {canApprove && (
        <section className="mb-6">
          <h3 className="text-lg mb-2 text-gray-700 border-b border-gray-200 pb-2">
            {t("addMemberToGroup")}
          </h3>
          <form
            className="flex gap-2 items-start"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!memberNumber.trim() || busy) return;
              setBusy(true);
              setLookupError(null);
              try {
                setCandidate(await onLookupMember(memberNumber.trim()));
              } catch (err) {
                setLookupError(addMemberError(err));
              } finally {
                setBusy(false);
              }
            }}
          >
            <span className="flex-1">
              <input
                type="text"
                inputMode="numeric"
                value={memberNumber}
                onChange={(event) => setMemberNumber(event.target.value)}
                placeholder={t("memberNumber")}
                aria-label={t("memberNumber")}
                className="w-full p-2 rounded-lg border border-gray-300"
              />
              <span className="block text-xs text-gray-500 mt-1">{t("memberNumberHelp")}</span>
            </span>
            <button
              type="submit"
              disabled={busy || !memberNumber.trim()}
              className="py-2 px-4 rounded-lg bg-brand-green text-white border-none cursor-pointer disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed"
            >
              {t("lookUpMember")}
            </button>
          </form>
          {lookupError && (
            <p className="mt-2 mb-0 text-sm text-red-600">{lookupError}</p>
          )}
        </section>
      )}

      {/* Confirmation: the name is shown before anything is written. */}
      {candidate && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
          onClick={() => setCandidate(null)}
        >
          <div
            className="bg-white rounded-lg max-w-sm w-full p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="text-lg font-semibold mt-0 mb-2">{t("addMemberConfirmTitle")}</h2>
            <p className="text-sm text-gray-700">
              {t("addMemberConfirmBody", {
                name: candidate.name,
                group: localized(group.name, lang),
              })}
            </p>
            {candidate.state === "active" && (
              <p className="text-sm text-red-600">
                {t("memberAlreadyInGroup", { name: candidate.name })}
              </p>
            )}
            {candidate.state === "pending" && (
              <p className="text-sm text-gray-500">
                {t("memberHasPendingRequest", { name: candidate.name })}
              </p>
            )}
            {!candidate.isActive && (
              <p className="text-sm text-red-600">
                {t("memberNotActive", { name: candidate.name })}
              </p>
            )}
            <div className="flex gap-2 justify-end mt-4">
              <button
                type="button"
                onClick={() => setCandidate(null)}
                className="py-2 px-4 rounded-lg bg-white border border-gray-300 cursor-pointer"
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                disabled={busy || candidate.state === "active" || !candidate.isActive}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onAddMember(memberNumber.trim());
                    setCandidate(null);
                    setMemberNumber("");
                    setLookupError(null);
                  } catch (err) {
                    setCandidate(null);
                    setLookupError(addMemberError(err));
                  } finally {
                    setBusy(false);
                  }
                }}
                className="py-2 px-4 rounded-lg bg-brand-green text-white border-none cursor-pointer disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed"
              >
                {t("addMemberConfirm")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Removing is destructive and irreversible from here, so the name is
          confirmed the same way adding is. */}
      {removeCandidate && (
        <div
          className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4"
          onClick={() => setRemoveCandidate(null)}
        >
          <div
            className="bg-white rounded-lg max-w-sm w-full p-4"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 className="text-lg font-semibold mt-0 mb-2">{t("removeFromGroupTitle")}</h2>
            <p className="text-sm text-gray-700">
              {t("removeFromGroupBody", {
                name: removeCandidate.name,
                group: localized(group.name, lang),
              })}
            </p>
            <div className="flex gap-2 justify-end mt-4">
              <button
                type="button"
                onClick={() => setRemoveCandidate(null)}
                className="py-2 px-4 rounded-lg bg-white border border-gray-300 cursor-pointer"
              >
                {t("cancel")}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await onRemoveMember(removeCandidate.memberId);
                    setRemoveCandidate(null);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="py-2 px-4 rounded-lg bg-red-600 text-white border-none cursor-pointer disabled:bg-gray-200 disabled:text-gray-400 disabled:cursor-not-allowed"
              >
                {t("removeFromGroup")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pending requests (approvers only) */}
      {canApprove && pendingRequests.length > 0 && (
        <section className="mb-6">
          <h3 className="text-lg mb-2 text-gray-700 border-b border-gray-200 pb-2">
            {t("pendingRequests")}
          </h3>
          <ul className="list-none p-0 m-0">
            {pendingRequests.map((req) => (
              <li
                key={req.memberId}
                className="flex justify-between items-center p-3 mb-2 rounded-lg bg-white border border-gray-200"
              >
                <span className="font-semibold">{req.name}</span>
                <span className="flex gap-3">
                  <button
                    onClick={() => onApprove(req.memberId)}
                    className="text-sm font-semibold text-brand-green bg-transparent border-none cursor-pointer hover:underline"
                  >
                    {t("approve")}
                  </button>
                  <button
                    onClick={() => onReject(req.memberId)}
                    className="text-sm text-red-600 bg-transparent border-none cursor-pointer hover:underline"
                  >
                    {t("reject")}
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Info */}
      <section className="mb-6">
        <ul className="list-none p-0 m-0 space-y-2 text-sm">
          {responsibleName && (
            <li>
              <span className="text-gray-500">{t("groupResponsible")}:</span>{" "}
              <span className="font-semibold">{responsibleName}</span>
            </li>
          )}
        </ul>
      </section>

      {/* Members: the list is only shown to active makerspace members that
          have joined the group (the server withholds the names otherwise);
          the count and the group responsible's name are public. */}
      <section className="mb-6">
        <h3 className="text-lg mb-2 text-gray-700 border-b border-gray-200 pb-2">
          {t("groupMembers")} ({group.memberCount})
        </h3>
        {!canSeeMembers ? (
          <p className="text-center text-gray-500 p-4 italic">{t("membersHidden")}</p>
        ) : members.length === 0 ? (
          <p className="text-center text-gray-500 p-4 italic">{t("noGroupMembers")}</p>
        ) : (
          <ul className="list-none p-0 m-0">
            {members.map((member) => (
              <li key={member.memberId} className="flex items-center gap-2 py-2 border-b border-gray-100">
                <span>{member.name}</span>
                {member.isResponsible && (
                  <span className="inline-block text-xs font-semibold rounded-full py-0.5 px-2 bg-green-100 text-green-800">
                    {t("groupResponsible")}
                  </span>
                )}
                {/* Not offered for the responsible, who must be reassigned
                    first, nor for yourself — leaving is your own decision. */}
                {canRemoveMembers && !member.isResponsible && !member.isSelf && (
                  <button
                    onClick={() => setRemoveCandidate(member)}
                    className="ml-auto text-sm text-red-600 bg-transparent border-none cursor-pointer hover:underline"
                  >
                    {t("removeFromGroup")}
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Responsibility subgroups */}
      {childGroups.length > 0 && (
        <section className="mb-6">
          <h3 className="text-lg mb-2 text-gray-700 border-b border-gray-200 pb-2">
            {t("groupsSectionResponsibility")}
          </h3>
          <ul className="list-none p-0 m-0">
            {childGroups.map((child) => (
              <li key={child._id} className="mb-2">
                <Link
                  to={`/groups/${child._id}`}
                  className="flex justify-between items-center p-3 rounded-lg bg-white border border-gray-200 no-underline text-inherit hover:bg-gray-50"
                >
                  <span className="font-semibold">{localized(child.name, lang)}</span>
                  <span className="text-gray-400 text-xl ml-2">&rarr;</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Related groups (mutual relation with other groups) */}
      {relatedGroups.length > 0 && (
        <section className="mb-6">
          <h3 className="text-lg mb-2 text-gray-700 border-b border-gray-200 pb-2">
            {t("relatedGroups")}
          </h3>
          <ul className="list-none p-0 m-0">
            {relatedGroups.map((related) => (
              <li key={related._id} className="mb-2">
                <Link
                  to={`/groups/${related._id}`}
                  className="flex justify-between items-center p-3 rounded-lg bg-white border border-gray-200 no-underline text-inherit hover:bg-gray-50"
                >
                  <span className="flex items-center gap-2 font-semibold">
                    {localized(related.name, lang)}
                    <GroupTypeTag type={related.type} />
                  </span>
                  <span className="text-gray-400 text-xl ml-2">&rarr;</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <ActivityLinks activities={activities} always addTo={canCreateActivity ? group._id : undefined} />

      {todo}

      {/* The group's expense accounts (members only) — each links to an
          overview of everything booked on that account. */}
      {expenseAccounts.length > 0 && (
        <section className="mb-6">
          <h3 className="text-lg mb-2 text-gray-700 border-b border-gray-200 pb-2">
            {t("groupExpenseAccounts")}
          </h3>
          <ul className="list-none p-0 m-0">
            {expenseAccounts.map((account) => (
              <li key={account._id} className="mb-2">
                <Link
                  to={`/expense-accounts/${account._id}`}
                  className="flex justify-between items-center p-3 rounded-lg bg-white border border-gray-200 no-underline text-inherit hover:bg-gray-50"
                >
                  <span className="font-semibold">{account.name}</span>
                  <span className="text-gray-400 text-xl ml-2">&rarr;</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </MainContent>
  );
};

GroupDetail.propTypes = {
  todo: PropTypes.node,
  loading: PropTypes.bool,
  error: PropTypes.string,
  actionError: PropTypes.string,
  data: PropTypes.object,
  slackTeam: PropTypes.string,
  slackChannelIds: PropTypes.object,
  onJoin: PropTypes.func,
  onLeave: PropTypes.func,
  onApprove: PropTypes.func,
  onReject: PropTypes.func,
  onLookupMember: PropTypes.func,
  onAddMember: PropTypes.func,
  onRemoveMember: PropTypes.func,
};

GroupDetail.defaultProps = {
  loading: false,
  error: null,
  actionError: null,
  data: null,
  slackTeam: undefined,
  slackChannelIds: null,
  onJoin: () => {},
  onLeave: () => {},
  onApprove: () => {},
  onReject: () => {},
  onLookupMember: () => {},
  onAddMember: () => {},
  onRemoveMember: () => {},
};

export default GroupDetail;

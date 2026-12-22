import React from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import {
  HashtagIcon,
  MagnifyingGlassIcon,
  BookOpenIcon,
  ClipboardDocumentListIcon,
} from "@heroicons/react/24/outline";
import MainContent from "../../../components/MainContent";
import Loader from "../../../components/Loader";
import Markdown from "../../../components/Markdown";
import InfoCard from "../../../components/InfoCard";
import GroupTypeTag from "../../../components/GroupTypeTag";
import SpaceMapSection from "../../../components/SpaceMapSection";
import { localized } from "/imports/common/lib/groupRules";
import { getSlackChannelUrl } from "/imports/utils/slack";
import WorkshopStatusBadge from "../components/WorkshopStatusBadge";
import AreaOfInterestTag from "../../../components/AreaOfInterestTag";
import { MembershipChip } from "../../../components/GroupCard";
import StaffingBadge from "../../../components/StaffingBadge";
import RequestsBadge from "../../../components/RequestsBadge";
import WorkshopCalendar from "../../activities/components/WorkshopCalendar";

// One group row in the "get involved" / "related groups" lists, in the same
// style as the groups list page. The responsible steering group is rendered
// highlighted with a green accent since it is the central one. All rows show
// the shared group-type tag.
const GroupRow = ({ group, highlighted }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  return (
    <li
      className={`mb-3 rounded-lg border border-gray-200 ${
        highlighted ? "border-l-4 border-l-[#5fc86f] bg-green-50" : "bg-white"
      }`}
    >
      <Link
        to={`/groups/${group._id}`}
        className="flex justify-between items-center p-4 no-underline text-inherit transition-colors hover:bg-gray-50"
      >
        <div className="flex-1">
          <span className="flex items-center gap-2 font-semibold leading-snug">
            {localized(group.name, lang)}
            <GroupTypeTag type={group.type} />
          </span>
          {/* One's own relation to the group at the bottom right, as on the groups list. */}
          <span className="flex flex-wrap items-center gap-1.5 text-xs text-gray-500 mt-0.5">
            <span>
              {group.memberCount}{" "}
              {group.memberCount === 1 ? t("memberSingular") : t("memberPlural")}
            </span>
            <StaffingBadge staffing={group.staffing} />
            <span className="ml-auto flex items-center gap-1.5">
              <RequestsBadge count={group.myRequestsToApprove} />
              <MembershipChip myState={group.myState} myIsResponsible={group.myIsResponsible} />
            </span>
          </span>
        </div>
        <span className="text-gray-400 text-xl ml-2">&rarr;</span>
      </Link>
    </li>
  );
};

// `upcomingEventsMore` in the data says there are more events to come than
// shown; `onLoadMore` fetches them, `loadingMore` while it does.
// `tab` is the calendar's or the activities' tab, changed with `onTab`.
// `semesters`, for a course: its semesters (CourseSemesters), above the calendar.
// `todo`: its section Att göra (pages/todo/section), under the calendar.
const WorkshopDetail = ({ loading, error, data, slackTeam, slackChannelIds, loadingMore, onLoadMore, tab, onTab, semesters = null, todo = null }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";

  if (loading) {
    return (
      <MainContent>
        <Loader />
      </MainContent>
    );
  }

  if (error || !data?.workshop) {
    return (
      <MainContent>
        <p className="text-center text-red-600 p-8">{error || t("noWorkshops")}</p>
      </MainContent>
    );
  }

  const {
    workshop,
    group,
    responsibilityGroups = [],
    relatedGroups = [],
    certificates,
    activities = [],
    upcomingEvents = [],
    upcomingEventsMore = false,
    mapView,
    canEdit,
    canSeeRevenue,
  } = data;
  const isAreaOfInterest = workshop.kind === "areaOfInterest";
  const isCourse = workshop.kind === "course";
  const slackUrl = workshop.slackChannel
    ? getSlackChannelUrl(workshop.slackChannel, slackTeam, slackChannelIds)
    : undefined;
  return (
    <MainContent>

      {workshop.imageUrl && (
        <img
          src={workshop.imageUrl}
          alt={localized(workshop.name, lang)}
          className="w-full max-h-64 object-cover rounded-lg mb-4"
        />
      )}

      <div className="flex items-center gap-3 mb-2">
        <h2 className="text-2xl m-0">{localized(workshop.name, lang)}</h2>
        {canEdit && (
          <Link
            to={`/workshops/${workshop._id}/edit`}
            className="flex-shrink-0 ml-auto text-sm font-semibold text-brand-green no-underline hover:underline"
          >
            {t("edit")}
          </Link>
        )}
      </div>

      {/* The status sits under the title, like the type tag on a group's page.
          The negative top margin pulls it up against the title without
          touching the title row's own mb-2, which is what spaces the title
          from whatever follows when there is no badge.
          empty:hidden rather than repeating the badge's own rule about which
          statuses render — an established workshop shows nothing, and the
          wrapper must not leave a gap behind. */}
      <div className="-mt-2 mb-2 flex flex-wrap gap-1 empty:hidden">
        {(isAreaOfInterest || isCourse) && <AreaOfInterestTag kind={isCourse ? "course" : "areaOfInterest"} />}
        <WorkshopStatusBadge status={workshop.status} />
      </div>

      {localized(workshop.description, lang) && (
        <Markdown className="text-gray-700 mb-6" startLevel={3}>
          {localized(workshop.description, lang)}
        </Markdown>
      )}

      {/* Space icons + stacked cards on the left, a mini map with the
          workshop's spaces highlighted on the right. */}
      <SpaceMapSection mapView={mapView}>
        {workshop.slackChannel && (
          <InfoCard
            href={slackUrl}
            Icon={HashtagIcon}
            title={t("slackChannel")}
            subtitle={`#${workshop.slackChannel}`}
          />
        )}
        {localized(workshop.rules, lang) && (
          <InfoCard
            to={`/workshops/${workshop._id}/rules`}
            Icon={ClipboardDocumentListIcon}
            title={t("rules")}
          />
        )}
        <InfoCard to="/tool" Icon={MagnifyingGlassIcon} title={t("viewTools")} />
        {workshop.guidesUrl && (
          <InfoCard href={workshop.guidesUrl} Icon={BookOpenIcon} title={t("tutorials")} />
        )}
      </SpaceMapSection>

      {semesters}

      <WorkshopCalendar events={upcomingEvents} activities={activities} tab={tab} onTab={onTab}
        hasMore={upcomingEventsMore} loadingMore={loadingMore} onLoadMore={onLoadMore} />

      {todo}

      {certificates.length > 0 && (
        <section className="mb-6">
          <h3 className="text-lg mb-2 text-gray-700 border-b border-gray-200 pb-2">
            {t(isCourse ? "courseCertificates" : isAreaOfInterest ? "areaOfInterestCertificates" : "workshopCertificates")}
          </h3>
          <ul className="list-none p-0 m-0">
            {certificates.map((cert) => (
              <li key={cert._id} className="mb-2">
                <Link
                  to={`/certificates/${cert._id}`}
                  className="flex justify-between items-center p-3 rounded-lg bg-white border border-gray-200 no-underline text-inherit hover:bg-gray-50"
                >
                  <span className="font-semibold">{localized(cert.name, lang)}</span>
                  <span className="text-gray-400 text-xl ml-2">&rarr;</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {group && (
        <section className="mb-6">
          <h3 className="text-lg mb-2 text-gray-700 border-b border-gray-200 pb-2">
            {t(isCourse ? "engageInCourse" : isAreaOfInterest ? "engageInAreaOfInterest" : "engageInWorkshop")}
          </h3>
          <ul className="list-none p-0 m-0">
            <GroupRow group={group} highlighted />
            {responsibilityGroups.map((subGroup) => (
              <GroupRow key={subGroup._id} group={subGroup} />
            ))}
          </ul>
        </section>
      )}

      {relatedGroups.length > 0 && (
        <section className="mb-6">
          <h3 className="text-lg mb-2 text-gray-700 border-b border-gray-200 pb-2">
            {t("relatedGroups")}
          </h3>
          <ul className="list-none p-0 m-0">
            {relatedGroups.map((relatedGroup) => (
              <GroupRow key={relatedGroup._id} group={relatedGroup} />
            ))}
          </ul>
        </section>
      )}

      {/* Administrative, so last: only for those who run the workshop, and
          only when the web shop sells something for it. */}
      {canSeeRevenue && (
        <section className="mb-6">
          <h3 className="text-lg mb-2 text-gray-700 border-b border-gray-200 pb-2">
            {t("workshopAdministration")}
          </h3>
          <ul className="list-none p-0 m-0">
            <li className="mb-2">
              <Link
                to={`/workshops/${workshop._id}/revenue`}
                className="flex justify-between items-center p-3 rounded-lg bg-white border border-gray-200 no-underline text-inherit hover:bg-gray-50"
              >
                <span className="font-semibold">{t("revenueTitle")}</span>
                <span className="text-gray-400 text-xl ml-2">&rarr;</span>
              </Link>
            </li>
          </ul>
        </section>
      )}
    </MainContent>
  );
};

WorkshopDetail.propTypes = {
  todo: PropTypes.node,
  loading: PropTypes.bool,
  error: PropTypes.string,
  data: PropTypes.object,
  slackTeam: PropTypes.string,
  slackChannelIds: PropTypes.object,
  loadingMore: PropTypes.bool,
  onLoadMore: PropTypes.func,
  tab: PropTypes.string,
  onTab: PropTypes.func,
};

WorkshopDetail.defaultProps = {
  loading: false,
  error: null,
  data: null,
  slackTeam: undefined,
  slackChannelIds: null,
  loadingMore: false,
  onLoadMore: undefined,
  tab: "calendar",
  onTab: () => {},
};

export default WorkshopDetail;

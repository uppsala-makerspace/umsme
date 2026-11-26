import React from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { localized } from "/imports/common/lib/groupRules";
import { getSlackChannelUrl } from "/imports/utils/slack";
import Card from "./Card";
import { LANGUAGE_KEYS } from "./languages";

/**
 * What there is to know about an activity or an event, as short lines:
 * group, category, the language, where, how long, the cost, who it is for, the certificate
 * it asks for and the one it gives, and whom to ask.
 */
/**
 * What taking part costs, from its web shop items (`prices`, as eventPrices
 * gives it): one price when members and others pay alike, else both.
 */
export const costText = (prices, t) => {
  const one = (price) => {
    if (!price) return t("activityFree");
    return price.chosen ? t("activityCostChosen") : t("activityCost", { cost: price.amount });
  };
  const members = prices?.members || null;
  const others = prices?.nonMembers || null;
  if (JSON.stringify(members) === JSON.stringify(others)) return one(members);
  return t("activityCostSplit", { members: one(members), others: one(others) });
};

const Facts = ({ item, kind, prices, slackTeam, slackChannelIds }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  const rows = [
    [t("activityFieldGroup"), item.groupId
      ? <Link to={`/groups/${item.groupId}`} className="text-brand-green no-underline hover:underline">{localized(item.groupName, lang)}</Link>
      : t("activityAssociation")],
    item.categoryName && [t("activityFieldCategory"), localized(item.categoryName, lang)],
    item.language && [t("activityFieldLanguage"), t(LANGUAGE_KEYS[item.language])],
    item.workshopId && [t("activityFactWorkshop"),
      <Link to={`/workshops/${item.workshopId}`} className="text-brand-green no-underline hover:underline">{localized(item.workshopName, lang)}</Link>],
    item.spaceName && [t("activityFieldSpace"), localized(item.spaceName, lang)],
    item.durationMinutes && [t("activityFactDuration"), t("activityDuration", { minutes: item.durationMinutes })],
    [t("activityFactCost"), costText(prices, t)],
    [t("activityFactWho"), item.membersOnly ? t("activityMembersOnly") : t("activityOpenToAll")],
    item.requiredCertificate && [t("activityFactCertificate"),
      <Link to={`/certificates/${item.requiredCertificate._id}`} className="text-brand-green no-underline hover:underline">
        {localized(item.requiredCertificate.name, lang) || t("activityFactCertificate")}
      </Link>],
    item.targetCertificate && [t("activityFactTargetCertificate"),
      <Link to={`/certificates/${item.targetCertificate._id}`} className="text-brand-green no-underline hover:underline">
        {localized(item.targetCertificate.name, lang) || t("activityFactTargetCertificate")}
      </Link>],
    item.slackChannel && [t("activityFieldSlack"),
      <a href={getSlackChannelUrl(item.slackChannel, slackTeam, slackChannelIds)} className="text-brand-green no-underline hover:underline">
        #{item.slackChannel.replace(/^#/, "")}
      </a>],
    item.contactEmail && [t("activityContact"),
      <a href={`mailto:${item.contactEmail}`} className="text-brand-green no-underline hover:underline">{item.contactEmail}</a>],
  ].filter(Boolean);
  return (
    <Card title={t("detailsHeading")} kind={kind}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm m-0">
        {rows.map(([label, value]) => (
          <React.Fragment key={label}>
            <dt className="text-gray-500">{label}</dt>
            <dd className="m-0">{value}</dd>
          </React.Fragment>
        ))}
      </dl>
    </Card>
  );
};

Facts.propTypes = {
  item: PropTypes.object.isRequired,
  kind: PropTypes.oneOf(["activity", "event"]).isRequired,
  prices: PropTypes.object,
  slackTeam: PropTypes.string,
  slackChannelIds: PropTypes.object,
};

export default Facts;

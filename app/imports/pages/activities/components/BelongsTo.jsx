import React from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { localized } from "/imports/common/lib/groupRules";
import Card from "./Card";

// The workshop's line, named after its kind.
const WORKSHOP_KINDS = { areaOfInterest: "areaOfInterest", course: "course" };

/**
 * What an activity or an event belongs to, as one card: an event's activity,
 * if it has one, and the workshop, area of interest or course (its own, or
 * its group's), each linked. The same wherever one came from; nothing when
 * it belongs to neither.
 */
const BelongsTo = ({ item, activity }) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  const rows = [
    activity && [t("eventFieldActivity"), `/activities/${activity._id}`, activity.name],
    item.workshopId && [t(WORKSHOP_KINDS[item.workshopKind] || "activityFactWorkshop"), `/workshops/${item.workshopId}`, item.workshopName],
  ].filter(Boolean);
  if (rows.length === 0) return null;
  return (
    <Card title={t("activityBelongsTo")} kind="activity">
      <ul className="list-none p-0 m-0 divide-y divide-gray-100">
        {rows.map(([label, to, name]) => (
          <li key={to}>
            <Link to={to} className="flex items-center gap-4 py-1.5 no-underline text-inherit">
              <span className="w-28 flex-shrink-0 text-sm text-gray-500">{label}</span>
              <span className="flex-1 font-semibold leading-snug">{localized(name, lang)}</span>
              <span className="text-gray-400 text-xl" aria-hidden="true">&rarr;</span>
            </Link>
          </li>
        ))}
      </ul>
    </Card>
  );
};

BelongsTo.propTypes = {
  item: PropTypes.shape({
    workshopId: PropTypes.string,
    workshopName: PropTypes.object,
    workshopKind: PropTypes.string,
  }).isRequired,
  activity: PropTypes.shape({ _id: PropTypes.string.isRequired, name: PropTypes.object }),
};

export default BelongsTo;

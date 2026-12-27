import React from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";

/** The number of an activity's planned events, green when there are any. */
const PlannedCount = ({ count = 0 }) => {
  const { t } = useTranslation();
  return (
    <span
      title={t("activityPlannedEvents", { count })}
      aria-label={t("activityPlannedEvents", { count })}
      className={`min-w-6 h-6 px-2 rounded-full text-xs font-semibold flex items-center justify-center ${
        count ? "bg-green-100 text-green-800" : "bg-gray-100 text-gray-500"
      }`}
    >
      {count}
    </span>
  );
};

PlannedCount.propTypes = { count: PropTypes.number };

export default PlannedCount;

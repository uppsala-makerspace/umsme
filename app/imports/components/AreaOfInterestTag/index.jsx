import React from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";

/**
 * Tag marking an area of interest (intresseområde), or a course
 * (kursverksamhet) with `kind="course"`, where it appears next to workshops
 * and groups, e.g. in the map's space popup. Purple for areas of interest, the
 * color the interest group tag used before; teal for courses.
 */
const AreaOfInterestTag = ({ kind = "areaOfInterest" }) => {
  const { t } = useTranslation();
  const course = kind === "course";
  return (
    <span className={`inline-block text-xs font-semibold rounded-full py-0.5 px-2 ${course ? "bg-teal-100 text-teal-800" : "bg-purple-100 text-purple-800"}`}>
      {t(course ? "course" : "areaOfInterest")}
    </span>
  );
};

AreaOfInterestTag.propTypes = { kind: PropTypes.oneOf(["areaOfInterest", "course"]) };

export default AreaOfInterestTag;

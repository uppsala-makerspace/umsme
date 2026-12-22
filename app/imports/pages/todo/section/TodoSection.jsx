import React from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";
import ViewCard from "../components/ViewCard";
import { viewPath } from "../components/format";

/**
 * Att göra on a workshop's, area of interest's, course's or group's page:
 * two cards side by side, its open tasks and its published routines, each
 * with how many there are and leading to that list filtered on the area or
 * group (`data.place`, such as `area:…` or `group:…`), also with none: a new
 * one is written there with the list's plus.
 *
 * @param {{data: {open: number, routines: number, place: string}|null, error?: string}} props
 */
const TodoSection = ({ data, error }) => {
  const { t } = useTranslation();
  if (error) return <p className="text-sm text-red-600 mb-6">{error}</p>;
  if (!data) return null;
  const to = (view) => `${viewPath(view)}?place=${encodeURIComponent(data.place)}`;
  return (
    <section className="mb-6 grid grid-cols-2 gap-3">
      <ViewCard to={to("open")} count={data.open} title={t("todoSectionOpen")} hint={t("todoViewHint_open")} />
      <ViewCard to={to("routines")} count={data.routines} title={t("todoView_routines")} hint={t("todoSectionRoutinesHint")} />
    </section>
  );
};

TodoSection.propTypes = {
  data: PropTypes.shape({ open: PropTypes.number, routines: PropTypes.number, place: PropTypes.string }),
  error: PropTypes.string,
};

TodoSection.defaultProps = { data: null, error: null };

export default TodoSection;

import React from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";
import ViewCard from "../todo/components/ViewCard";
import { viewPath } from "../todo/components/format";

/**
 * A workshop's, area of interest's, course's or group's events, activities,
 * open tasks and routines: four cards, two by two, each with how many there
 * are and leading to its list filtered on the area or group (`place`, such
 * as `area:…` or `group:…`), also with none, where a new one is made with
 * the list's plus. On the events' card a red number counts those one has a
 * seat at or queues for. A pair shows once its numbers are there.
 *
 * @param {{activities: {events, mine, activities, place}|null, todo: {open, routines, place}|null, error?: string}} props
 */
const AreaCards = ({ activities, todo, error }) => {
  const { t } = useTranslation();
  if (!activities && !todo && !error) return null;
  const at = (path, place) => `${path}?place=${encodeURIComponent(place)}`;
  return (
    <section className="mb-6">
      {error && <p className="text-sm text-red-600 mb-3">{error}</p>}
      <div className="grid grid-cols-2 gap-3">
        {activities && (
          <>
            <ViewCard to={at("/calendar", activities.place)} count={activities.events} waiting={activities.mine}
              waitingLabel={t("areaCardEventsMine", { count: activities.mine })}
              title={t("areaCardEvents")} hint={t("areaCardEventsHint")} />
            <ViewCard to={at("/activities", activities.place)} count={activities.activities}
              title={t("activities")} hint={t("areaCardActivitiesHint")} />
          </>
        )}
        {todo && (
          <>
            <ViewCard to={at(viewPath("open"), todo.place)} count={todo.open} title={t("todoSectionOpen")} hint={t("todoViewHint_open")} />
            <ViewCard to={at(viewPath("routines"), todo.place)} count={todo.routines} title={t("todoView_routines")} hint={t("todoSectionRoutinesHint")} />
          </>
        )}
      </div>
    </section>
  );
};

AreaCards.propTypes = {
  activities: PropTypes.shape({ events: PropTypes.number, mine: PropTypes.number, activities: PropTypes.number, place: PropTypes.string }),
  todo: PropTypes.shape({ open: PropTypes.number, routines: PropTypes.number, place: PropTypes.string }),
  error: PropTypes.string,
};

AreaCards.defaultProps = { activities: null, todo: null, error: null };

export default AreaCards;

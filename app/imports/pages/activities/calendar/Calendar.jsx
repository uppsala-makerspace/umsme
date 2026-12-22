import React, { useState } from "react";
import PropTypes from "prop-types";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PlusIcon } from "@heroicons/react/24/outline";
import MainContent from "../../../components/MainContent";
import Loader from "../../../components/Loader";
import Input from "../../../components/Input";
import { FilterButton, FilterSection, FilterChoice } from "../../../components/ListFilters";
import { placeParts, placeOf } from "../../../components/ListFilters/places";
import EventDays from "../components/EventDays";

export const WHENS = ["upcoming", "past"];

/** The calendar's filter when nothing is chosen: those to come, all, everywhere. */
export const NO_FILTER = { when: "upcoming", mine: false, place: "" };

/**
 * The calendar: events by day, a page at a time with a button for more. A
 * search box (`search`, on the name; the container asks the server), the
 * filter button and, for those who may, a + for a new event, of the group
 * chosen (or the chosen area's steering group). The filter section: to come
 * one area or group (as the activities; see places.js) and to come (soonest
 * first) or past (latest first), with a checkbox below for only one's
 * registrations; `onFilter` gets all three on a change.
 */
const Calendar = ({
  when, mine, place, onFilter, search, onSearch, places, events, loading, hasMore, loadingMore, onLoadMore, canCreateEvent,
}) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filter = { when, mine, place };
  const filtered = when !== "upcoming" || mine || !!place;
  const parts = placeParts(places, { t, lang, none: t("activityAssociation") });
  const { kind, id } = placeOf(place);
  const newGroup = kind === "group" ? id : kind === "area" ? places.areas.find((a) => a._id === id)?.groupId : null;
  const empty = search.trim() ? "noEventsFound"
    : place ? "noEventsForFilter"
      : mine ? (when === "past" ? "eventsMinePastNone" : "eventsMineNone")
        : when === "past" ? "activitiesNoPast" : "activitiesNoUpcoming";

  return (
    <MainContent>
      <div className="flex items-center gap-2 mb-4">
        <Input
          type="search"
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          placeholder={t("searchEvents")}
          aria-label={t("searchEvents")}
          className="mb-0 flex-1"
        />
        <FilterButton
          open={filtersOpen} onToggle={() => setFiltersOpen(!filtersOpen)} filtered={filtered}
          controls="event-filters" label={t("eventsFilter")} activeLabel={t("eventsFilterActive")}
        />
        {canCreateEvent && (
          <Link
            to={newGroup ? `/events/new?group=${encodeURIComponent(newGroup)}` : "/events/new"}
            aria-label={t("eventNew")}
            title={t("eventNew")}
            className="flex-shrink-0 p-2.5 rounded border border-brand-green bg-brand-green text-white hover:opacity-90"
          >
            <PlusIcon className="w-6 h-6 block" aria-hidden="true" />
          </Link>
        )}
      </div>

      {filtersOpen && (
        <FilterSection
          id="event-filters" filtered={filtered} onClear={() => onFilter(NO_FILTER)}
          below={(
            <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
              <input type="checkbox" checked={mine} onChange={(e) => onFilter({ ...filter, mine: e.target.checked })}
                className="w-4 h-4 accent-brand-green" />
              {t("eventsMine")}
            </label>
          )}
        >
          <FilterChoice
            id="event-filter-place" label={t("filterPlace")} all={t("filterAll")} value={place}
            parts={parts} onChange={(next) => onFilter({ ...filter, place: next })}
          />
          <FilterChoice
            id="event-filter-when" label={t("eventsWhen")} value={when}
            options={WHENS.map((key) => ({ key, label: t(key === "past" ? "pastEvents" : "upcomingEvents") }))}
            onChange={(next) => onFilter({ ...filter, when: next })}
          />
        </FilterSection>
      )}

      {loading ? (
        <Loader />
      ) : events.length === 0 ? (
        <p className="text-gray-500 text-center p-6">{t(empty)}</p>
      ) : (
        <>
          <EventDays events={events} />
          {hasMore && (
            <button
              type="button"
              onClick={onLoadMore}
              disabled={loadingMore}
              className="w-full py-2 bg-transparent border-none text-[#5fc86f] hover:text-[#096817] disabled:text-gray-400 cursor-pointer disabled:cursor-default"
            >
              {loadingMore ? t("loading") : t("eventsLoadMore")}
            </button>
          )}
        </>
      )}
    </MainContent>
  );
};

Calendar.propTypes = {
  when: PropTypes.oneOf(WHENS).isRequired,
  mine: PropTypes.bool,
  place: PropTypes.string,
  onFilter: PropTypes.func.isRequired,
  search: PropTypes.string,
  onSearch: PropTypes.func,
  // What the filter on area or group offers: the areas (with their steering
  // group) and the groups (with their type).
  places: PropTypes.shape({ areas: PropTypes.array, groups: PropTypes.array }),
  events: PropTypes.array,
  loading: PropTypes.bool,
  hasMore: PropTypes.bool,
  loadingMore: PropTypes.bool,
  onLoadMore: PropTypes.func,
  canCreateEvent: PropTypes.bool,
};

Calendar.defaultProps = {
  mine: false,
  place: "",
  search: "",
  onSearch: () => {},
  places: { areas: [], groups: [] },
  events: [],
  loading: false,
  hasMore: false,
  loadingMore: false,
  onLoadMore: () => {},
  canCreateEvent: false,
};

export default Calendar;

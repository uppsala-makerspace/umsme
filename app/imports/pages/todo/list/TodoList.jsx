import React, { useState } from "react";
import PropTypes from "prop-types";
import { useTranslation } from "react-i18next";
import MainContent from "../../../components/MainContent";
import Loader from "../../../components/Loader";
import Input from "../../../components/Input";
import { FilterButton, FilterSection, FilterDropdown, FilterChoice, filterSummary, toggled } from "../../../components/ListFilters";
import { LEVELS } from "/imports/common/lib/todoRules";
import TodoRow from "../components/TodoRow";
import ViewSwitcher from "../components/ViewSwitcher";
import NewTodoButton from "../components/NewTodoButton";
import { localized } from "/imports/common/lib/groupRules";
import { statusText, levelText, dayOf, dayHeading } from "../components/format";

// The filters a view's list has: every view the area or group (one, `place`)
// and level; All also step and kind.
// What the plus after the filter writes in each list: one kind at once, or
// a choice of both; none where one waits on others (Föreslagna and Att
// bekräfta wait on a group) or has been done.
const NEW_IN = { all: "choice", mine: "choice", open: "task", routines: "routine" };

export const EMPTY_FILTERS = { place: "", levels: [], statuses: [], kinds: [] };

// The steps of Mina, in the order they are shown.
const MINE_STEPS = ["inProgress", "toConfirm", "proposed", "draft", "done"];

const matchesSearch = (row, needle) => !needle || (row.name || "").toLowerCase().includes(needle);

/** The rows in sections with headings: Mina by step, Klara by day; others one section. */
const sectionsOf = (view, rows, t) => {
  if (view === "mine") {
    return MINE_STEPS
      .map((step) => ({ key: step, heading: statusText(t, step), rows: rows.filter((r) => r.status === step) }))
      .filter((s) => s.rows.length);
  }
  if (view === "done") {
    const days = [...new Set(rows.map((r) => dayOf(r.doneAt)))];
    return days.map((day) => ({ key: day, heading: dayHeading(t, day), rows: rows.filter((r) => dayOf(r.doneAt) === day) }));
  }
  return [{ key: "all", heading: null, rows }];
};

/**
 * One view of Att göra: the list behind a card of the overview, its
 * heading a switcher to the other views (counts and waiting from the
 * overview). A search on the name, and filters on the area or group (one:
 * an area holds what its groups answer for) and the level; the view of all also on the step and on routine or task. For
 * active members a plus to write a new task or routine (of the list's kind
 * where it has one, none under Föreslagna, Pågående, Att bekräfta or
 * Klara), of the group chosen (or the chosen area's) when one is. Mina is grouped by step, Klara
 * by day, with Load more further back. Ta and Gjort on the rows that offer them.
 */
const TodoList = ({
  view, counts, waiting, loading, error, rows, more, loadingMore, onMore, filters, onFilter, onAction, busy, notice, actionError, mayCreate, created, places,
}) => {
  const { t, i18n } = useTranslation();
  const lang = i18n.language || "sv";
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  // One area or group: an area (workshop, area of interest or course) holds
  // what its groups answer for, its steering group's and its activity
  // groups'; a group (activity or function group) what it answers for;
  // "none" the proposals of no group.
  const byName = (list) => list.map((x) => ({ _id: x._id, label: localized(x.name, lang) || x._id }))
    .sort((a, b) => a.label.localeCompare(b.label, lang));
  const placeParts = [
    { label: t("todoFilterAreas"), options: byName(places.areas).map((a) => ({ key: `area:${a._id}`, label: a.label })) },
    {
      label: t("todoFilterGroups"),
      options: [...byName(places.groups).map((g) => ({ key: `group:${g._id}`, label: g.label })), { key: "none", label: t("todoNoGroup") }],
    },
  ];
  const [placeKind, placeId] = (filters.place || "").split(":");
  const atPlace = (row) => !filters.place
    || (placeKind === "area" && row.workshopId === placeId)
    || (placeKind === "group" && row.groupId === placeId)
    || (placeKind === "none" && !row.groupId);
  const levelOptions = LEVELS.map((key) => ({ key, label: levelText(t, key) }));
  const statusOptions = [...new Map(rows.map((r) => [r.status, statusText(t, r.status, r.kind)]))]
    .map(([key, label]) => ({ key, label }));
  const kindOptions = [{ key: "task", label: t("todoTask") }, { key: "routine", label: t("todoRoutine") }];

  const active = {
    place: filters.place || "",
    levels: filters.levels,
    statuses: filters.statuses,
    kinds: filters.kinds,
  };
  const filtered = !!active.place || [active.levels, active.statuses, active.kinds].some((list) => list.length > 0);
  const needle = search.trim().toLowerCase();
  const shown = rows.filter((r) => matchesSearch(r, needle)
    && atPlace(r)
    && (!active.levels.length || active.levels.includes(r.level))
    && (!active.statuses.length || active.statuses.includes(r.status))
    && (!active.kinds.length || active.kinds.includes(r.kind)));
  const set = (name, key) => onFilter({ ...active, [name]: toggled(active[name], key) });
  // A new one is the chosen group's; at a chosen area its steering group's
  // (the form fills in the group).
  const newQuery = placeKind === "group" ? `group=${placeId}` : placeKind === "area" ? `workshop=${placeId}` : "";

  return (
    <MainContent>
      <ViewSwitcher view={view} counts={counts} waiting={waiting} />
      {error && <p className="text-red-600">{error}</p>}
      {notice && <p className="text-sm rounded bg-green-50 border border-green-200 text-green-800 p-2" role="status">{notice}</p>}
      {actionError && <p className="text-sm text-red-600" role="alert">{actionError}</p>}

      <div className="flex items-center gap-2 mb-4">
        <Input type="search" value={search} onChange={(e) => setSearch(e.target.value)}
          placeholder={t("todoSearch")} aria-label={t("todoSearch")} className="mb-0 flex-1" />
        <FilterButton open={filtersOpen} onToggle={() => setFiltersOpen(!filtersOpen)} filtered={filtered}
          controls="todo-filters" label={t("todoFilter")} activeLabel={t("todoFilterActive")} />
        {mayCreate && NEW_IN[view] && <NewTodoButton kind={NEW_IN[view] === "choice" ? null : NEW_IN[view]} query={newQuery} />}
      </div>

      {filtersOpen && (
        <FilterSection id="todo-filters" filtered={filtered} onClear={() => onFilter(EMPTY_FILTERS)}>
          <FilterChoice id="todo-filter-place" label={t("todoFilterPlace")} all={t("filterAll")} value={active.place}
            parts={placeParts} onChange={(place) => onFilter({ ...active, place })} />
          <FilterDropdown id="todo-filter-level" label={t("todoFilterLevel")} options={levelOptions} selected={active.levels}
            summary={filterSummary(levelOptions, active.levels, { none: t("filterAll") })} onToggle={(key) => set("levels", key)} />
          {view === "all" && (
            <>
              <FilterDropdown id="todo-filter-status" label={t("todoFilterStatus")} options={statusOptions} selected={active.statuses}
                summary={filterSummary(statusOptions, active.statuses, { none: t("filterAll") })} onToggle={(key) => set("statuses", key)} />
              <FilterDropdown id="todo-filter-kind" label={t("todoFilterKind")} options={kindOptions} selected={active.kinds}
                summary={filterSummary(kindOptions, active.kinds, { none: t("filterAll") })} onToggle={(key) => set("kinds", key)} />
            </>
          )}
        </FilterSection>
      )}

      {loading ? <Loader /> : rows.length === 0 ? (
        <p className="text-gray-500 text-center p-6">{t(`todoEmpty_${view}`)}</p>
      ) : shown.length === 0 ? (
        <p className="text-gray-500 text-center p-6">{t("todoNoneFound")}</p>
      ) : (
        sectionsOf(view, shown, t).map((section) => (
          <section key={section.key}>
            {section.heading && <h2 className="text-xs font-semibold uppercase tracking-wider text-gray-500 mt-4 mb-2">{section.heading}</h2>}
            <ul className="list-none p-0 m-0">
              {section.rows.map((row) => (
                <TodoRow key={`${row.kind}-${row._id}`} row={row} busy={busy} onAction={onAction} highlight={created === `${row.kind}-${row._id}`} />
              ))}
            </ul>
          </section>
        ))
      )}
      {more && (
        <button type="button" onClick={onMore} disabled={loadingMore}
          className="w-full py-2 mt-2 mb-4 rounded-lg bg-white border border-gray-300 cursor-pointer disabled:opacity-50">
          {loadingMore ? t("loading") : t("todoLoadMore")}
        </button>
      )}
    </MainContent>
  );
};

TodoList.propTypes = {
  view: PropTypes.string.isRequired,
  counts: PropTypes.object,
  waiting: PropTypes.object,
  loading: PropTypes.bool,
  error: PropTypes.string,
  rows: PropTypes.array,
  more: PropTypes.bool,
  loadingMore: PropTypes.bool,
  onMore: PropTypes.func,
  filters: PropTypes.shape({
    place: PropTypes.string,
    levels: PropTypes.arrayOf(PropTypes.string),
    statuses: PropTypes.arrayOf(PropTypes.string),
    kinds: PropTypes.arrayOf(PropTypes.string),
  }),
  onFilter: PropTypes.func,
  onAction: PropTypes.func,
  busy: PropTypes.bool,
  notice: PropTypes.string,
  actionError: PropTypes.string,
  // Whether one may write new ones (active members): the plus after the filter.
  mayCreate: PropTypes.bool,
  // The one just written (`task-<id>` or `routine-<id>`), marked in the list.
  created: PropTypes.string,
  // What the filter on area or group offers: the areas, and the activity
  // and function groups (a steering group being its area).
  places: PropTypes.shape({ areas: PropTypes.array, groups: PropTypes.array }),
};

TodoList.defaultProps = {
  counts: null,
  waiting: null,
  loading: false,
  error: null,
  rows: [],
  more: false,
  loadingMore: false,
  onMore: () => {},
  filters: EMPTY_FILTERS,
  onFilter: () => {},
  onAction: () => {},
  busy: false,
  notice: null,
  actionError: null,
  mayCreate: false,
  created: null,
  places: { areas: [], groups: [] },
};

export default TodoList;

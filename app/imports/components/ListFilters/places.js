import { localized } from "/imports/common/lib/groupRules";

/**
 * The filter on area or group, shared by the lists of tasks and routines
 * and of activities: one choice, `area:<workshop id>`, `group:<group id>` or
 * `none` (no group), "" for all.
 *
 * An area (workshop, area of interest or course) holds what its groups
 * answer for, its steering group's and its activity groups' (the rows carry
 * the area their group belongs to as `workshopId`); a group what it answers
 * for. A steering group is not offered: it is its area.
 */

/**
 * The choices in two parts, areas then groups, each by name, `none` last.
 *
 * @param {{areas: Array<{_id, name}>, groups: Array<{_id, name, type}>}} places
 * @param {{t: Function, lang: string, none: string}} texts - `none`: what no group is called.
 */
export const placeParts = ({ areas = [], groups = [] }, { t, lang, none }) => {
  const byName = (list, kind) => list
    .map((x) => ({ key: `${kind}:${x._id}`, label: localized(x.name, lang) || x._id }))
    .sort((a, b) => a.label.localeCompare(b.label, lang));
  return [
    { label: t("filterAreas"), options: byName(areas, "area") },
    { label: t("filterGroups"), options: [...byName(groups.filter((g) => g.type !== "steering"), "group"), { key: "none", label: none }] },
  ];
};

/** The kind (`area`, `group`, `none`) and id of a choice. */
export const placeOf = (place) => {
  const [kind, id] = (place || "").split(":");
  return { kind: kind || null, id: id || null };
};

/** Whether a row (with `workshopId` and `groupId`) is at the chosen place; all at none chosen. */
export const atPlace = (place, row) => {
  const { kind, id } = placeOf(place);
  if (!kind) return true;
  if (kind === "area") return row.workshopId === id;
  if (kind === "group") return row.groupId === id;
  return !row.groupId;
};

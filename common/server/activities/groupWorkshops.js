import { Groups } from '/imports/common/collections/groups';
import { Workshops } from '/imports/common/collections/workshops';
import { groupWorkshopIds } from '/imports/common/lib/activityRules';

/**
 * The workshop each group's activities are at when they name none
 * (groupWorkshopIds in common/lib/activityRules.js), read from the groups and
 * workshops as they are now: group id → workshop id.
 */
export const loadGroupWorkshops = async () => groupWorkshopIds(
  await Groups.find({}, { fields: { type: 1, parentGroupId: 1 } }).fetchAsync(),
  await Workshops.find({}, { fields: { groupId: 1, status: 1 } }).fetchAsync(),
);

/** The groups whose activities are at a workshop when they name none. */
export const groupsAtWorkshop = (groupWorkshops, workshopId) =>
  Object.keys(groupWorkshops).filter((groupId) => groupWorkshops[groupId] === workshopId);

/**
 * A selector for what is at a workshop, activities or events: those that
 * name it, and those that name none and belong to a group whose it is.
 */
export const atWorkshopSelector = (groupWorkshops, workshopId) => ({
  $or: [
    { workshopId },
    { workshopId: { $in: [null, ''] }, groupId: { $in: groupsAtWorkshop(groupWorkshops, workshopId) } },
  ],
});

/**
 * The lists' filter on area or group (`area:…` or `group:…`, see the app's
 * ListFilters/places.js) that shows what a page shows: a workshop's page its
 * area; a steering group's its area, the steering group being it; an
 * activity or function group's the group. `groupWorkshops` when already loaded.
 */
export const placeFor = async ({ workshopId, groupId }, groupWorkshops) => {
  if (workshopId) return `area:${workshopId}`;
  const group = await Groups.findOneAsync(groupId, { fields: { type: 1 } });
  const area = group?.type === 'steering' ? (groupWorkshops || await loadGroupWorkshops())[groupId] : null;
  return area ? `area:${area}` : `group:${groupId}`;
};

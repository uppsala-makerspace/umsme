import { Meteor } from 'meteor/meteor';
import { useTracker } from 'meteor/react-meteor-data';
import { Groups } from '/imports/common/collections/groups';
import { Workshops } from '/imports/common/collections/workshops';
import { Spaces } from '/imports/common/collections/spaces';
import { Categories } from '/imports/common/collections/categories';
import { groupWorkshopIds } from '/imports/common/lib/activityRules';

const FLOORS = { floor1: 'Floor 1', floor2: 'Floor 2' };
const byName = (a, b) => (a.name?.sv || '').localeCompare(b.name?.sv || '', 'sv');

/**
 * What the group and workshop pages link to and choose among: groups,
 * workshops, spaces and categories, ready to be offered as choices.
 */
const KIND_GROUPS = { workshop: 'Workshops', areaOfInterest: 'Areas of interest', course: 'Courses' };

export const useChoices = () => useTracker(() => {
  const handle = Meteor.subscribe('admin.groupsAndWorkshops.choices');
  const categoriesHandle = Meteor.subscribe('admin.categories.list');
  const groups = Groups.find({}, { fields: { name: 1, type: 1, parentGroupId: 1 } }).fetch().sort(byName);
  const workshops = Workshops.find({}, { fields: { name: 1, kind: 1, groupId: 1, status: 1 } }).fetch().sort(byName);
  const spaces = Spaces.find({}, { fields: { name: 1, floor: 1 } }).fetch().sort(byName);
  return {
    loading: !handle.ready() || !categoriesHandle.ready(),
    groups,
    workshops,
    spaceOptions: spaces.map((s) => ({ value: s._id, label: `${s.name?.sv || s._id} (${FLOORS[s.floor] || s.floor})`, group: FLOORS[s.floor] })),
    workshopOptions: workshops.map((w) => ({ value: w._id, label: w.name?.sv || w._id, group: KIND_GROUPS[w.kind] || 'Workshops' })),
    categoryOptions: Categories.find().fetch()
      .sort((a, b) => (a.sortOrder ?? Infinity) - (b.sortOrder ?? Infinity) || byName(a, b))
      .map((c) => ({ value: c._id, label: c.name?.sv || c._id })),
    groupName: (id) => groups.find((g) => g._id === id)?.name?.sv,
    // Group id → the workshop its activities are at when they name none.
    groupWorkshops: groupWorkshopIds(groups, workshops),
  };
}, []);

/** Names and member numbers for member ids, looked up on the server. */
export const memberNames = (ids) => (ids.length ? Meteor.callAsync('adminMembers.names', ids) : Promise.resolve([]));

export const searchMembers = (query) => Meteor.callAsync('adminMembers.search', query);

/** Upload an image file to a method that wants raw base64; `lead` goes before the document's id. */
export const uploadImage = (method, docId, file, lead = []) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(Meteor.callAsync(method, ...lead, docId, String(reader.result).split(',')[1] || '', file.type));
  reader.onerror = () => reject(new Error('Could not read the file'));
  reader.readAsDataURL(file);
});

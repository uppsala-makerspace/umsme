import { Meteor } from 'meteor/meteor';
import { Groups } from '/imports/common/collections/groups';
import { Spaces } from '/imports/common/collections/spaces';
import { Certificates } from '/imports/common/collections/certificates';
import { Members } from '/imports/common/collections/members';
import { GroupMemberships } from '/imports/common/collections/groupMemberships';
import { ESTIMATES, LEVELS, CONFIRMATIONS, RESULT_PHOTOS, SHARINGS, SHARED_FIELDS } from '/imports/common/lib/todoRules';
import { text, setOrUnset } from '../groups/text';

/**
 * The fields of a routine or a task as given by a form, checked and made into
 * $set and $unset. On a task of a routine (`inherit`) an empty field is the
 * routine's; elsewhere the choices fall back to their defaults.
 */

const exists = async (collection, id, what) => {
  if (id && !(await collection.findOneAsync(id, { fields: { _id: 1 } }))) {
    throw new Meteor.Error('not-found', `No such ${what}`);
  }
  return id;
};

const oneOf = (value, allowed, what, fallback) => {
  const v = text(value) || fallback;
  if (v && !allowed.includes(v)) throw new Meteor.Error('bad-value', `Unknown ${what} "${v}"`);
  return v || null;
};

const limited = (value, max, what) => {
  const v = text(value);
  if (v.length > max) throw new Meteor.Error('bad-value', `${what} is longer than ${max} characters`);
  return v;
};

const checklistOf = (value) => {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new Meteor.Error('bad-value', 'The checklist is a list');
  const steps = value.map((s) => limited(s, 300, 'A checklist step')).filter(Boolean);
  if (steps.length > 50) throw new Meteor.Error('bad-value', 'A checklist has at most 50 steps');
  return steps;
};

/**
 * The fields as $set and $unset. On a task of a routine `groupId` is never
 * set here. Where it is shown is not a field: it follows the group.
 *
 * @param {object} fields
 * @param {{inherit: boolean}} opts
 */
export const todoChanges = async (fields, { inherit }) => {
  const changes = { $set: {}, $unset: {} };
  setOrUnset(changes, {
    name: limited(fields.name, 120, 'The name'),
    instruction: limited(fields.instruction, 5000, 'The instruction'),
    checklist: checklistOf(fields.checklist),
    spaceId: await exists(Spaces, text(fields.spaceId), 'space'),
    estimate: oneOf(fields.estimate, ESTIMATES, 'estimate'),
    level: oneOf(fields.level, LEVELS, 'level'),
    doneMeans: limited(fields.doneMeans, 2000, 'What done means'),
    contactMemberId: await exists(Members, text(fields.contactMemberId), 'member'),
    requiredCertificateId: await exists(Certificates, text(fields.requiredCertificateId), 'certificate'),
    requiredGroupId: await exists(Groups, text(fields.requiredGroupId), 'group'),
    confirmation: oneOf(fields.confirmation, CONFIRMATIONS, 'confirmation', inherit ? null : 'none'),
    resultPhoto: oneOf(fields.resultPhoto, RESULT_PHOTOS, 'result photo', inherit ? null : 'none'),
    sharing: oneOf(fields.sharing, SHARINGS, 'sharing', inherit ? null : 'single'),
  });
  if (!inherit) {
    setOrUnset(changes, { groupId: await exists(Groups, text(fields.groupId), 'group') });
  }
  return changes;
};

/** The fields of a document that an update changed, among the shared ones and the group. */
export const changedFields = (before, after) =>
  [...SHARED_FIELDS, 'groupId']
    .filter((f) => !['imageMimeType'].includes(f))
    .filter((f) => JSON.stringify(before?.[f] ?? null) !== JSON.stringify(after?.[f] ?? null));

/**
 * Whether a member may be named as whom to ask: an active member of the
 * responsible group or of the steering group above it. Board and admin may
 * name anyone.
 */
export const contactAllowed = async (contactMemberId, groupId, { isAdminish }) => {
  if (!contactMemberId || isAdminish) return true;
  if (!groupId) return false;
  const group = await Groups.findOneAsync(groupId, { fields: { parentGroupId: 1, type: 1 } });
  const groupIds = [groupId, ...(group?.type === 'responsibility' && group.parentGroupId ? [group.parentGroupId] : [])];
  return !!(await GroupMemberships.findOneAsync({ groupId: { $in: groupIds }, memberId: contactMemberId, state: 'active' }));
};

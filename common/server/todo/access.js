import { Groups } from '/imports/common/collections/groups';
import { GroupMemberships } from '/imports/common/collections/groupMemberships';
import { Attestations } from '/imports/common/collections/attestations';
import { metCertificateIds } from '/imports/common/lib/rules';
import { managesGroup, meetsRequirements } from '/imports/common/lib/todoRules';

/**
 * Who acts on Att göra, loaded once per call: the member, whether board or
 * admin (`isAdminish`), whether an active member of the association
 * (`active`, which the app decides; admin passes adminish), the groups one is
 * an active member or the responsible of, and the certificates one holds now.
 * `full` for board and admin in the admin app (withFullAccess in todoRules.js),
 * where `member` may be null: the account has none.
 *
 * @param {{member: object, userId: string, isAdminish: boolean, active: boolean, full?: boolean}} args
 */
export const actorFor = async ({ member, userId, isAdminish, active, full = false }) => {
  // In admin, an account without a member (the bare admin login) is in no group.
  const memberId = member?._id || null;
  const memberships = memberId ? await GroupMemberships.find({ memberId, state: 'active' }, { fields: { groupId: 1 } }).fetchAsync() : [];
  const responsibleOf = memberId ? await Groups.find({ responsibleMemberId: memberId }, { fields: { _id: 1 } }).fetchAsync() : [];
  const attestations = memberId ? await Attestations.find({ memberId }).fetchAsync() : [];
  return {
    member: member || null,
    memberId,
    userId,
    isAdminish: !!isAdminish,
    full: !!full && !!isAdminish,
    active: !!active || !!isAdminish,
    groupIds: new Set(memberships.map((m) => m.groupId)),
    responsibleOf: new Set(responsibleOf.map((g) => g._id)),
    certificateIds: metCertificateIds(attestations),
    groupCache: new Map(),
  };
};

const groupOf = async (actor, groupId) => {
  if (!groupId) return null;
  if (!actor.groupCache.has(groupId)) actor.groupCache.set(groupId, await Groups.findOneAsync(groupId));
  return actor.groupCache.get(groupId);
};

/** Whether the actor manages the routines and tasks of a group (managesGroup). */
export const manages = async (actor, groupId) => {
  if (actor.isAdminish) return true;
  const group = await groupOf(actor, groupId);
  return managesGroup({
    isAdminish: false,
    group,
    isResponsible: !!group && actor.responsibleOf.has(group._id),
    membershipState: group && actor.groupIds.has(group._id) ? 'active' : null,
    parentMembershipState: group?.parentGroupId && actor.groupIds.has(group.parentGroupId) ? 'active' : null,
  });
};

/** Whether the actor holds what an item (resolved) asks of those who take it. */
export const meets = (actor, item) => meetsRequirements(item, actor);

/**
 * The groups whose routines and tasks the actor manages: every group for
 * board and admin; else those one is in or the responsible of, and the
 * activity groups under a steering group one is in.
 */
export const managedGroupIds = async (actor) => {
  if (actor.isAdminish) return null;
  if (!actor.managedIds) {
    const mine = [...new Set([...actor.groupIds, ...actor.responsibleOf])];
    const below = await Groups.find({ parentGroupId: { $in: [...actor.groupIds] }, type: 'responsibility' }, { fields: { _id: 1 } }).fetchAsync();
    actor.managedIds = [...new Set([...mine, ...below.map((g) => g._id)])];
  }
  return actor.managedIds;
};

import { Meteor } from "meteor/meteor";
import { check, Match } from "meteor/check";
import { Members } from "/imports/common/collections/members";
import { findForUser, findMemberForUser } from "/server/methods/utils";
import {
  addFamilyMember, inviteFamilyMember, inviteExistingToFamily, updateFamilyMember, removeFamilyMember,
  cancelFamilyInvite, acceptFamilyInvite, declineFamilyInvite, restoreFamilyMember,
} from "/imports/common/server/members/family";

/**
 * The family as its payer keeps it, and the invitations to it; the rules are
 * in common/server/members/family.js. The payer adds members by name, at
 * once; an email given for one is an invitation, joined only when its owner
 * says yes.
 */

const requirePayer = async () => {
  const member = await findMemberForUser();
  if (!member) throw new Meteor.Error("no-user", "No user or the user is not fully registered");
  return member;
};

const Year = Match.Optional(Match.OneOf(null, String, Number));
const Email = Match.Optional(Match.OneOf(null, String));

Meteor.methods({
  /** Add a family member by name, with an invitation to `email` if given. */
  async "family.addMember"({ name, birthyear, email }) {
    check(name, String);
    check(birthyear, Year);
    check(email, Email);
    const payer = await requirePayer();
    return addFamilyMember(payer._id, { name, birthyear, email }, { userId: Meteor.userId() });
  },

  /** Invite a family member who has no email yet. */
  async "family.invite"({ memberId, email }) {
    check(memberId, String);
    check(email, String);
    const payer = await requirePayer();
    await inviteFamilyMember(payer._id, memberId, email, { userId: Meteor.userId() });
  },

  /** Invite someone with a member of their own to the family. */
  async "family.inviteExisting"({ email }) {
    check(email, String);
    const payer = await requirePayer();
    await inviteExistingToFamily(payer._id, email, { userId: Meteor.userId() });
  },

  /** Correct a family member's name or year of birth (one without an email). */
  async "family.updateMember"({ memberId, name, birthyear }) {
    check(memberId, String);
    check(name, String);
    check(birthyear, Year);
    const payer = await requirePayer();
    await updateFamilyMember(payer._id, memberId, { name, birthyear }, { userId: Meteor.userId() });
  },

  async "family.removeMember"({ memberId }) {
    check(memberId, String);
    const payer = await requirePayer();
    await removeFamilyMember(payer._id, memberId, { userId: Meteor.userId() });
  },

  /** Put a member added by name, taken out of the family again, back in it. */
  async "family.restoreMember"({ memberId }) {
    check(memberId, String);
    const payer = await requirePayer();
    await restoreFamilyMember(payer._id, memberId, { userId: Meteor.userId() });
  },

  async "family.cancelInvite"({ inviteId }) {
    check(inviteId, String);
    const payer = await requirePayer();
    await cancelFamilyInvite(payer._id, inviteId, { userId: Meteor.userId() });
  },

  /** Say yes to the invitation to one's verified address, with or without a member of one's own. */
  async "family.acceptInvite"() {
    const { user, member } = await findForUser();
    if (!user) throw new Meteor.Error("no-user", "No user signed in");
    await acceptFamilyInvite(await Meteor.userAsync(), member || null, { userId: Meteor.userId() });
  },

  async "family.declineInvite"() {
    const { user, member } = await findForUser();
    if (!user) throw new Meteor.Error("no-user", "No user signed in");
    await declineFamilyInvite(await Meteor.userAsync(), member || null, { userId: Meteor.userId() });
  },

  /** A dependent leaves the family they are in. */
  async leaveFamilyMembership() {
    const member = await findMemberForUser();
    if (!member) throw new Meteor.Error("no-user", "No user or the user is not fully registered");
    if (!member.infamily) throw new Meteor.Error("not-in-family", "The user is not part of a family");
    await Members.updateAsync(member._id, { $unset: { infamily: "" }, $set: { family: false } });
    return true;
  },
});

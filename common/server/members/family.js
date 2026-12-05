import { Meteor } from 'meteor/meteor';
import { Accounts } from 'meteor/accounts-base';
import { Email } from 'meteor/email';
import { Members } from '/imports/common/collections/members';
import { Messages } from '/imports/common/collections/messages';
import Invites from '/imports/common/collections/Invites';
import { FAMILY_MAX_DEPENDENTS } from '/imports/common/lib/familyRules';
import { normalizeEmail, normalizedEmails } from '/imports/common/lib/memberMatch';
import { findBestTemplate, messageData } from '/imports/common/lib/message';
import { isEmailAllowed } from '/imports/common/server/emailGuard';
import { recordChange } from '/imports/common/server/auditLog';
import { createMember } from './members';
import { mergeMembers, memberReferences } from './merge';

/**
 * A family as its payer keeps it in the app: members added straight away, by
 * name, whether or not they have an email; and invitations, the only way an
 * email comes onto one of them.
 *
 * The payer never sets a member's email. A login finds its member by email
 * (memberForUser), so whoever could set one could take someone else's address
 * (an ex, a joke on a friend) and make that person's login a member of their
 * family. An email given for a member is an invitation instead (Invites, with
 * `memberId`): it is joined to the member only once the owner of the address,
 * logged in with it verified, says yes. The answer is the same whether or not
 * the address is a member's, so nobody learns who is one.
 */

const DOMAIN = 'members';

/** The family's payer: one with a family membership, in no family of their own. */
const payerOf = async (payerId) => {
  const payer = payerId ? await Members.findOneAsync(payerId) : null;
  if (!payer) throw new Meteor.Error('not-found', 'No such member');
  if (!payer.family || payer.infamily) throw new Meteor.Error('not-payer', 'Only the one paying for a family membership manages the family');
  return payer;
};

/** One of the payer's own dependents. */
const dependentOf = async (payer, memberId) => {
  const member = await Members.findOneAsync({ _id: memberId, infamily: payer._id });
  if (!member) throw new Meteor.Error('not-in-family', 'No such member in your family');
  return member;
};

/** Room for one more: the dependents and the invitations to someone with a member of their own. */
const requireRoom = async (payer) => {
  const members = await Members.find({ infamily: payer._id }).countAsync();
  const invites = await Invites.find({ infamily: payer._id, memberId: { $exists: false } }).countAsync();
  if (members + invites >= FAMILY_MAX_DEPENDENTS) {
    throw new Meteor.Error('family-full', `At most ${FAMILY_MAX_DEPENDENTS} family members and invitations`);
  }
};

const validEmail = (email) => {
  const normalized = normalizeEmail(email);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) throw new Meteor.Error('bad-email', 'Not an email address');
  return normalized;
};

const validName = (name) => {
  const trimmed = String(name || '').trim();
  if (!trimmed) throw new Meteor.Error('bad-name', 'A family member needs a name');
  return trimmed;
};

const validBirthyear = (birthyear) => {
  if (birthyear === undefined || birthyear === null || birthyear === '') return null;
  const year = Number(birthyear);
  if (!Number.isInteger(year) || year < 1900 || year > new Date().getFullYear()) throw new Meteor.Error('bad-birthyear', 'Not a year of birth');
  return year;
};

/** Send the invitation mail, from the payer, through the `invite` template; the invitation stands either way. */
const sendInvitation = async (payer, email) => {
  const tpl = await findBestTemplate({ type: 'invite' });
  if (!tpl) {
    console.warn(`family: no 'invite' template configured; invitation saved, no mail to ${email}.`);
    return;
  }
  if (!isEmailAllowed(email)) {
    console.log(`family: mail to ${email} blocked by the whitelist; invitation saved.`);
    return;
  }
  const data = await messageData(payer._id, tpl._id);
  const from = Accounts.emailTemplates.from || 'no-reply@uppsalamakerspace.se';
  await Email.sendAsync({ to: email, from, subject: data.subject, text: data.messagetext });
  await Messages.insertAsync({
    template: tpl._id, member: payer._id, type: 'invite', to: email,
    subject: data.subject, senddate: new Date(), messagetext: data.messagetext,
  });
};

/** An invitation to `email`, for the member `memberId` if given; one per address. */
const invite = async (payer, email, memberId, { userId }) => {
  if (email === payer.email) throw new Meteor.Error('self-invite', 'You cannot invite yourself to your own family');
  if (await Invites.findOneAsync({ email })) throw new Meteor.Error('already-invited', 'There is already an invitation to that address');
  const doc = { email, infamily: payer._id, ...(memberId ? { memberId } : {}) };
  const inviteId = await Invites.insertAsync(doc);
  await recordChange({ userId, domain: 'invites', action: 'create', docId: inviteId, after: doc });
  await sendInvitation(payer, email);
  return inviteId;
};

/**
 * Add a member to the family at once, by name: a member of its own, in the
 * family, without an email. With `email`, an invitation to it as well.
 *
 * @returns {Promise<string>} the new member's id
 */
export const addFamilyMember = async (payerId, { name, birthyear, email }, { userId }) => {
  const payer = await payerOf(payerId);
  await requireRoom(payer);
  const address = email ? validEmail(email) : null;
  const year = validBirthyear(birthyear);
  if (address && (address === payer.email || (await Invites.findOneAsync({ email: address })))) {
    throw new Meteor.Error(address === payer.email ? 'self-invite' : 'already-invited', 'That address cannot be invited');
  }
  const memberId = await createMember({ name: validName(name), ...(year ? { birthyear: year } : {}) }, { infamily: payer._id, userId });
  // Where it comes from, for good: also if it is taken out of the family later.
  await Members.updateAsync(memberId, { $set: { addedBy: { payerId: payer._id, at: new Date() } } });
  if (address) await invite(payer, address, memberId, { userId });
  return memberId;
};

/** Invite one of the family's members who has no email yet, to log in as them. */
export const inviteFamilyMember = async (payerId, memberId, email, { userId }) => {
  const payer = await payerOf(payerId);
  const member = await dependentOf(payer, memberId);
  if (member.email) throw new Meteor.Error('has-email', 'The family member has an email already');
  if (await Invites.findOneAsync({ memberId })) throw new Meteor.Error('already-invited', 'The family member is invited already');
  return invite(payer, validEmail(email), memberId, { userId });
};

/** Invite someone with a member of their own (who keeps it) to the family, as before members were added by name. */
export const inviteExistingToFamily = async (payerId, email, { userId }) => {
  const payer = await payerOf(payerId);
  await requireRoom(payer);
  return invite(payer, validEmail(email), null, { userId });
};

/** Correct the name or year of birth of a family member who has no email, so keeps no profile of their own. */
export const updateFamilyMember = async (payerId, memberId, { name, birthyear }, { userId }) => {
  const payer = await payerOf(payerId);
  const before = await dependentOf(payer, memberId);
  if (before.email) throw new Meteor.Error('has-email', 'The family member keeps their own details');
  const year = validBirthyear(birthyear);
  await Members.updateAsync(memberId, {
    $set: { name: validName(name), updatedAt: new Date(), ...(year ? { birthyear: year } : {}) },
    ...(year ? {} : { $unset: { birthyear: '' } }),
  });
  await recordChange({ userId, domain: DOMAIN, action: 'updateFamilyMember', docId: memberId, before, after: await Members.findOneAsync(memberId) });
};

/**
 * Take a member out of the family, and an invitation for it. One without an
 * email has never logged in and confirmed an address: it exists only for the
 * family, so it is removed altogether, unless something refers to it (a
 * group, a registration, a payment…), whose history it then keeps, out of
 * the family. One with an email keeps their member, as when admin does it.
 *
 * @returns {Promise<{ removed: boolean }>} whether the member was removed
 */
export const removeFamilyMember = async (payerId, memberId, { userId }) => {
  const payer = await payerOf(payerId);
  const before = await dependentOf(payer, memberId);
  await Invites.removeAsync({ memberId });
  if (!before.email && (await memberReferences(memberId)).length === 0) {
    await Members.removeAsync(memberId);
    await recordChange({ userId, domain: DOMAIN, action: 'removeFamilyMember', docId: memberId, before });
    return { removed: true };
  }
  await Members.updateAsync(memberId, { $unset: { infamily: '' }, $set: { updatedAt: new Date() } });
  await recordChange({ userId, domain: DOMAIN, action: 'leaveFamily', docId: memberId, before, after: await Members.findOneAsync(memberId) });
  return { removed: false };
};

/**
 * The members the payer added by name who are out of the family again and
 * have no email: kept because something refers to them (removeFamilyMember),
 * so that the payer can find them, and put them back.
 */
export const formerFamilyMembers = (payerId) => Members.find(
  { 'addedBy.payerId': payerId, infamily: { $exists: false }, email: { $exists: false } },
  { fields: { name: 1, birthyear: 1, addedBy: 1 }, sort: { name: 1 } },
).fetchAsync();

/** Put a member the payer added by name, taken out again, back in the family. */
export const restoreFamilyMember = async (payerId, memberId, { userId }) => {
  const payer = await payerOf(payerId);
  const before = (await formerFamilyMembers(payer._id)).find((m) => m._id === memberId);
  if (!before) throw new Meteor.Error('not-former', 'No such former family member');
  await requireRoom(payer);
  await Members.updateAsync(memberId, { $set: { infamily: payer._id, updatedAt: new Date() } });
  await recordChange({ userId, domain: DOMAIN, action: 'restoreFamilyMember', docId: memberId, before, after: await Members.findOneAsync(memberId) });
};

/** Withdraw an invitation of the family's. */
export const cancelFamilyInvite = async (payerId, inviteId, { userId }) => {
  const payer = await payerOf(payerId);
  const found = await Invites.findOneAsync({ _id: inviteId, infamily: payer._id });
  if (!found) throw new Meteor.Error('no-invite', 'No such invitation to your family');
  await Invites.removeAsync(inviteId);
  await recordChange({ userId, domain: 'invites', action: 'remove', docId: inviteId, before: found });
};

/**
 * The invitation waiting for a login: to one of its verified addresses, with
 * who invited and, for a member added by name, under what name. None for one
 * already in a family.
 *
 * @returns {Promise<{ _id, email, infamily, memberId?, payerName, memberName? }|null>}
 */
export const invitationFor = async (user, member = null) => {
  if (member?.infamily) return null;
  const emails = normalizedEmails(user, { verifiedOnly: true });
  if (!emails.length) return null;
  const found = await Invites.findOneAsync({ email: { $in: emails } });
  if (!found) return null;
  const payer = await Members.findOneAsync(found.infamily, { fields: { name: 1 } });
  const added = found.memberId ? await Members.findOneAsync(found.memberId, { fields: { name: 1 } }) : null;
  return { ...found, payerName: payer?.name || null, ...(added ? { memberName: added.name } : {}) };
};

/**
 * Say yes to the invitation waiting for this login (invitationFor).
 * - For a member added by name, and no member of one's own: the invitation's
 *   address goes onto that member, whom the login then finds.
 * - For a member added by name, and a member of one's own: the added member
 *   is merged into one's own (its references move, one's own details win), and
 *   one's own joins the family. Not for the payer of a family of their own.
 * - To someone with a member of their own: it joins the family.
 *
 * @param {object} user  the logged-in account
 * @param {object|null} member  its member, if any (memberForUser)
 */
export const acceptFamilyInvite = async (user, member, { userId }) => {
  const found = await invitationFor(user, member);
  if (!found) throw new Meteor.Error('no-invite', 'No invitation for you');
  if (member && found.infamily === member._id) throw new Meteor.Error('self-invite', 'You cannot join your own family');
  if (member && (await Members.find({ infamily: member._id }).countAsync()) > 0) {
    throw new Meteor.Error('own-family', 'Leave or end the family you pay for first');
  }
  const added = found.memberId ? await Members.findOneAsync({ _id: found.memberId, infamily: found.infamily }) : null;
  if (found.memberId && !added) {
    // The member was taken out of the family since: nothing to become.
    await Invites.removeAsync(found._id);
    throw new Meteor.Error('no-invite', 'The invitation is no longer valid');
  }
  if (added && !member) {
    if (await Members.findOneAsync({ email: found.email })) throw new Meteor.Error('email-taken', 'Another member has this email');
    await Members.updateAsync(added._id, { $set: { email: found.email, updatedAt: new Date() } });
    await recordChange({ userId, domain: DOMAIN, action: 'acceptFamilyInvite', docId: added._id, before: added, after: await Members.findOneAsync(added._id) });
  } else if (added) {
    // Out of the family first: a member in one is not merged (planMemberMerge).
    await Members.updateAsync(added._id, { $unset: { infamily: '' } });
    await mergeMembers(await Members.findOneAsync(added._id), member, { userId });
    await Members.updateAsync(member._id, { $set: { infamily: found.infamily, updatedAt: new Date() } });
    await recordChange({ userId, domain: DOMAIN, action: 'acceptFamilyInvite', docId: member._id, before: member, after: await Members.findOneAsync(member._id) });
  } else {
    if (!member) throw new Meteor.Error('no-member', 'Fill in your profile first');
    await Members.updateAsync(member._id, { $set: { infamily: found.infamily, updatedAt: new Date() } });
    await recordChange({ userId, domain: DOMAIN, action: 'acceptFamilyInvite', docId: member._id, before: member, after: await Members.findOneAsync(member._id) });
  }
  await Invites.removeAsync(found._id);
};

/** Say no to the invitation waiting for this login; a member added by name stays, without an email. */
export const declineFamilyInvite = async (user, member, { userId }) => {
  const emails = normalizedEmails(user, { verifiedOnly: true });
  const found = emails.length ? await Invites.findOneAsync({ email: { $in: emails } }) : null;
  if (!found) throw new Meteor.Error('no-invite', 'No invitation for you');
  await Invites.removeAsync(found._id);
  await recordChange({ userId, domain: 'invites', action: 'decline', docId: found._id, before: found });
};

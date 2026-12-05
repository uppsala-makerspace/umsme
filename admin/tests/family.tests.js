import assert from 'assert';
import { Members } from '/imports/common/collections/members';
import { GroupMemberships } from '/imports/common/collections/groupMemberships';
import Invites from '/imports/common/collections/Invites';
import { memberForUser } from '/imports/common/server/memberForUser';
import {
  addFamilyMember, inviteFamilyMember, removeFamilyMember, acceptFamilyInvite, declineFamilyInvite, invitationFor,
  formerFamilyMembers, restoreFamilyMember,
} from '/imports/common/server/members/family';

// A family as its payer keeps it in the app: members added by name at once,
// an email only ever as an invitation, joined when its owner says yes.
// Raw inserts for the fixtures; the functions under test go through the schema.
const prefix = 'fam-';
const raw = (c) => c.rawCollection();
const memberEnd = new Date(Date.now() + 200 * 86400000);
const opts = { userId: 'u1' };

const user = (id, email) => ({ _id: `${prefix}${id}`, emails: [{ address: email, verified: true }] });

describe('family members added by name', function () {
  beforeEach(async function () {
    await cleanUp();
    await raw(Members).insertMany([
      { _id: `${prefix}payer`, mid: '99001', name: 'Pia Förälder', email: 'fam-payer@example.org', family: true, member: memberEnd },
      { _id: `${prefix}single`, mid: '99002', name: 'Sam Ensam', email: 'fam-single@example.org' },
      { _id: `${prefix}own`, mid: '99003', name: 'Olle Egen', email: 'fam-own@example.org' },
      { _id: `${prefix}other`, mid: '99004', name: 'Otto Annan', email: 'fam-other@example.org', family: true, member: memberEnd },
    ]);
  });

  const cleanUp = async () => {
    const ids = (await raw(Members).find({ $or: [
      { _id: { $regex: `^${prefix}` } }, { infamily: { $regex: `^${prefix}` } }, { 'addedBy.payerId': { $regex: `^${prefix}` } }, { email: /^fam-/ },
    ] }).toArray()).map((m) => m._id);
    await raw(GroupMemberships).deleteMany({ $or: [{ memberId: { $in: ids } }, { _id: { $regex: `^${prefix}` } }] });
    await raw(Members).deleteMany({ _id: { $in: ids } });
    await raw(Invites).deleteMany({ $or: [{ infamily: { $regex: `^${prefix}` } }, { email: /^fam-/ }] });
  };
  afterEach(async function () { await cleanUp(); });

  it('adds one by name, in the family with its dates, and never sets an email given', async function () {
    const id = await addFamilyMember(`${prefix}payer`, { name: 'Lilla Barnet', birthyear: 2018, email: 'fam-child@example.org' }, opts);
    const child = await Members.findOneAsync(id);
    assert.strictEqual(child.infamily, `${prefix}payer`);
    assert.strictEqual(child.birthyear, 2018);
    assert.strictEqual(child.email, undefined);
    assert.strictEqual(child.member.getTime(), memberEnd.getTime());
    // Where it comes from, for good.
    assert.strictEqual(child.addedBy.payerId, `${prefix}payer`);
    assert.ok(child.addedBy.at instanceof Date);
    // The address is an invitation, for that member.
    const invite = await Invites.findOneAsync({ email: 'fam-child@example.org' });
    assert.strictEqual(invite.memberId, id);
    assert.strictEqual(invite.infamily, `${prefix}payer`);
  });

  it('keeps to four, and lets only the payer add', async function () {
    for (const name of ['A', 'B', 'C', 'D']) await addFamilyMember(`${prefix}payer`, { name }, opts);
    await assert.rejects(addFamilyMember(`${prefix}payer`, { name: 'E' }, opts), /family-full/);
    await assert.rejects(addFamilyMember(`${prefix}single`, { name: 'F' }, opts), /not-payer/);
    const child = await Members.findOneAsync({ infamily: `${prefix}payer` });
    await assert.rejects(addFamilyMember(child._id, { name: 'G' }, opts), /not-payer/);
  });

  it('one without a member of their own says yes and becomes the member added', async function () {
    const id = await addFamilyMember(`${prefix}payer`, { name: 'Stora Barnet' }, opts);
    await inviteFamilyMember(`${prefix}payer`, id, 'fam-big@example.org', opts);
    const login = user('big', 'fam-big@example.org');
    assert.strictEqual((await invitationFor(login, null)).memberName, 'Stora Barnet');
    await acceptFamilyInvite(login, null, opts);
    assert.strictEqual((await memberForUser(login))._id, id);
    assert.strictEqual(await Invites.findOneAsync({ memberId: id }), undefined);
  });

  it('one with a member of their own says yes: the added one is merged into it, which joins the family', async function () {
    const id = await addFamilyMember(`${prefix}payer`, { name: 'Olle', birthyear: 2010, email: 'fam-own@example.org' }, opts);
    await raw(GroupMemberships).insertOne({ _id: `${prefix}gm`, groupId: `${prefix}group`, memberId: id, state: 'active', requestedAt: new Date() });
    const own = await Members.findOneAsync(`${prefix}own`);
    await acceptFamilyInvite(user('own', 'fam-own@example.org'), own, opts);
    const after = await Members.findOneAsync(`${prefix}own`);
    assert.strictEqual(after.infamily, `${prefix}payer`);
    assert.strictEqual(after.name, 'Olle Egen');
    assert.strictEqual(after.birthyear, 2010);
    assert.strictEqual(await Members.findOneAsync(id), undefined);
    assert.strictEqual((await raw(GroupMemberships).findOne({ _id: `${prefix}gm` })).memberId, `${prefix}own`);
  });

  it('stops the payer of a family of their own, and one whose address the invitation is not to', async function () {
    await addFamilyMember(`${prefix}other`, { name: 'Ottos barn' }, opts);
    await addFamilyMember(`${prefix}payer`, { name: 'Otto', email: 'fam-other@example.org' }, opts);
    await assert.rejects(acceptFamilyInvite(user('other', 'fam-other@example.org'), await Members.findOneAsync(`${prefix}other`), opts), /own-family/);
    await assert.rejects(acceptFamilyInvite(user('stranger', 'fam-stranger@example.org'), null, opts), /no-invite/);
  });

  it('an invitation from before, to one with a member of their own, joins it as before', async function () {
    await raw(Invites).insertOne({ _id: `${prefix}old`, email: 'fam-single@example.org', infamily: `${prefix}payer` });
    await acceptFamilyInvite(user('single', 'fam-single@example.org'), await Members.findOneAsync(`${prefix}single`), opts);
    assert.strictEqual((await Members.findOneAsync(`${prefix}single`)).infamily, `${prefix}payer`);
  });

  it('saying no leaves the member added without an email; taking one out drops its invitation', async function () {
    const id = await addFamilyMember(`${prefix}payer`, { name: 'Nej Barnet', email: 'fam-no@example.org' }, opts);
    await declineFamilyInvite(user('no', 'fam-no@example.org'), null, opts);
    assert.strictEqual(await Invites.findOneAsync({ memberId: id }), undefined);
    assert.strictEqual((await Members.findOneAsync(id)).infamily, `${prefix}payer`);
    await inviteFamilyMember(`${prefix}payer`, id, 'fam-no2@example.org', opts);
    // Never logged in, nothing refers to it: removed altogether, with its invitation.
    assert.deepStrictEqual(await removeFamilyMember(`${prefix}payer`, id, opts), { removed: true });
    assert.strictEqual(await Members.findOneAsync(id), undefined);
    assert.strictEqual(await Invites.findOneAsync({ memberId: id }), undefined);
  });

  it('keeps one taken out that has an email, or that something refers to, out of the family', async function () {
    const referred = await addFamilyMember(`${prefix}payer`, { name: 'Gruppbarnet' }, opts);
    await raw(GroupMemberships).insertOne({ _id: `${prefix}gm2`, groupId: `${prefix}group`, memberId: referred, state: 'active', requestedAt: new Date() });
    assert.deepStrictEqual(await removeFamilyMember(`${prefix}payer`, referred, opts), { removed: false });
    assert.strictEqual((await Members.findOneAsync(referred)).infamily, undefined);
    // Kept, it is a former family member of the payer's, who may put it back.
    assert.deepStrictEqual((await formerFamilyMembers(`${prefix}payer`)).map((m) => m._id), [referred]);
    await assert.rejects(restoreFamilyMember(`${prefix}other`, referred, opts), /not-former/);
    await restoreFamilyMember(`${prefix}payer`, referred, opts);
    assert.strictEqual((await Members.findOneAsync(referred)).infamily, `${prefix}payer`);
    assert.deepStrictEqual(await formerFamilyMembers(`${prefix}payer`), []);
    const joined = await addFamilyMember(`${prefix}payer`, { name: 'Ja Barnet', email: 'fam-yes@example.org' }, opts);
    await acceptFamilyInvite(user('yes', 'fam-yes@example.org'), null, opts);
    assert.deepStrictEqual(await removeFamilyMember(`${prefix}payer`, joined, opts), { removed: false });
    assert.strictEqual((await Members.findOneAsync(joined)).email, 'fam-yes@example.org');
  });
});

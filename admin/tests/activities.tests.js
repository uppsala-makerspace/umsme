import assert from 'assert';
import { Groups } from '/imports/common/collections/groups';
import { Workshops } from '/imports/common/collections/workshops';
import { GroupMemberships } from '/imports/common/collections/groupMemberships';
import { Members } from '/imports/common/collections/members';
import { Activities } from '/imports/common/collections/activities';
import { Events } from '/imports/common/collections/events';
import { Categories } from '/imports/common/collections/categories';
import { AuditLog } from '/imports/common/collections/auditLog';
import { createActivity, updateActivity, removeActivity } from '/imports/common/server/activities/activities';
import { createEvent, updateEvent, removeEvent } from '/imports/common/server/activities/events';
import { createCategory, updateCategory, removeCategory } from '/imports/common/server/categories';

const prefix = 'acttest-';
const userId = `${prefix}user`;
const alice = `${prefix}alice`;
const bob = `${prefix}bob`;
const board = { userId, isAdminish: true };
const member = { userId, isAdminish: false };
const start = new Date('2026-11-05T17:00:00Z');

const rejects = (promise, error) => assert.rejects(promise, (e) => e.error === error);

const cleanup = async () => {
  await Events.removeAsync({ createdBy: userId });
  await Activities.removeAsync({ createdBy: userId });
  await Categories.removeAsync({ 'name.sv': { $regex: `^${prefix}` } });
  await GroupMemberships.removeAsync({ memberId: { $regex: `^${prefix}` } });
  await Groups.removeAsync({ 'name.sv': { $regex: `^${prefix}` } });
  await Members.removeAsync({ _id: { $regex: `^${prefix}` } });
  await AuditLog.removeAsync({ userId });
};

describe('activities and events', function () {
  let groupId;
  let otherGroupId;

  before(async function () {
    await cleanup();
    await Members.insertAsync({ _id: alice, mid: 'A1', name: 'Alice Aktivitet', email: `${alice}@example.org` });
    await Members.insertAsync({ _id: bob, mid: 'A2', name: 'Bob Aktivitet', email: `${bob}@example.org` });
    groupId = await Groups.insertAsync({ name: { sv: `${prefix}Styrgrupp` }, type: 'steering' });
    otherGroupId = await Groups.insertAsync({ name: { sv: `${prefix}Annan` }, type: 'function' });
    await GroupMemberships.insertAsync({ groupId, memberId: alice, state: 'active', requestedAt: new Date() });
    await GroupMemberships.insertAsync({ groupId, memberId: bob, state: 'pending', requestedAt: new Date() });
  });

  after(cleanup);

  describe('activities', function () {
    it('creates, updates and records an activity', async function () {
      const id = await createActivity({ name: { sv: ' Intro ', en: '' }, groupId, durationMinutes: 90, participants: 'anyone' }, { userId });
      const created = await Activities.findOneAsync(id);
      assert.deepStrictEqual(created.name, { sv: 'Intro' });
      assert.strictEqual(created.participants, 'anyone');
      // Only anyone, members or lab members; none is anyone on an activity.
      await rejects(createActivity({ name: { sv: 'Fel' }, participants: 'everyone' }, { userId }), 'bad-participants');
      assert.strictEqual((await Activities.findOneAsync(await createActivity({ name: { sv: 'Ingen' } }, { userId }))).participants, 'anyone');
      assert.strictEqual(created.hostsPublished, false, 'an activity says yes or no: unset is no');
      assert.strictEqual(created.createdBy, userId);
      await updateActivity(id, { name: { sv: 'Intro', en: 'Intro' }, groupId }, { userId, expectedUpdatedAt: created.updatedAt });
      const updated = await Activities.findOneAsync(id);
      assert.strictEqual(updated.name.en, 'Intro');
      assert.strictEqual(updated.durationMinutes, undefined);
      assert.strictEqual(await AuditLog.find({ docId: id }).countAsync(), 2);
    });

    it('lets every group member book its events unless it says otherwise', async function () {
      const open = await createActivity({ name: { sv: 'Öppen' } }, { userId });
      assert.strictEqual((await Activities.findOneAsync(open)).eventBookers, 'groupMembers');
      const kept = await createActivity({ name: { sv: 'Styrd' }, eventBookers: 'activityEditors' }, { userId });
      assert.strictEqual((await Activities.findOneAsync(kept)).eventBookers, 'activityEditors');
      await rejects(createActivity({ name: { sv: 'Fel' }, eventBookers: 'anyone' }, { userId }), 'bad-value');
    });

    it('keeps its usual times, which make its duration', async function () {
      const id = await createActivity({ name: { sv: 'Kvällskurs' }, startsAt: '18.30', endsAt: '21', durationMinutes: 45 }, { userId });
      const activity = await Activities.findOneAsync(id);
      assert.deepStrictEqual([activity.startsAt, activity.endsAt, activity.durationMinutes], ['18:30', '21:00', 150]);
      await rejects(createActivity({ name: { sv: 'Baklänges' }, startsAt: '21:00', endsAt: '18:00' }, { userId }), 'bad-value');
      await rejects(createActivity({ name: { sv: 'Fel' }, startsAt: '25:00' }, { userId }), 'bad-value');
    });

    it('needs a Swedish name, and refuses what does not exist', async function () {
      await rejects(createActivity({ name: { en: 'Intro' } }, { userId }), 'bad-name');
      await rejects(createActivity({ name: { sv: 'Intro' }, groupId: 'nope' }, { userId }), 'not-found');
      await rejects(createActivity({ name: { sv: 'Intro' }, categoryId: 'nope' }, { userId }), 'not-found');
      await rejects(createActivity({ name: { sv: 'Intro' }, durationMinutes: 1.5 }, { userId }), 'bad-value');
    });

    it('is held in Swedish, English, either as those who come need, or both, or does not say', async function () {
      const id = await createActivity({ name: { sv: 'Språk' }, language: 'en' }, { userId });
      assert.strictEqual((await Activities.findOneAsync(id)).language, 'en');
      const { updatedAt } = await Activities.findOneAsync(id);
      await updateActivity(id, { name: { sv: 'Språk' }, language: '' }, { userId, expectedUpdatedAt: updatedAt });
      assert.strictEqual('language' in (await Activities.findOneAsync(id)), false);
      for (const language of ['sv', 'svOrEn', 'svAndEn']) {
        await updateActivity(id, { name: { sv: 'Språk' }, language }, { userId });
        assert.strictEqual((await Activities.findOneAsync(id)).language, language);
      }
      await rejects(createActivity({ name: { sv: 'Fel' }, language: 'de' }, { userId }), 'bad-language');
    });

    it('refuses an update on a version someone else changed', async function () {
      const id = await createActivity({ name: { sv: 'Konflikt' } }, { userId });
      await rejects(updateActivity(id, { name: { sv: 'X' } }, { userId, expectedUpdatedAt: new Date(0) }), 'conflict');
    });

    it('takes its events along to a new group, and is not removed while it has them', async function () {
      const id = await createActivity({ name: { sv: 'Flytt' }, groupId }, { userId });
      const eventId = await createEvent({ activityId: id, start, end: new Date(start.getTime() + 3600000) }, board);
      assert.strictEqual((await Events.findOneAsync(eventId)).groupId, groupId);
      await updateActivity(id, { name: { sv: 'Flytt' }, groupId: otherGroupId }, { userId });
      assert.strictEqual((await Events.findOneAsync(eventId)).groupId, otherGroupId);
      await updateActivity(id, { name: { sv: 'Flytt' } }, { userId });
      assert.strictEqual((await Events.findOneAsync(eventId)).groupId, undefined);
      await rejects(removeActivity(id, { userId }), 'in-use');
      await removeEvent(eventId, { userId });
      await removeActivity(id, { userId });
      assert.strictEqual(await Activities.findOneAsync(id), undefined);
    });
  });

  describe('events', function () {
    let activityId;
    before(async function () {
      activityId = await createActivity({ name: { sv: 'Pyssel' }, groupId, durationMinutes: 120 }, { userId });
    });

    it("counts the end from the duration, its own or the activity's", async function () {
      const fromActivity = await createEvent({ activityId, start }, member);
      assert.strictEqual((await Events.findOneAsync(fromActivity)).end.getTime(), start.getTime() + 120 * 60000);
      const own = await createEvent({ activityId, start, durationMinutes: 30 }, member);
      assert.strictEqual((await Events.findOneAsync(own)).end.getTime(), start.getTime() + 30 * 60000);
      await rejects(createEvent({ name: { sv: 'Fritt' }, start }, board), 'bad-end');
      await rejects(createEvent({ activityId, start, end: start }, board), 'bad-end');
    });

    it('leaves what is not set to the activity', async function () {
      const id = await createEvent({ activityId, start, participants: null, published: false, hostsPublished: true }, member);
      const event = await Events.findOneAsync(id);
      assert.strictEqual(event.name, undefined);
      assert.strictEqual('participants' in event, false);
      assert.strictEqual('language' in event, false);
      assert.strictEqual('hostsPublished' in (await Events.findOneAsync(await createEvent({ activityId, start, hostsPublished: null }, member))), false);
      assert.strictEqual(event.hostsPublished, true);
      assert.strictEqual(event.published, false);
      assert.strictEqual(event.status, 'confirmed');
    });

    it('keeps the hosts to the group’s active members, unless board or admin choose', async function () {
      const id = await createEvent({ activityId, start, hostMemberIds: [alice, alice] }, member);
      assert.deepStrictEqual((await Events.findOneAsync(id)).hostMemberIds, [alice]);
      await rejects(createEvent({ activityId, start, hostMemberIds: [bob] }, member), 'bad-host');
      await rejects(createEvent({ activityId, start, hostMemberIds: ['nobody'] }, board), 'not-found');
      const chosen = await createEvent({ activityId, start, hostMemberIds: [bob] }, board);
      await rejects(updateEvent(chosen, { activityId, start, hostMemberIds: [bob] }, member), 'bad-host');
    });

    it('lets a free-standing event have its own group, or the association', async function () {
      await rejects(createEvent({ start, durationMinutes: 60 }, board), 'bad-name');
      const own = await createEvent({ name: { sv: 'Städdag' }, groupId, start, durationMinutes: 60, hostMemberIds: [alice] }, member);
      assert.strictEqual((await Events.findOneAsync(own)).groupId, groupId);
      const association = await createEvent({ name: { sv: 'Årsmöte' }, start, durationMinutes: 60 }, board);
      assert.strictEqual((await Events.findOneAsync(association)).groupId, undefined);
      await rejects(createEvent({ name: { sv: 'Årsmöte' }, start, durationMinutes: 60, hostMemberIds: [alice] }, member), 'bad-host');
    });

    it('cancels, and refuses an unknown status', async function () {
      const id = await createEvent({ activityId, start }, member);
      await updateEvent(id, { activityId, start, status: 'cancelled' }, member);
      assert.strictEqual((await Events.findOneAsync(id)).status, 'cancelled');
      await rejects(updateEvent(id, { activityId, start, status: 'maybe' }, member), 'bad-status');
    });
  });

  describe('categories', function () {
    it('creates, updates, and is not removed while used', async function () {
      const id = await createCategory({ name: { sv: `${prefix}Kurs` }, sortOrder: 2 }, { userId });
      await updateCategory(id, { name: { sv: `${prefix}Kurs`, en: 'Course' } }, { userId });
      const category = await Categories.findOneAsync(id);
      assert.deepStrictEqual([category.name.en, category.sortOrder], ['Course', undefined]);
      const activityId = await createActivity({ name: { sv: 'Kursen' }, categoryId: id }, { userId });
      await rejects(removeCategory(id, { userId }), 'in-use');
      await Activities.removeAsync(activityId);
      await removeCategory(id, { userId });
      assert.strictEqual(await Categories.findOneAsync(id), undefined);
      await rejects(createCategory({ name: { en: 'Course' } }, { userId }), 'bad-name');
    });

    it('takes its slug from the Swedish name unless given one, unique and well formed', async function () {
      const id = await createCategory({ name: { sv: `${prefix}Trä & Öppet hus` } }, { userId });
      assert.strictEqual((await Categories.findOneAsync(id)).slug, `${prefix}tra-oppet-hus`);
      const own = await createCategory({ name: { sv: `${prefix}Annan` }, slug: `${prefix}egen` }, { userId });
      assert.strictEqual((await Categories.findOneAsync(own)).slug, `${prefix}egen`);
      await rejects(createCategory({ name: { sv: `${prefix}Tredje` }, slug: `${prefix}egen` }, { userId }), 'slug-taken');
      await rejects(createCategory({ name: { sv: `${prefix}Tredje` }, slug: 'Med Mellanslag' }, { userId }), 'bad-slug');
      // Saving a category again keeps its own slug without colliding with itself.
      await updateCategory(own, { name: { sv: `${prefix}Annan`, en: 'Other' }, slug: `${prefix}egen` }, { userId });
      await Categories.removeAsync({ _id: { $in: [id, own] } });
    });

    it('is not removed while a group or a workshop has it', async function () {
      const id = await createCategory({ name: { sv: `${prefix}Ämne` } }, { userId });
      const tagged = await Groups.insertAsync({ name: { sv: `${prefix}Kategoriserad` }, type: 'function', categoryIds: [id] });
      await rejects(removeCategory(id, { userId }), 'in-use');
      await Groups.removeAsync(tagged);
      const workshopId = await Workshops.insertAsync({ name: { sv: `${prefix}Verkstad` }, kind: 'workshop', status: 'forming', categoryIds: [id] });
      await rejects(removeCategory(id, { userId }), 'in-use');
      await Workshops.removeAsync(workshopId);
      await removeCategory(id, { userId });
    });
  });
});

describe('participants migration', function () {
  const mig = 'partmig-';
  after(async function () {
    await Activities.rawCollection().deleteMany({ _id: { $regex: `^${mig}` } });
    await Events.rawCollection().deleteMany({ _id: { $regex: `^${mig}` } });
  });

  it('makes membersOnly participants: on an activity always, on an event only where it had its own', async function () {
    const { membersOnlyToParticipants } = await import('../server/migrations');
    const activities = Activities.rawCollection();
    const events = Events.rawCollection();
    await activities.insertMany([
      { _id: `${mig}yes`, name: { sv: 'Ja' }, membersOnly: true },
      { _id: `${mig}no`, name: { sv: 'Nej' }, membersOnly: false },
      { _id: `${mig}none`, name: { sv: 'Inget' } },
      { _id: `${mig}lab`, name: { sv: 'Labb' }, participants: 'lab' },
    ]);
    await events.insertMany([
      { _id: `${mig}eyes`, start: new Date(), membersOnly: true },
      { _id: `${mig}eno`, start: new Date(), membersOnly: false },
      { _id: `${mig}enone`, start: new Date() },
    ]);
    await membersOnlyToParticipants();
    const of = async (collection, id) => collection.findOne({ _id: `${mig}${id}` });
    assert.strictEqual((await of(activities, 'yes')).participants, 'members');
    assert.strictEqual((await of(activities, 'no')).participants, 'anyone');
    assert.strictEqual((await of(activities, 'none')).participants, 'anyone');
    assert.strictEqual((await of(activities, 'lab')).participants, 'lab');
    assert.strictEqual('membersOnly' in (await of(activities, 'yes')), false);
    assert.strictEqual((await of(events, 'eyes')).participants, 'members');
    assert.strictEqual((await of(events, 'eno')).participants, 'anyone');
    assert.strictEqual('participants' in (await of(events, 'enone')), false);
    assert.strictEqual('membersOnly' in (await of(events, 'eno')), false);
  });
});

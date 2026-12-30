import assert from 'assert';
import { Meteor } from 'meteor/meteor';
import { Roles } from 'meteor/roles';
import { Certificates } from '/imports/common/collections/certificates';
import { todoValues, todoFields } from '/imports/common/lib/todoValues';
import '/server/methods/todo';
import { Groups } from '/imports/common/collections/groups';
import { GroupMemberships } from '/imports/common/collections/groupMemberships';
import { Members } from '/imports/common/collections/members';
import { Workshops } from '/imports/common/collections/workshops';
import { Spaces } from '/imports/common/collections/spaces';
import { makeRoutine, makeTask } from '/imports/common/server/seed/todo';
import { keepFirstUnderway, keepOffered } from '/imports/common/server/todo/tasks';
import { keepUsedChoices } from '/imports/common/server/todo/fields';
import { removeSpace, spaceLinks } from '/imports/common/server/spaces/spaces';
import { choiceType } from '/imports/common/lib/todoValues';
import { Routines } from '/imports/common/collections/routines';
import { Tasks } from '/imports/common/collections/tasks';
import { TaskLog } from '/imports/common/collections/taskLog';
import { AuditLog } from '/imports/common/collections/auditLog';
import {
  actorFor, createRoutine, updateRoutine, actOnRoutine, removeRoutine,
  createTask, taskFromRoutine, updateTask, actOnTask, removeTask,
  listView, overview, badgeCount, taskView, routineView, routineTasks, sectionView, adminList, adminDetail,
} from '/imports/common/server/todo';

const prefix = 'todotest-';
const ids = {
  anna: `${prefix}anna`, // in the steering group
  erik: `${prefix}erik`, // in the activity group under it
  olle: `${prefix}olle`, // in no group
  board: `${prefix}board`,
  passive: `${prefix}passive`, // not an active member of the association
};

const rejects = (promise, error) => assert.rejects(promise, (e) => e.error === error);

const cleanup = async () => {
  const memberIds = Object.values(ids);
  const taskIds = (await Tasks.find({ createdByMemberId: { $in: memberIds } }).fetchAsync()).map((t) => t._id);
  const routineIds = (await Routines.find({ createdByMemberId: { $in: memberIds } }).fetchAsync()).map((r) => r._id);
  await TaskLog.removeAsync({ $or: [{ taskId: { $in: taskIds } }, { routineId: { $in: routineIds } }] });
  await Tasks.removeAsync({ _id: { $in: taskIds } });
  await Routines.removeAsync({ _id: { $in: routineIds } });
  await Workshops.removeAsync({ 'name.sv': { $regex: `^${prefix}` } });
  await GroupMemberships.removeAsync({ memberId: { $in: memberIds } });
  await Groups.removeAsync({ 'name.sv': { $regex: `^${prefix}` } });
  await Members.removeAsync({ _id: { $in: memberIds } });
  await AuditLog.removeAsync({ userId: { $regex: `^${prefix}` } });
  await Certificates.removeAsync({ 'name.sv': { $regex: `^${prefix}` } });
  await Spaces.removeAsync({ 'name.sv': { $regex: `^${prefix}` } });
  await Meteor.users.removeAsync({ _id: { $regex: `^${prefix}` } });
};

describe('todo: routines and tasks', function () {
  let steering;
  let activityGroup;
  let workshopId;
  const actors = {};
  const as = (key) => actors[key];
  const complete = (over = {}) => ({
    name: `${prefix}Tömma spånsugen`, instruction: 'Byt säcken under sugen', estimate: '15m', level: 'anyone',
    checklist: ['Stäng av sugen', 'Byt säck'], ...over,
  });

  before(async function () {
    await cleanup();
    for (const [key, _id] of Object.entries(ids)) {
      await Members.insertAsync({ _id, mid: `T-${key}`, name: `${key} Testsson`, email: `${_id}@example.org` });
    }
    steering = await Groups.insertAsync({ name: { sv: `${prefix}Styrgrupp trä` }, type: 'steering' });
    activityGroup = await Groups.insertAsync({ name: { sv: `${prefix}Sluggruppen` }, type: 'responsibility', parentGroupId: steering });
    workshopId = await Workshops.insertAsync({ name: { sv: `${prefix}Träverkstaden` }, groupId: steering, status: 'established' });
    await GroupMemberships.insertAsync({ groupId: steering, memberId: ids.anna, state: 'active', requestedAt: new Date() });
    await GroupMemberships.insertAsync({ groupId: activityGroup, memberId: ids.erik, state: 'active', requestedAt: new Date() });
    const make = async (key, { isAdminish = false, active = true } = {}) => {
      actors[key] = await actorFor({ member: await Members.findOneAsync(ids[key]), userId: `${prefix}u-${key}`, isAdminish, active });
    };
    await make('anna');
    await make('erik');
    await make('olle');
    await make('board', { isAdminish: true });
    await make('passive', { active: false });
  });

  after(cleanup);

  const logTypes = async (subject) => (await TaskLog.find(subject, { sort: { at: 1 } }).fetchAsync()).map((l) => l.type);

  describe('creating', function () {
    it('saves a draft only with name, instruction, time and level', async function () {
      await rejects(createTask({ name: 'x' }, { mode: 'draft' }, as('olle')), 'incomplete');
      const id = await createTask(complete({ checklist: [] }), { mode: 'draft' }, as('olle'));
      const task = await Tasks.findOneAsync(id);
      assert.strictEqual(task.status, 'draft');
      assert.strictEqual(task.confirmation, 'none');
      assert.strictEqual(task.createdByMemberId, ids.olle);
      assert.deepStrictEqual(await logTypes({ taskId: id }), ['created']);
    });

    it('keeps a proposal of no group without one, shown at no area', async function () {
      const id = await createTask(complete({ name: `${prefix}Ingen grupp` }), { mode: 'propose' }, as('olle'));
      assert.strictEqual((await Tasks.findOneAsync(id)).groupId, undefined);
      const row = (await listView('proposed', as('olle'), { search: 'Ingen grupp' })).rows.find((r) => r._id === id);
      assert.strictEqual(row.workshopId, null);
    });

    it('lets only those who manage the group publish, and only when complete', async function () {
      await rejects(createTask(complete({ groupId: steering }), { mode: 'post' }, as('olle')), 'not-allowed');
      await rejects(createTask(complete({ groupId: steering, level: 'experienced' }), { mode: 'post' }, as('anna')), 'incomplete');
      const open = await createTask(complete({ groupId: steering }), { mode: 'post' }, as('anna'));
      assert.strictEqual((await Tasks.findOneAsync(open)).status, 'open');
      // The steering group above manages its activity groups' tasks too.
      const mine = await createTask(complete({ groupId: activityGroup }), { mode: 'self' }, as('anna'));
      const task = await Tasks.findOneAsync(mine);
      assert.deepStrictEqual([task.status, task.takenByMemberId], ['inProgress', ids.anna]);
      await rejects(createTask(complete({ groupId: steering }), { mode: 'post' }, as('erik')), 'not-allowed');
    });

    it('refuses those who are not active members', async function () {
      await rejects(createTask(complete(), { mode: 'draft' }, as('passive')), 'not-allowed');
    });

    it('names as whom to ask only a member of the group, unless board', async function () {
      const own = complete({ groupId: steering, level: 'own', doneMeans: 'En ny hylla' });
      await rejects(createTask({ ...own, contactMemberId: ids.olle }, { mode: 'post' }, as('anna')), 'bad-contact');
      await createTask({ ...own, contactMemberId: ids.anna }, { mode: 'post' }, as('anna'));
      await createTask({ ...own, contactMemberId: ids.olle }, { mode: 'post' }, as('board'));
    });

    it('lets only those who manage the group name whom to ask, and see whom', async function () {
      const proposal = complete({ groupId: steering });
      await rejects(createTask({ ...proposal, contactMemberId: ids.anna }, { mode: 'propose' }, as('erik')), 'not-allowed');
      const id = await createTask(proposal, { mode: 'propose' }, as('erik'));
      // Its group may; taken back as a draft, the proposer may change the rest.
      await updateTask(id, { ...proposal, contactMemberId: ids.anna }, as('anna'));
      await actOnTask(id, 'withdraw', {}, as('erik'));
      await rejects(updateTask(id, { ...proposal, contactMemberId: ids.olle }, as('erik')), 'not-allowed');
      await updateTask(id, { ...proposal, contactMemberId: ids.anna, name: `${prefix}Ändrat förslag` }, as('erik'));
      assert.strictEqual((await Tasks.findOneAsync(id)).contactMemberId, ids.anna);
    });
  });

  describe('a task’s way', function () {
    it('goes from proposal to approved, taken, completed, returned and confirmed', async function () {
      const id = await createTask(complete({ groupId: steering, confirmation: 'after' }), { mode: 'propose' }, as('olle'));
      await rejects(actOnTask(id, 'approve', {}, as('olle')), 'not-allowed');
      await actOnTask(id, 'approve', {}, as('anna'));
      assert.strictEqual((await Tasks.findOneAsync(id)).status, 'open');
      await rejects(actOnTask(id, 'done', {}, as('olle')), 'not-allowed', 'Gjort is not for what must be confirmed');
      await actOnTask(id, 'take', {}, as('olle'));
      await rejects(actOnTask(id, 'take', {}, as('erik')), 'not-allowed');
      await actOnTask(id, 'complete', { comment: 'Klart' }, as('olle'));
      let task = await Tasks.findOneAsync(id);
      assert.deepStrictEqual([task.status, task.doneByMemberId], ['toConfirm', ids.olle]);
      await rejects(actOnTask(id, 'return', {}, as('anna')), 'bad-value', 'say what is missing');
      await actOnTask(id, 'return', { comment: 'Kvittot saknas' }, as('anna'));
      task = await Tasks.findOneAsync(id);
      assert.deepStrictEqual([task.status, task.takenByMemberId], ['inProgress', ids.olle]);
      await actOnTask(id, 'comment', { comment: 'Kvittot uppladdat' }, as('olle'));
      await actOnTask(id, 'complete', {}, as('olle'));
      await actOnTask(id, 'confirm', {}, as('anna'));
      task = await Tasks.findOneAsync(id);
      assert.strictEqual(task.status, 'done');
      assert.strictEqual(task.takenByMemberId, undefined);
      assert.deepStrictEqual(await logTypes({ taskId: id }),
        ['proposed', 'approved', 'took', 'completed', 'returned', 'comment', 'completed', 'confirmed']);
    });

    it('marks a row as one’s own: taken, then done and waiting', async function () {
      const name = `${prefix}Min egen`;
      const id = await createTask(complete({ groupId: activityGroup, name, confirmation: 'after' }), { mode: 'self' }, as('anna'));
      const rowFor = async (who) => (await listView('all', as(who), { search: 'Min egen' })).rows.find((r) => r._id === id);
      assert.strictEqual((await rowFor('anna')).mine, true, 'taken by anna');
      assert.strictEqual((await rowFor('olle')).mine, false, 'not olle’s');
      await actOnTask(id, 'complete', {}, as('anna'));
      assert.strictEqual((await rowFor('anna')).mine, true, 'done by anna, waiting');
      assert.strictEqual((await taskView(id, as('anna'))).mine, true);
      assert.strictEqual((await taskView(id, as('olle'))).mine, false);
    });

    it('lets others help with a shared task: complete for all, release to a helper, leave', async function () {
      await rejects(actOnTask(await createTask(complete({ groupId: activityGroup }), { mode: 'self' }, as('anna')), 'help', {}, as('olle')),
        'not-allowed', 'one at a time');
      const shared = complete({ groupId: activityGroup, sharing: 'shared', name: `${prefix}Sortera virket` });
      const id = await createTask(shared, { mode: 'self' }, as('anna'));
      await actOnTask(id, 'help', {}, as('olle'));
      await actOnTask(id, 'help', {}, as('erik'));
      await rejects(actOnTask(id, 'help', {}, as('olle')), 'not-allowed', 'already helping');
      await actOnTask(id, 'leave', {}, as('erik'));
      let task = await Tasks.findOneAsync(id);
      assert.deepStrictEqual([task.takenByMemberId, task.helperMemberIds], [ids.anna, [ids.olle]]);
      const row = (await listView('mine', as('olle'), { search: 'Sortera virket' })).rows.find((r) => r._id === id);
      assert.deepStrictEqual([row.mine, row.others], [true, ['anna Testsson']]);
      // Released, the helper goes on with it.
      await actOnTask(id, 'release', {}, as('anna'));
      task = await Tasks.findOneAsync(id);
      assert.deepStrictEqual([task.status, task.takenByMemberId, task.helperMemberIds], ['inProgress', ids.olle, []]);
      await actOnTask(id, 'help', {}, as('anna'));
      // A helper says it is done, for both.
      await actOnTask(id, 'complete', {}, as('anna'));
      task = await Tasks.findOneAsync(id);
      assert.deepStrictEqual([task.status, task.doneByMemberId, task.helperMemberIds], ['done', ids.anna, [ids.olle]]);
      const done = (await listView('mine', as('olle'), { search: 'Sortera virket' })).rows.find((r) => r._id === id);
      assert.strictEqual(done.mine, true, 'done by both');
      assert.deepStrictEqual(await logTypes({ taskId: id }),
        ['took', 'helped', 'helped', 'left', 'released', 'helped', 'completed']);
    });

    it('never loses a helper to a Klar at the same moment', async function () {
      const id = await createTask(complete({ groupId: activityGroup, sharing: 'shared', name: `${prefix}Samtidigt` }), { mode: 'self' }, as('anna'));
      const [help, done] = await Promise.allSettled([actOnTask(id, 'help', {}, as('olle')), actOnTask(id, 'complete', {}, as('anna'))]);
      const task = await Tasks.findOneAsync(id);
      if (help.status === 'fulfilled' && done.status === 'fulfilled') {
        assert.ok((task.helperMemberIds || []).includes(ids.olle), 'helped and done: credited');
      }
      assert.ok(help.status === 'fulfilled' || done.status === 'fulfilled');
    });

    it('lets one do it oneself only holding what it requires', async function () {
      const certificate = await Certificates.insertAsync({ name: { sv: `${prefix}CNC` } });
      const cnc = complete({ groupId: steering, requiredCertificateId: certificate, name: `${prefix}Fräsa` });
      await rejects(createTask(cnc, { mode: 'self' }, as('anna')), 'not-allowed');
      const draft = await createTask(cnc, { mode: 'draft' }, as('anna'));
      assert.ok(!(await taskView(draft, as('anna'))).actions.includes('doSelf'));
      const proposal = await createTask({ ...cnc, selfAssign: true }, { mode: 'propose' }, as('olle'));
      await actOnTask(proposal, 'approve', {}, as('anna'));
      const task = await Tasks.findOneAsync(proposal);
      assert.deepStrictEqual([task.status, task.takenByMemberId], ['open', undefined], 'open, as the proposer lacks it');
    });

    it('refuses an edit the task changed under, rather than losing it', async function () {
      const id = await createTask(complete({ groupId: steering, name: `${prefix}Ändras` }), { mode: 'post' }, as('anna'));
      const name = `${prefix}Ändrad`;
      const [edit] = await Promise.allSettled([
        updateTask(id, { ...complete({ name }), groupId: steering }, as('anna')),
        actOnTask(id, 'take', {}, as('olle')),
      ]);
      const task = await Tasks.findOneAsync(id);
      if (edit.status === 'fulfilled') assert.strictEqual(task.name, name, 'said saved: saved');
      else {
        assert.strictEqual(edit.reason.error, 'conflict');
        assert.ok(!(await logTypes({ taskId: id })).includes('edited'), 'no edit logged');
      }
    });

    it('gives an approved proposal to its proposer when they want to do it', async function () {
      const id = await createTask({ ...complete({ groupId: steering }), selfAssign: true }, { mode: 'propose' }, as('olle'));
      await actOnTask(id, 'approve', {}, as('anna'));
      const task = await Tasks.findOneAsync(id);
      assert.deepStrictEqual([task.status, task.takenByMemberId], ['inProgress', ids.olle]);
    });

    it('sends a rejected proposal back as a draft, and lets board assign one of no group', async function () {
      const id = await createTask(complete(), { mode: 'propose' }, as('olle'));
      await rejects(actOnTask(id, 'approve', {}, as('board')), 'not-allowed', 'no group to approve it yet');
      await rejects(actOnTask(id, 'assign', { groupId: steering }, as('anna')), 'not-allowed');
      await actOnTask(id, 'assign', { groupId: steering }, as('board'));
      await actOnTask(id, 'reject', { comment: 'Finns redan' }, as('anna'));
      const task = await Tasks.findOneAsync(id);
      assert.deepStrictEqual([task.status, task.groupId], ['draft', steering]);
      await removeTask(id, as('olle'));
      assert.strictEqual(await Tasks.findOneAsync(id), undefined);
      assert.strictEqual(await TaskLog.find({ taskId: id }).countAsync(), 0);
    });

    it('makes nothing when the image given with a new one can not be stored', async function () {
      const name = `${prefix}bildfel`;
      const image = { imageBase64: 'aGVq', mimeType: 'text/plain' };
      await rejects(createTask(complete({ name, image }), { mode: 'draft' }, as('olle')), 'bad-type');
      await rejects(createRoutine(complete({ name, image }), { mode: 'draft' }, as('olle')), 'bad-type');
      assert.strictEqual(await Tasks.find({ name }).countAsync(), 0);
      assert.strictEqual(await Routines.find({ name }).countAsync(), 0);
    });

    it('lets the proposer withdraw a proposal to change it, and logs it', async function () {
      const id = await createTask(complete({ groupId: steering }), { mode: 'propose' }, as('olle'));
      await rejects(actOnTask(id, 'withdraw', {}, as('anna')), 'not-allowed', 'only the proposer');
      await actOnTask(id, 'withdraw', {}, as('olle'));
      assert.strictEqual((await Tasks.findOneAsync(id)).status, 'draft');
      assert.ok(await TaskLog.findOneAsync({ taskId: id, type: 'withdrawn' }));
      await removeTask(id, as('olle'));
    });

    it('reports done at once, at the time given, and asks for a photo when required', async function () {
      const id = await createTask(complete({ groupId: steering, resultPhoto: 'required' }), { mode: 'post' }, as('anna'));
      await rejects(actOnTask(id, 'done', {}, as('olle')), 'photo-required');
      const plain = await createTask(complete({ groupId: steering }), { mode: 'post' }, as('anna'));
      const at = new Date(Date.now() - 3600000);
      await rejects(actOnTask(plain, 'done', { at: new Date(Date.now() + 86400000) }, as('olle')), 'time-future');
      await rejects(actOnTask(plain, 'done', { at: new Date(Date.now() - 400 * 86400000) }, as('olle')), 'time-too-old');
      await rejects(actOnTask(plain, 'done', { at: new Date(NaN) }, as('olle')), 'time-invalid');
      await actOnTask(plain, 'done', { at, comment: 'Gjort' }, as('olle'));
      const task = await Tasks.findOneAsync(plain);
      assert.deepStrictEqual([task.status, task.doneByMemberId, task.doneAt.getTime()], ['done', ids.olle, at.getTime()]);
    });

    it('releases a taken task back to open, and lets the group close one', async function () {
      const id = await createTask(complete({ groupId: steering }), { mode: 'post' }, as('anna'));
      await actOnTask(id, 'take', {}, as('olle'));
      await actOnTask(id, 'release', {}, as('olle'));
      assert.strictEqual((await Tasks.findOneAsync(id)).status, 'open');
      await rejects(actOnTask(id, 'close', {}, as('olle')), 'not-allowed');
      await actOnTask(id, 'close', { comment: 'Behövs inte' }, as('anna'));
      assert.strictEqual((await Tasks.findOneAsync(id)).status, 'closed');
    });

    it('logs which fields an edit changed, and keeps a published task complete', async function () {
      const id = await createTask(complete({ groupId: steering }), { mode: 'post' }, as('anna'));
      const before = await Tasks.findOneAsync(id);
      await rejects(updateTask(id, complete({ groupId: steering }), as('olle')), 'not-allowed');
      await rejects(updateTask(id, complete({ groupId: steering, level: 'experienced' }), as('anna')), 'incomplete');
      await updateTask(id, complete({ groupId: steering, estimate: '30m' }), as('anna'), before.updatedAt);
      await rejects(updateTask(id, complete({ groupId: steering }), as('anna'), before.updatedAt), 'conflict');
      const edit = await TaskLog.findOneAsync({ taskId: id, type: 'edited' });
      assert.deepStrictEqual(edit.fields, ['estimate']);
    });
  });

  describe('routines', function () {
    let routineId;

    before(async function () {
      routineId = await createRoutine(complete({ name: `${prefix}Sopa golvet`, groupId: steering }), { mode: 'publish' }, as('anna'));
    });

    it('makes one task of a routine taken by two at the same moment', async function () {
      const id = await createRoutine(complete({ name: `${prefix}Samtidigt tagen`, groupId: steering }), { mode: 'publish' }, as('anna'));
      const results = await Promise.allSettled([
        taskFromRoutine(id, { mode: 'take' }, as('olle')),
        taskFromRoutine(id, { mode: 'take' }, as('erik')),
      ]);
      assert.deepStrictEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
      assert.strictEqual(results.find((r) => r.status === 'rejected').reason.error, 'busy');
      assert.strictEqual(await Tasks.find({ routineId: id }).countAsync(), 1);
    });

    describe('with choices', function () {
      let toilets;
      let sewing;
      let spaces;

      before(async function () {
        spaces = [];
        for (const n of [1, 2, 3]) {
          spaces.push(await Spaces.insertAsync({ spaceId: `${prefix}wc${n}`, floor: 'floor1', name: { sv: `${prefix}Toalett ${n}` } }));
        }
        toilets = await createRoutine(complete({
          name: `${prefix}Städa en toalett`, groupId: steering, choices: spaces.map((spaceId) => ({ spaceId })),
        }), { mode: 'publish' }, as('anna'));
        sewing = await createRoutine(complete({
          name: `${prefix}Översyn av symaskin`, groupId: steering, choices: [{ label: 'Brother' }, { label: 'Husqvarna' }],
        }), { mode: 'publish' }, as('anna'));
      });

      const keysOf = async (id) => (await Routines.findOneAsync(id)).choices.map((c) => c.key);

      it('keep their keys when renamed, and refuse one both space and text, or both kinds mixed', async function () {
        const before = (await Routines.findOneAsync(sewing)).choices;
        assert.ok(before.every((c) => /^[A-Za-z0-9]+$/.test(c.key)));
        const routine = await Routines.findOneAsync(sewing);
        await updateRoutine(sewing, todoFields({ ...todoValues(routine), choices: [{ ...before[0], label: 'Brother (blå)' }, before[1]] }), as('anna'), routine.updatedAt);
        const after = (await Routines.findOneAsync(sewing)).choices;
        assert.deepStrictEqual(after.map((c) => c.key), before.map((c) => c.key));
        assert.strictEqual(after[0].label, 'Brother (blå)');
        const now = await Routines.findOneAsync(sewing);
        await rejects(updateRoutine(sewing, { ...todoFields(todoValues(now)), choices: [{ spaceId: spaces[0], label: 'x' }] }, as('anna')), 'bad-value');
        await rejects(updateRoutine(sewing, { ...todoFields(todoValues(now)), choices: [...after, { spaceId: spaces[0] }] }, as('anna')), 'bad-value');
      });

      it('must be chosen, and one under way is taken by no other', async function () {
        const keys = await keysOf(toilets);
        await rejects(taskFromRoutine(toilets, { mode: 'take' }, as('olle')), 'choices-required');
        await rejects(taskFromRoutine(toilets, { mode: 'take', choiceKeys: ['nope'] }, as('olle')), 'bad-value');
        const first = await taskFromRoutine(toilets, { mode: 'take', choiceKeys: [keys[1], keys[0]] }, as('olle'));
        // Only the keys, in the routine's order; named as the space is.
        assert.deepStrictEqual((await Tasks.findOneAsync(first)).choiceKeys, [keys[0], keys[1]]);
        assert.deepStrictEqual((await taskView(first, as('olle'))).choices.map((c) => c.label.sv), [`${prefix}Toalett 1`, `${prefix}Toalett 2`]);
        await rejects(taskFromRoutine(toilets, { mode: 'post', choiceKeys: [keys[0]] }, as('erik')), 'busy');
        // The third is free: the routine may still be taken, and shows in Alla.
        const view = await routineView(toilets, as('erik'));
        assert.ok(view.actions.includes('take'));
        assert.deepStrictEqual(view.choices.map((c) => !!c.busy), [true, true, false]);
        assert.ok((await listView('all', as('erik'), { search: 'Städa en toalett' })).rows.some((r) => r._id === toilets));
        const posted = await taskFromRoutine(toilets, { mode: 'post', choiceKeys: [keys[2]] }, as('erik'));
        // Now nothing is left: Ta is gone, and Alla shows the tasks instead.
        const full = await routineView(toilets, as('erik'));
        assert.ok(!full.actions.includes('take'));
        assert.ok(full.choices.every((c) => c.busy));
        const all = (await listView('all', as('erik'), { search: 'Städa en toalett' })).rows;
        assert.ok(!all.some((r) => r._id === toilets));
        assert.ok(all.some((r) => r._id === posted));
        await actOnTask(posted, 'close', {}, as('anna'));
      });

      it('let Klar say which were done, freeing the others', async function () {
        const task = await Tasks.findOneAsync({ routineId: toilets, status: 'inProgress' });
        const [k1, k2] = task.choiceKeys;
        await rejects(actOnTask(task._id, 'complete', { choiceKeys: ['nope'] }, as('olle')), 'choices-required');
        await actOnTask(task._id, 'complete', { choiceKeys: [k1] }, as('olle'));
        const done = await Tasks.findOneAsync(task._id);
        assert.deepStrictEqual(done.choiceKeys, [k1]);
        const line = await TaskLog.findOneAsync({ taskId: task._id, type: 'completed' });
        assert.deepStrictEqual(line.choicesLeft, [k2]);
        const shown = (await taskView(task._id, as('olle'))).log.find((l) => l.type === 'completed');
        assert.deepStrictEqual(shown.choicesLeft, [{ sv: `${prefix}Toalett 2` }]);
        const view = await routineView(toilets, as('erik'));
        const first = view.choices.find((c) => c.key === k1);
        assert.ok(first.lastDoneAt instanceof Date);
        assert.strictEqual(view.choices.find((c) => c.key === k2).busy, null);
      });

      it('are done two at once with Gjort', async function () {
        const keys = await keysOf(sewing);
        const id = await taskFromRoutine(sewing, { mode: 'done', choiceKeys: keys }, as('erik'));
        const task = await Tasks.findOneAsync(id);
        assert.deepStrictEqual([task.status, task.choiceKeys.length], ['done', 2]);
        const row = (await listView('done', as('erik'))).rows.find((r) => r._id === id);
        assert.deepStrictEqual(row.choices.map((c) => c.label), ['Brother (blå)', 'Husqvarna']);
      });

      it('keep one removed while a task names it, offered no more', async function () {
        const id = await createRoutine(complete({
          name: `${prefix}Borttagna val`, groupId: steering, choices: [{ label: 'A' }, { label: 'B' }, { label: 'C' }],
        }), { mode: 'publish' }, as('anna'));
        const [a, b, c] = await keysOf(id);
        const taskId = await taskFromRoutine(id, { mode: 'done', choiceKeys: [a] }, as('erik'));
        const routine = await Routines.findOneAsync(id);
        // A and B left out of the form: A, done once, stays removed; B goes.
        await updateRoutine(id, todoFields({ ...todoValues(routine), choices: todoValues(routine).choices.filter((x) => x.key === c) }), as('anna'), routine.updatedAt);
        assert.deepStrictEqual((await Routines.findOneAsync(id)).choices, [{ key: c, label: 'C' }, { key: a, label: 'A', removed: true }]);
        assert.deepStrictEqual(todoValues(await Routines.findOneAsync(id)).choices.map((x) => x.key), [c]);
        await rejects(taskFromRoutine(id, { mode: 'take', choiceKeys: [a] }, as('olle')), 'bad-value');
        assert.deepStrictEqual((await routineView(id, as('olle'))).choices.map((x) => x.key), [c]);
        assert.deepStrictEqual((await taskView(taskId, as('olle'))).choices.map((x) => x.label), ['A']);
        // A key made up is not taken: it becomes a new choice.
        const now = await Routines.findOneAsync(id);
        await updateRoutine(id, { ...todoFields(todoValues(now)), choices: [{ key: c, label: 'C' }, { key: b, label: 'B igen' }, { key: 'madeUp', label: 'D' }] }, as('anna'));
        const after = (await Routines.findOneAsync(id)).choices.filter((x) => !x.removed);
        assert.strictEqual(after[1].key === b || after[1].key === 'madeUp', false);
        assert.strictEqual(after[2].key === 'madeUp', false);
      });

      it('are seeded as the server makes them', async function () {
        const choices = [{ key: 'wc1', spaceId: spaces[0] }, { key: 'm1', label: 'Brother 1' }];
        const _id = await makeRoutine({ ...complete({ name: `${prefix}Seedad`, groupId: steering }), choices, createdByMemberId: ids.anna, createdAt: new Date() });
        assert.deepStrictEqual((await Routines.findOneAsync(_id)).choices, choices);
        const taskId = await makeTask({
          routine: { _id, groupId: steering }, status: 'done', createdByMemberId: ids.anna, createdAt: new Date(), doneBy: ids.anna, doneAt: new Date(), choiceKeys: ['wc1', 'm1'],
        });
        assert.deepStrictEqual((await taskView(taskId, as('anna'))).choices.map((c) => c.label.sv || c.label), [`${prefix}Toalett 1`, 'Brother 1']);
      });

      it('added while a task of the whole routine is under way are held by it', async function () {
        const id = await createRoutine(complete({ name: `${prefix}Utan val först`, groupId: steering }), { mode: 'publish' }, as('anna'));
        const whole = await taskFromRoutine(id, { mode: 'take' }, as('olle'));
        const routine = await Routines.findOneAsync(id);
        await updateRoutine(id, todoFields({ ...todoValues(routine), choices: [{ label: 'Övre' }, { label: 'Nedre' }] }), as('anna'), routine.updatedAt);
        const [upper] = await keysOf(id);
        // The task for no choice holds them all: nothing is left, and one goes to it.
        await rejects(taskFromRoutine(id, { mode: 'take', choiceKeys: [upper] }, as('erik')), 'busy');
        const view = await routineView(id, as('erik'));
        assert.deepStrictEqual([view.blocked, view.underway?.taskId], [true, whole]);
        assert.ok(view.choices.every((c) => c.busy?.taskId === whole));
        // It is for every choice, and says so.
        assert.deepStrictEqual((await taskView(whole, as('olle'))).choices.map((c) => c.label), ['Övre', 'Nedre']);
        await actOnTask(whole, 'complete', {}, as('olle'));
        // Done, it was done for every choice.
        const after = await routineView(id, as('erik'));
        assert.deepStrictEqual([after.blocked, after.underway], [false, null]);
        assert.ok(after.choices.every((c) => c.lastDoneAt instanceof Date && !c.busy));
        const one = await taskFromRoutine(id, { mode: 'take', choiceKeys: [upper] }, as('erik'));
        // One choice taken: the other is free, and the routine is not shown as under way.
        const half = await routineView(id, as('olle'));
        assert.deepStrictEqual([half.blocked, half.underway], [false, null]);
        await actOnTask(one, 'release', {}, as('erik'));
      });

      it('all removed leave a task for one of them holding the whole routine', async function () {
        const id = await createRoutine(complete({ name: `${prefix}Val tas bort`, groupId: steering, choices: [{ label: 'X' }, { label: 'Y' }] }), { mode: 'publish' }, as('anna'));
        const [x] = await keysOf(id);
        const taskId = await taskFromRoutine(id, { mode: 'take', choiceKeys: [x] }, as('olle'));
        const routine = await Routines.findOneAsync(id);
        await updateRoutine(id, todoFields({ ...todoValues(routine), choices: [] }), as('anna'), routine.updatedAt);
        await rejects(taskFromRoutine(id, { mode: 'take' }, as('erik')), 'busy');
        assert.strictEqual((await routineView(id, as('erik'))).underway.taskId, taskId);
      });

      it('stay rooms in the form when one is emptied', async function () {
        const values = todoValues(await Routines.findOneAsync(toilets));
        assert.ok(values.choices.every((c) => c.type === 'space'));
        assert.strictEqual(choiceType({ ...values.choices[0], spaceId: '' }), 'space');
        assert.ok(!('type' in todoFields(values).choices[0]), 'the form\'s type is not sent');
      });

      it('keep a space they name from being deleted, and listed as linked', async function () {
        const links = await spaceLinks(spaces[0]);
        assert.ok(links.routines.some((r) => r._id === toilets));
        await rejects(removeSpace(spaces[0], { userId: null }), 'linked');
      });

      it('settle three overlapping tasks made at once in the order made', async function () {
        const id = await createRoutine(complete({ name: `${prefix}Tre samtidigt`, groupId: steering, choices: [{ label: 'P' }, { label: 'Q' }] }), { mode: 'publish' }, as('anna'));
        const [p, q] = await keysOf(id);
        const at = (n) => new Date(Date.UTC(2026, 0, 1, 0, 0, n));
        const make = (choiceKeys, n) => Tasks.insertAsync({ routineId: id, groupId: steering, status: 'inProgress', choiceKeys, takenByMemberId: ids.olle, createdByMemberId: ids.olle, createdAt: at(n), updatedAt: at(n), statusChangedAt: at(n) });
        const a = await make([p], 1);
        const b = await make([p, q], 2);
        const c = await make([q], 3);
        // C settles before B is removed: B, removed for A, does not remove C.
        await keepFirstUnderway(id, c);
        await rejects(keepFirstUnderway(id, b), 'busy');
        await keepFirstUnderway(id, a);
        assert.deepStrictEqual((await Tasks.find({ routineId: id }).fetchAsync()).map((t) => t._id).sort(), [a, c].sort());
      });

      it('keep a choice removed while a task is made of it, named', async function () {
        const id = await createRoutine(complete({ name: `${prefix}Ändras samtidigt`, groupId: steering, choices: [{ label: 'R' }, { label: 'S' }] }), { mode: 'publish' }, as('anna'));
        const before = await Routines.findOneAsync(id);
        const [r, sKey] = before.choices.map((c) => c.key);
        // The edit, having found R unused, drops it; a task for R is made meanwhile.
        const after = { ...before, choices: [before.choices[1]] };
        await Routines.updateAsync(id, { $set: { choices: after.choices } });
        const taskId = await Tasks.insertAsync({ routineId: id, groupId: steering, status: 'inProgress', choiceKeys: [r], takenByMemberId: ids.olle, createdByMemberId: ids.olle, createdAt: new Date(), updatedAt: new Date(), statusChangedAt: new Date() });
        // Its check after the save puts R back, removed, so the task keeps its name.
        await keepUsedChoices(before, after);
        assert.deepStrictEqual((await Routines.findOneAsync(id)).choices, [{ key: sKey, label: 'S' }, { key: r, label: 'R', removed: true }]);
        // Made after the edit, a task for a choice no longer offered is removed.
        await rejects(keepOffered(id, taskId, [r]), 'conflict');
        assert.strictEqual(await Tasks.findOneAsync(taskId), undefined);
      });

      it('make one task of the same choice taken by two at the same moment', async function () {
        const [, , k3] = await keysOf(toilets);
        const results = await Promise.allSettled([
          taskFromRoutine(toilets, { mode: 'take', choiceKeys: [k3] }, as('olle')),
          taskFromRoutine(toilets, { mode: 'take', choiceKeys: [k3] }, as('erik')),
        ]);
        assert.deepStrictEqual(results.map((r) => r.status).sort(), ['fulfilled', 'rejected']);
        assert.strictEqual(results.find((r) => r.status === 'rejected').reason.error, 'busy');
        assert.strictEqual(await Tasks.find({ routineId: toilets, choiceKeys: k3, status: 'inProgress' }).countAsync(), 1);
      });
    });

    it('take a photo with a comment, as tasks do', async function () {
      await rejects(actOnRoutine(routineId, 'comment', {}, as('anna')), 'bad-value');
      // A photo alone is tried (and here refused as no image), not refused for lacking text.
      await rejects(actOnRoutine(routineId, 'comment', { image: { imageBase64: 'aGVq', mimeType: 'text/plain' } }, as('anna')), 'bad-type');
    });

    it('are proposed by anyone and published by their group', async function () {
      const id = await createRoutine(complete({ groupId: activityGroup }), { mode: 'propose' }, as('olle'));
      await rejects(actOnRoutine(id, 'approve', {}, as('olle')), 'not-allowed');
      await actOnRoutine(id, 'approve', {}, as('erik'));
      assert.strictEqual((await Routines.findOneAsync(id)).status, 'published');
      await actOnRoutine(id, 'archive', {}, as('anna'));
      await rejects(taskFromRoutine(id, { mode: 'take' }, as('olle')), 'not-allowed');
      await actOnRoutine(id, 'restore', {}, as('anna'));
      assert.deepStrictEqual(await logTypes({ routineId: id }), ['proposed', 'approved', 'archived', 'restored']);
    });

    it('make a task that inherits them, and offer neither Ta nor Gjort while it is under way', async function () {
      const taskId = await taskFromRoutine(routineId, { mode: 'take' }, as('olle'));
      const task = await Tasks.findOneAsync(taskId);
      assert.deepStrictEqual([task.status, task.routineId, task.groupId, task.name], ['inProgress', routineId, steering, undefined]);
      const view = await taskView(taskId, as('olle'));
      assert.strictEqual(view.name, `${prefix}Sopa golvet`);
      assert.deepStrictEqual(view.actions, ['complete', 'release', 'comment']);
      await rejects(taskFromRoutine(routineId, { mode: 'take' }, as('erik')), 'busy');
      await rejects(taskFromRoutine(routineId, { mode: 'done', comment: 'Sopat' }, as('erik')), 'busy');
      const page = await routineView(routineId, as('erik'));
      // Its page and its row say where the task is, and lists its tasks.
      assert.deepStrictEqual(page.underway, { taskId, status: 'inProgress' });
      assert.deepStrictEqual(page.actions.filter((a) => ['take', 'done', 'post'].includes(a)), []);
      assert.deepStrictEqual(page.tasks.rows.slice(0, 1).map((c) => [c.taskId, c.status]), [[taskId, 'inProgress']]);
      const row = (await listView('routines', as('erik'))).rows.find((r) => r._id === routineId);
      assert.deepStrictEqual(row.underway, { taskId, status: 'inProgress' });
      // Alla shows the task, not the routine too; Rutiner shows the routine.
      const all = (await listView('all', as('erik'))).rows;
      assert.ok(all.some((r) => r._id === taskId));
      assert.ok(!all.some((r) => r._id === routineId));
      assert.ok(!all.some((r) => r.status === 'done'), 'done ones are under Klara only');
      // Its group correcting the task's instruction does not free the routine.
      const before = await Tasks.findOneAsync(taskId);
      await updateTask(taskId, { instruction: 'Sopa även under bänkarna' }, as('anna'), before.updatedAt);
      assert.deepStrictEqual((await routineView(routineId, as('erik'))).underway, { taskId, status: 'inProgress' });
      // Released, a task taken from a routine is closed: the routine is there to take again.
      await actOnTask(taskId, 'release', {}, as('olle'));
      assert.strictEqual((await Tasks.findOneAsync(taskId)).status, 'closed');
      assert.strictEqual((await routineView(routineId, as('erik'))).underway, null);
      assert.ok((await listView('all', as('erik'))).rows.some((r) => r._id === routineId), 'back under Alla');
      const doneId = await taskFromRoutine(routineId, { mode: 'done', comment: 'Sopat' }, as('erik'));
      assert.strictEqual((await Tasks.findOneAsync(doneId)).status, 'done');
      await taskFromRoutine(routineId, { mode: 'take' }, as('erik'));
    });

    it('let any active member post a task of them, one at a time, which is then what one takes', async function () {
      // Free of the task the test before left taken.
      for (const t of await Tasks.find({ routineId, status: 'inProgress' }).fetchAsync()) {
        await actOnTask(t._id, 'release', {}, actors.erik.memberId === t.takenByMemberId ? as('erik') : as('olle'));
      }
      await rejects(taskFromRoutine(routineId, { mode: 'post' }, as('passive')), 'not-allowed');
      const taskId = await taskFromRoutine(routineId, { mode: 'post', comment: 'Det behövs nu' }, as('olle'));
      const view = await taskView(taskId, as('erik'));
      assert.strictEqual(view.status, 'open');
      assert.strictEqual(view.log.at(-1).comment, 'Det behövs nu');
      const routine = await routineView(routineId, as('erik'));
      assert.deepStrictEqual(routine.tasks.rows.slice(0, 1).map((c) => [c.taskId, c.status]), [[taskId, 'open']]);
      assert.ok(routine.tasks.rows[0].byName, 'who posted it is named');
      assert.ok(!routine.actions.includes('post'), 'posted once, not again');
      await rejects(taskFromRoutine(routineId, { mode: 'post' }, as('erik')), 'busy');
      // Not Ta or Gjort on the routine: the posted task, where its page points.
      assert.deepStrictEqual(routine.underway, { taskId, status: 'open' });
      await rejects(taskFromRoutine(routineId, { mode: 'take' }, as('erik')), 'busy');
      await rejects(taskFromRoutine(routineId, { mode: 'done' }, as('erik')), 'busy');
      await actOnTask(taskId, 'take', {}, as('erik'));
      // Released, a posted one stays open.
      await actOnTask(taskId, 'release', {}, as('erik'));
      assert.strictEqual((await Tasks.findOneAsync(taskId)).status, 'open');
      await actOnTask(taskId, 'close', {}, as('anna'));
    });

    it('list their tasks three at first, then ten at a time, under way first, then the last done first', async function () {
      const at = (days) => new Date(Date.now() - days * 86400000);
      const made = [];
      for (let i = 0; i < 12; i += 1) {
        made.push(await Tasks.insertAsync({
          routineId, groupId: steering, status: 'done', createdByMemberId: ids.erik, doneByMemberId: ids.erik,
          doneAt: at(100 + i), createdAt: at(100 + i), updatedAt: at(100 + i), statusChangedAt: at(100 + i),
        }));
      }
      const total = await Tasks.find({ routineId }).countAsync();
      const first = (await routineView(routineId, as('olle'))).tasks;
      assert.strictEqual(first.rows.length, 3, 'its page shows three at first');
      assert.strictEqual(first.more, true);
      const seen = [];
      let skip = 0;
      let page;
      do {
        page = await routineTasks(routineId, as('olle'), skip);
        assert.ok(page.rows.length <= 10);
        seen.push(...page.rows);
        skip += page.rows.length;
      } while (page.more);
      assert.strictEqual(seen.length, total, 'every task once');
      assert.strictEqual(new Set(seen.map((r) => r.taskId)).size, total);
      const firstPast = seen.findIndex((r) => ['done', 'closed'].includes(r.status));
      assert.ok(seen.slice(firstPast).every((r) => ['done', 'closed'].includes(r.status)), 'under way first');
      assert.deepStrictEqual(seen.slice(-12).map((r) => r.taskId), made, 'the past ones the last first');
      await Tasks.removeAsync({ _id: { $in: made } });
    });

    it('order the ended ones by when they ended, whole across pages even at the same time', async function () {
      const at = (days) => new Date(Date.now() - days * 86400000);
      const base = { routineId, groupId: steering, createdByMemberId: ids.erik, createdAt: at(300), updatedAt: at(1) };
      // Reported today as done two hundred days ago: below one done a day ago.
      const backdated = await Tasks.insertAsync({ ...base, status: 'done', doneByMemberId: ids.erik, doneAt: at(200), statusChangedAt: at(0) });
      const recent = await Tasks.insertAsync({ ...base, status: 'done', doneByMemberId: ids.erik, doneAt: at(199), statusChangedAt: at(199) });
      // Eleven ending at the very same moment, so that a page boundary falls among them.
      const same = at(250);
      const tied = [];
      for (let i = 0; i < 11; i += 1) {
        tied.push(await Tasks.insertAsync({ ...base, status: 'closed', statusChangedAt: same }));
      }
      const seen = [];
      let skip = 0;
      let page;
      do {
        page = await routineTasks(routineId, as('olle'), skip, 4);
        seen.push(...page.rows.map((r) => r.taskId));
        skip += page.rows.length;
      } while (page.more);
      assert.ok(seen.indexOf(recent) < seen.indexOf(backdated), 'by when it was done, not when it was reported');
      assert.strictEqual(new Set(seen).size, seen.length, 'none twice');
      assert.ok(tied.every((id) => seen.includes(id)), 'none missing');
      await Tasks.removeAsync({ _id: { $in: [backdated, recent, ...tied] } });
    });

    it('take their tasks along to a new group', async function () {
      const before = await Routines.findOneAsync(routineId);
      await updateRoutine(routineId, complete({ name: before.name, groupId: activityGroup }), as('anna'));
      assert.strictEqual(await Tasks.find({ routineId, groupId: { $ne: activityGroup } }).countAsync(), 0);
      await updateRoutine(routineId, complete({ name: before.name, groupId: steering }), as('anna'));
    });

    it('can be removed by board only without tasks, a draft by its writer', async function () {
      await rejects(removeRoutine(routineId, as('board')), 'not-allowed');
      const draft = await createRoutine(complete(), { mode: 'draft' }, as('olle'));
      await rejects(removeRoutine(draft, as('anna')), 'not-allowed');
      await removeRoutine(draft, as('olle'));
    });
  });

  describe('views', function () {
    it('show drafts only to their writer', async function () {
      const id = await createTask(complete({ name: `${prefix}Hemligt utkast` }), { mode: 'draft' }, as('olle'));
      await rejects(taskView(id, as('anna')), 'not-found');
      const mine = await listView('mine', as('olle'), { search: 'Hemligt' });
      assert.deepStrictEqual(mine.rows.map((r) => r._id), [id]);
      assert.strictEqual((await listView('all', as('anna'), { search: 'Hemligt' })).rows.length, 0);
    });

    it('filter on search, kind and workshop', async function () {
      const routines = await listView('all', as('olle'), { search: 'Sopa golvet', kind: 'routine' });
      assert.strictEqual(routines.rows.length, 1);
      assert.strictEqual(routines.rows[0].workshopName.sv, `${prefix}Träverkstaden`);
      const atWorkshop = await sectionView({ workshopId }, as('olle'));
      const published = await listView('routines', as('olle'));
      assert.ok(atWorkshop.routines >= 1);
      assert.strictEqual(atWorkshop.routines, published.rows.filter((r) => r.workshopId === workshopId).length);
      const open = await listView('open', as('olle'));
      assert.strictEqual(atWorkshop.open, open.rows.filter((r) => r.workshopId === workshopId).length);
    });

    it('show one at the area its group belongs to, and at its group', async function () {
      const before = await sectionView({ workshopId }, as('olle'));
      const atGroup = await sectionView({ groupId: activityGroup }, as('olle'));
      const id = await createTask(complete({ name: `${prefix}Slipa bänken`, groupId: activityGroup }), { mode: 'post' }, as('erik'));
      const row = (await listView('open', as('olle'), { search: 'Slipa bänken' })).rows.find((r) => r._id === id);
      assert.strictEqual(row.workshopId, workshopId);
      assert.strictEqual(row.workshopName.sv, `${prefix}Träverkstaden`);
      assert.strictEqual((await sectionView({ workshopId }, as('olle'))).open, before.open + 1);
      assert.strictEqual((await sectionView({ groupId: activityGroup }, as('olle'))).open, atGroup.open + 1);
    });

    it('count at a steering group what its area holds, and say which filter shows it', async function () {
      const atArea = await sectionView({ workshopId }, as('olle'));
      const atSteering = await sectionView({ groupId: steering }, as('olle'));
      assert.deepStrictEqual([atSteering.open, atSteering.routines, atSteering.place], [atArea.open, atArea.routines, `area:${workshopId}`]);
      assert.strictEqual((await sectionView({ groupId: activityGroup }, as('olle'))).place, `group:${activityGroup}`);
    });

    it('count what waits for one on the tab', async function () {
      const count = await badgeCount(as('anna'));
      const toConfirm = await Tasks.find({ status: 'toConfirm', groupId: { $in: [steering, activityGroup] } }).countAsync();
      const mine = await Tasks.find({ status: 'inProgress', takenByMemberId: ids.anna }).countAsync();
      const proposed = (await Tasks.find({ status: 'proposed', groupId: { $in: [steering, activityGroup] } }).countAsync())
        + (await Routines.find({ status: 'proposed', groupId: { $in: [steering, activityGroup] } }).countAsync());
      assert.strictEqual(count, toConfirm + mine + proposed);
      const { counts } = await overview(as('olle'));
      assert.ok(counts.routines >= 1);
      assert.ok(counts.mine >= 1);
    });
  });

  describe('admin', function () {
    let full;
    before(async function () {
      full = await actorFor({ member: await Members.findOneAsync(ids.board), userId: `${prefix}u-board`, isAdminish: true, active: true, full: true });
    });

    it('saves through admin’s methods, working together too', async function () {
      const userId = `${prefix}u-admin`;
      await Roles.createRoleAsync('board', { unlessExists: true });
      await Meteor.users.insertAsync({ _id: userId, emails: [{ address: `${ids.board}@example.org`, verified: true }] });
      await Roles.addUsersToRolesAsync(userId, 'board', null);
      const call = (name, ...args) => Meteor.server.method_handlers[name].apply({ userId, isSimulation: false }, args);
      const values = { ...todoValues(null), ...complete({ name: `${prefix}Från admin` }), groupId: steering, sharing: 'shared' };
      const id = await call('todo.create', 'task', todoFields(values), 'post');
      assert.strictEqual((await Tasks.findOneAsync(id)).sharing, 'shared');
      await call('todo.update', 'task', id, todoFields({ ...values, sharing: 'single' }), (await Tasks.findOneAsync(id)).updatedAt);
      assert.strictEqual((await Tasks.findOneAsync(id)).sharing, 'single');
    });

    it('lists drafts too, with the names of groups and people', async function () {
      const id = await createTask(complete({ name: `${prefix}Utkast för admin` }), { mode: 'draft' }, as('olle'));
      const row = (await adminList('task')).find((r) => r._id === id);
      assert.strictEqual(row.status, 'draft');
      assert.strictEqual(row.createdByName, 'olle Testsson');
    });

    it('changes and publishes another’s draft, and edits a task that is done', async function () {
      const id = await createTask(complete({ name: `${prefix}Någon annans` }), { mode: 'draft' }, as('olle'));
      await rejects(actOnTask(id, 'publish', {}, as('board')), 'not-allowed');
      await updateTask(id, { ...complete({ name: `${prefix}Någon annans, rättad` }), groupId: steering }, full);
      assert.deepStrictEqual((await adminDetail('task', id, full)).actions, ['edit', 'publish']);
      await actOnTask(id, 'publish', {}, full);
      await actOnTask(id, 'close', {}, full);
      await updateTask(id, { ...complete({ name: `${prefix}Stängd, rättad` }), groupId: steering }, full);
      assert.strictEqual((await Tasks.findOneAsync(id)).name, `${prefix}Stängd, rättad`);
    });

    it('acts without a member, but does not write without one', async function () {
      const memberless = await actorFor({ member: null, userId: `${prefix}u-admin`, isAdminish: true, active: true, full: true });
      await rejects(createRoutine(complete(), { mode: 'draft' }, memberless), 'not-allowed');
      const id = await createTask(complete({ groupId: steering }), { mode: 'post' }, as('anna'));
      await actOnTask(id, 'close', { comment: 'Behövs inte' }, memberless);
      const line = await TaskLog.findOneAsync({ taskId: id, type: 'closed' });
      assert.strictEqual(line.memberId, undefined);
    });

    it('shows a routine with its tasks and log', async function () {
      const routineId = await createRoutine(complete({ groupId: steering }), { mode: 'publish' }, as('anna'));
      await taskFromRoutine(routineId, { mode: 'done' }, as('olle'));
      const detail = await adminDetail('routine', routineId, full);
      assert.strictEqual(detail.taskCount, 1);
      assert.deepStrictEqual(detail.tasks.rows.map((r) => r.status), ['done']);
      assert.deepStrictEqual(detail.log.map((l) => l.type), ['published']);
      assert.ok(detail.actions.includes('archive'));
    });
  });
});

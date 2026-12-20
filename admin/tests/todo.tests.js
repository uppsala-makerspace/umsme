import assert from 'assert';
import { Groups } from '/imports/common/collections/groups';
import { GroupMemberships } from '/imports/common/collections/groupMemberships';
import { Members } from '/imports/common/collections/members';
import { Workshops } from '/imports/common/collections/workshops';
import { Routines } from '/imports/common/collections/routines';
import { Tasks } from '/imports/common/collections/tasks';
import { TaskLog } from '/imports/common/collections/taskLog';
import { AuditLog } from '/imports/common/collections/auditLog';
import {
  actorFor, createRoutine, updateRoutine, actOnRoutine, removeRoutine,
  createTask, taskFromRoutine, updateTask, actOnTask, removeTask,
  listView, overview, badgeCount, taskView, routineView, sectionView,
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

    it('takes the workshop’s steering group as the group that answers for it', async function () {
      const id = await createTask(complete({ workshopId }), { mode: 'propose' }, as('olle'));
      assert.strictEqual((await Tasks.findOneAsync(id)).groupId, steering);
    });

    it('lets only those who manage the group publish, and only when complete', async function () {
      await rejects(createTask(complete({ groupId: steering }), { mode: 'post' }, as('olle')), 'not-allowed');
      await rejects(createTask(complete({ groupId: steering, checklist: [] }), { mode: 'post' }, as('anna')), 'incomplete');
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

    it('reports done at once, at the time given, and asks for a photo when required', async function () {
      const id = await createTask(complete({ groupId: steering, resultPhoto: 'required' }), { mode: 'post' }, as('anna'));
      await rejects(actOnTask(id, 'done', {}, as('olle')), 'photo-required');
      const plain = await createTask(complete({ groupId: steering }), { mode: 'post' }, as('anna'));
      const at = new Date(Date.now() - 3600000);
      await rejects(actOnTask(plain, 'done', { at: new Date(Date.now() + 86400000) }, as('olle')), 'bad-value');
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
      await rejects(updateTask(id, complete({ groupId: steering, checklist: [] }), as('anna')), 'incomplete');
      await updateTask(id, complete({ groupId: steering, estimate: '30m' }), as('anna'), before.updatedAt);
      await rejects(updateTask(id, complete({ groupId: steering }), as('anna'), before.updatedAt), 'conflict');
      const edit = await TaskLog.findOneAsync({ taskId: id, type: 'edited' });
      assert.deepStrictEqual(edit.fields, ['estimate']);
    });
  });

  describe('routines', function () {
    let routineId;

    before(async function () {
      routineId = await createRoutine(complete({ name: `${prefix}Sopa golvet`, workshopId }), { mode: 'publish' }, as('anna'));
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

    it('make a task that inherits them, and are locked while it is in progress', async function () {
      const taskId = await taskFromRoutine(routineId, { mode: 'take' }, as('olle'));
      const task = await Tasks.findOneAsync(taskId);
      assert.deepStrictEqual([task.status, task.routineId, task.groupId, task.name], ['inProgress', routineId, steering, undefined]);
      const view = await taskView(taskId, as('olle'));
      assert.strictEqual(view.name, `${prefix}Sopa golvet`);
      assert.deepStrictEqual(view.actions, ['complete', 'release', 'comment']);
      await rejects(taskFromRoutine(routineId, { mode: 'take' }, as('erik')), 'not-allowed');
      assert.strictEqual((await routineView(routineId, as('erik'))).locked, true);
      // Gjort still goes.
      const doneId = await taskFromRoutine(routineId, { mode: 'done', comment: 'Sopat' }, as('erik'));
      assert.strictEqual((await Tasks.findOneAsync(doneId)).status, 'done');
      // Released, a task taken from a routine is closed: the routine is there to take again.
      await actOnTask(taskId, 'release', {}, as('olle'));
      assert.strictEqual((await Tasks.findOneAsync(taskId)).status, 'closed');
      await taskFromRoutine(routineId, { mode: 'take' }, as('erik'));
    });

    it('let their group post a task of them with fields of its own', async function () {
      await rejects(taskFromRoutine(routineId, { mode: 'post' }, as('olle')), 'not-allowed');
      const taskId = await taskFromRoutine(routineId, { mode: 'post', fields: { name: 'Sopa extra före öppet hus' } }, as('anna'));
      const view = await taskView(taskId, as('olle'));
      assert.strictEqual(view.status, 'open');
      assert.strictEqual(view.name, 'Sopa extra före öppet hus');
      assert.strictEqual(view.estimate, '15m');
      // Released, a posted one stays open.
      await actOnTask(taskId, 'take', {}, as('olle'));
      await actOnTask(taskId, 'release', {}, as('olle'));
      assert.strictEqual((await Tasks.findOneAsync(taskId)).status, 'open');
    });

    it('take their tasks along to a new group', async function () {
      const before = await Routines.findOneAsync(routineId);
      await updateRoutine(routineId, complete({ name: before.name, workshopId, groupId: activityGroup }), as('anna'));
      assert.strictEqual(await Tasks.find({ routineId, groupId: { $ne: activityGroup } }).countAsync(), 0);
      await updateRoutine(routineId, complete({ name: before.name, workshopId, groupId: steering }), as('anna'));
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
      assert.strictEqual(atWorkshop.routines.length, 1);
      assert.ok(atWorkshop.open.every((r) => r.workshopId === workshopId));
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
});

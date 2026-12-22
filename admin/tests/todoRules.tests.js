import assert from 'assert';
import {
  resolveTask, inheritedFields, saveMissing, publishMissing, managesGroup, meetsRequirements,
  taskActions, routineActions, completedStatus, approvedStatus, doneAtOnce, photoRequired, hasOwnFields, doneTimeError, whyNot,
} from '/imports/common/lib/todoRules';

const base = { name: 'Tömma spånsugen', instruction: 'Byt säcken', estimate: '15m', level: 'anyone', checklist: ['Stäng av', 'Byt säck'], groupId: 'g1' };
const who = (over = {}) => ({ memberId: 'me', isAdminish: false, active: true, manages: false, meets: true, ...over });

describe('todo rules', function () {
  describe('inheritance', function () {
    it('takes the routine’s fields where the task has none, and always its group', function () {
      const routine = { ...base, imageFileId: 'r.jpg', imageMimeType: 'image/jpeg', confirmation: 'after' };
      const task = { routineId: 'r1', name: 'Tömma spånsugen i källaren', checklist: [], groupId: 'other' };
      const resolved = resolveTask(task, routine);
      assert.strictEqual(resolved.name, 'Tömma spånsugen i källaren');
      assert.deepStrictEqual(resolved.checklist, ['Stäng av', 'Byt säck'], 'an empty list is no value');
      assert.strictEqual(resolved.groupId, 'g1');
      assert.strictEqual(resolved.imageMimeType, 'image/jpeg');
      assert.strictEqual(resolved.confirmation, 'after');
      assert.ok(inheritedFields(task, routine).includes('instruction'));
      assert.ok(!inheritedFields(task, routine).includes('name'));
    });

    it('leaves a task of its own as it is', function () {
      assert.deepStrictEqual(resolveTask({ name: 'x' }, null), { name: 'x' });
    });
  });

  describe('what must be filled in', function () {
    it('asks for name, instruction, time and level to save', function () {
      assert.deepStrictEqual(saveMissing({}), ['name', 'instruction', 'estimate', 'level']);
      assert.deepStrictEqual(saveMissing({ ...base, estimate: '3h' }), ['estimate']);
      assert.deepStrictEqual(saveMissing(base), []);
    });

    it('asks for more to publish, the more one must decide oneself', function () {
      assert.deepStrictEqual(publishMissing(base), []);
      assert.deepStrictEqual(publishMissing({ ...base, groupId: undefined }), ['groupId']);
      assert.deepStrictEqual(publishMissing({ ...base, checklist: [' '] }), ['checklist']);
      assert.deepStrictEqual(publishMissing({ ...base, level: 'experienced', checklist: [] }), ['doneMeans']);
      assert.deepStrictEqual(publishMissing({ ...base, level: 'own', doneMeans: 'En hylla' }), ['contactMemberId']);
      assert.deepStrictEqual(publishMissing({ ...base, level: 'own', doneMeans: 'En hylla', contactMemberId: 'm' }), []);
    });
  });

  describe('who manages a group', function () {
    const steering = { _id: 's', type: 'steering' };
    const activityGroup = { _id: 'a', type: 'responsibility', parentGroupId: 's' };
    it('is its active members, its responsible, and board and admin', function () {
      assert.strictEqual(managesGroup({ isAdminish: true, group: null }), true);
      assert.strictEqual(managesGroup({ isAdminish: false, group: null }), false, 'no group: board and admin only');
      assert.strictEqual(managesGroup({ isAdminish: false, group: { type: 'function' }, membershipState: 'active' }), true);
      assert.strictEqual(managesGroup({ isAdminish: false, group: { type: 'function' }, membershipState: 'pending' }), false);
      assert.strictEqual(managesGroup({ isAdminish: false, group: steering, isResponsible: true }), true);
    });
    it('is for an activity group also the steering group above it', function () {
      assert.strictEqual(managesGroup({ isAdminish: false, group: activityGroup, parentMembershipState: 'active' }), true);
      assert.strictEqual(managesGroup({ isAdminish: false, group: steering, parentMembershipState: 'active' }), false);
    });
  });

  it('checks the certificate and the group one must hold', function () {
    const holds = { certificateIds: new Set(['c1']), groupIds: new Set(['g2']) };
    assert.strictEqual(meetsRequirements({}, holds), true);
    assert.strictEqual(meetsRequirements({ requiredCertificateId: 'c1', requiredGroupId: 'g2' }, holds), true);
    assert.strictEqual(meetsRequirements({ requiredCertificateId: 'c2' }, holds), false);
    assert.strictEqual(meetsRequirements({ requiredGroupId: 'g3' }, holds), false);
  });

  it('knows where done, confirmed and approved go', function () {
    assert.strictEqual(doneAtOnce({}), true);
    assert.strictEqual(doneAtOnce({ confirmation: 'after' }), false);
    assert.strictEqual(completedStatus({ confirmation: 'after' }), 'toConfirm');
    assert.strictEqual(completedStatus({ confirmation: 'none' }), 'done');
    assert.strictEqual(approvedStatus({ selfAssign: true }), 'inProgress');
    assert.strictEqual(approvedStatus({}), 'open');
    assert.strictEqual(photoRequired({ resultPhoto: 'required' }), true);
    assert.strictEqual(photoRequired({ resultPhoto: 'optional' }), false);
  });

  describe('what one may do with a task', function () {
    it('lets the writer of a draft edit, remove and propose it, and publish it in a group they manage', function () {
      const draft = { ...base, status: 'draft', createdByMemberId: 'me' };
      assert.deepStrictEqual(taskActions(draft, who()), ['edit', 'remove', 'propose']);
      assert.deepStrictEqual(taskActions(draft, who({ manages: true })), ['edit', 'remove', 'propose', 'publish', 'doSelf']);
      assert.deepStrictEqual(taskActions(draft, who({ memberId: 'other', manages: true })), [], 'a draft is its writer’s alone');
      assert.ok(!taskActions({ ...draft, checklist: [] }, who({ manages: true })).includes('publish'), 'incomplete');
    });

    it('lets the group approve a proposal, and board assign one of no group', function () {
      const proposal = { ...base, status: 'proposed', createdByMemberId: 'other' };
      assert.deepStrictEqual(taskActions(proposal, who()), []);
      assert.deepStrictEqual(taskActions(proposal, who({ manages: true })), ['edit', 'reject', 'approve', 'comment']);
      const unspecified = { ...proposal, groupId: undefined };
      assert.deepStrictEqual(taskActions(unspecified, who({ isAdminish: true, manages: true })), ['edit', 'reject', 'assign', 'comment']);
    });

    it('lets the proposer withdraw a proposal back to a draft, but not change it', function () {
      const mine = { ...base, status: 'proposed', createdByMemberId: 'me' };
      assert.deepStrictEqual(taskActions(mine, who()), ['withdraw', 'comment']);
      assert.deepStrictEqual(taskActions(mine, who({ active: false })), ['comment'], 'not one who could not propose it again');
    });

    it('lets an active member who holds what it asks take an open task, and do it at once without confirmation', function () {
      const open = { ...base, status: 'open', createdByMemberId: 'other' };
      assert.deepStrictEqual(taskActions(open, who()), ['take', 'done']);
      assert.deepStrictEqual(taskActions({ ...open, confirmation: 'after' }, who()), ['take']);
      assert.deepStrictEqual(taskActions(open, who({ active: false })), []);
      assert.deepStrictEqual(taskActions(open, who({ meets: false })), []);
      assert.deepStrictEqual(taskActions(open, who({ manages: true })), ['take', 'done', 'edit', 'close', 'comment']);
    });

    it('lets the one who took it complete or release it', function () {
      const taken = { ...base, status: 'inProgress', takenByMemberId: 'me', createdByMemberId: 'other' };
      assert.deepStrictEqual(taskActions(taken, who()), ['complete', 'release', 'comment']);
      assert.deepStrictEqual(taskActions(taken, who({ memberId: 'third' })), []);
    });

    it('lets the group confirm or return what waits for confirmation', function () {
      const toConfirm = { ...base, status: 'toConfirm', doneByMemberId: 'other', createdByMemberId: 'other' };
      assert.deepStrictEqual(taskActions(toConfirm, who({ manages: true })), ['confirm', 'return', 'comment']);
      assert.deepStrictEqual(taskActions(toConfirm, who()), []);
      assert.deepStrictEqual(taskActions({ ...toConfirm, doneByMemberId: 'me' }, who()), ['comment'], 'the doer may comment');
    });

    it('leaves a done or closed task as it is, but for comments', function () {
      assert.deepStrictEqual(taskActions({ ...base, status: 'done', doneByMemberId: 'me' }, who({ manages: true })), ['comment']);
      assert.deepStrictEqual(taskActions({ ...base, status: 'closed' }, who()), []);
    });
  });

  describe('why one can not', function () {
    const why = (item, over = {}, kind = 'task') => {
      const w = { ...who(), managesAny: false, ...over };
      const actions = kind === 'task' ? taskActions(item, w) : routineActions(item, w);
      return whyNot(item, kind, w, actions);
    };
    it('says why one can not change one’s own proposal or task, and nothing once it is done', function () {
      assert.deepStrictEqual(why({ ...base, status: 'proposed', createdByMemberId: 'me' }), ['editProposed']);
      assert.deepStrictEqual(why({ ...base, status: 'proposed', createdByMemberId: 'me' }, { active: false }), ['editGroupHas']);
      assert.deepStrictEqual(why({ ...base, status: 'inProgress', createdByMemberId: 'other', takenByMemberId: 'me' }), ['editGroupHas']);
      assert.deepStrictEqual(why({ ...base, status: 'done', createdByMemberId: 'other', doneByMemberId: 'me' }, { managesAny: true }), []);
      assert.deepStrictEqual(why({ ...base, status: 'toConfirm', createdByMemberId: 'other', doneByMemberId: 'me' }), []);
    });
    it('says nothing on change to those not concerned, but to those who manage another group', function () {
      const open = { ...base, status: 'open', createdByMemberId: 'other' };
      assert.deepStrictEqual(why(open), []);
      assert.deepStrictEqual(why(open, { managesAny: true }), ['editOtherGroup']);
      assert.deepStrictEqual(why(open, { manages: true, managesAny: true }), []);
    });
    it('says why one can not take, and that Gjort waits for one confirmed afterwards', function () {
      const open = { ...base, status: 'open', createdByMemberId: 'other' };
      assert.deepStrictEqual(why(open, { active: false }), ['takeNotActive']);
      assert.deepStrictEqual(why(open, { meets: false }), ['takeRequirements']);
      assert.deepStrictEqual(why({ ...open, confirmation: 'after' }), ['doneConfirmedAfter']);
      const routine = { ...base, status: 'published', createdByMemberId: 'other' };
      assert.deepStrictEqual(why(routine, { locked: true }, 'routine'), ['takeLocked']);
    });
  });

  describe('when Gjort or Klar can have been done', function () {
    it('not ahead but for a fast clock, nor more than a year back', function () {
      const now = new Date('2026-12-21T12:00:00');
      assert.strictEqual(doneTimeError(new Date('2026-12-21T12:04:00'), now), null);
      assert.strictEqual(doneTimeError(new Date('2026-12-21T12:06:00'), now), 'time-future');
      assert.strictEqual(doneTimeError(new Date('2025-12-21T12:00:00'), now), null);
      assert.strictEqual(doneTimeError(new Date('2025-12-01T12:00:00'), now), 'time-too-old');
      assert.strictEqual(doneTimeError(new Date(NaN), now), 'time-invalid');
    });
  });

  describe('a task of a routine with values of its own', function () {
    it('has them only where a shared field is set, an empty list not counting', function () {
      assert.strictEqual(hasOwnFields({ routineId: 'r', groupId: 'g', status: 'open', checklist: [] }), false);
      assert.strictEqual(hasOwnFields({ routineId: 'r', name: 'Sopa inför öppet hus' }), true);
      assert.strictEqual(hasOwnFields({ routineId: 'r', resultPhoto: 'required' }), true);
    });
  });

  describe('full access in admin', function () {
    it('lets board and admin there change a task in any step and publish another’s complete draft', function () {
      const full = who({ memberId: 'board', isAdminish: true, manages: true, full: true });
      const draft = { ...base, status: 'draft', createdByMemberId: 'other' };
      assert.deepStrictEqual(taskActions(draft, full), ['edit', 'publish']);
      assert.deepStrictEqual(taskActions({ ...draft, checklist: [] }, full), ['edit'], 'incomplete: not published');
      assert.ok(taskActions({ ...base, status: 'done' }, full).includes('edit'));
      assert.ok(!taskActions({ ...base, status: 'done' }, who({ isAdminish: true, manages: true })).includes('edit'), 'not in the app');
    });
    it('lets them change an archived routine', function () {
      const archived = { ...base, status: 'archived', createdByMemberId: 'other' };
      const full = { ...who({ memberId: 'board', isAdminish: true, manages: true, full: true }), locked: false, posted: false };
      assert.deepStrictEqual(routineActions(archived, full), ['restore', 'comment', 'edit']);
    });
  });

  describe('what one may do with a routine', function () {
    const routine = { ...base, status: 'published', createdByMemberId: 'other' };
    it('lets anyone who may take and do it, unless one of its tasks is in progress', function () {
      assert.deepStrictEqual(routineActions(routine, { ...who(), locked: false, posted: true }), ['take', 'done']);
      assert.deepStrictEqual(routineActions(routine, { ...who(), locked: true, posted: true }), ['done'], 'locked: Gjort still goes');
      assert.deepStrictEqual(routineActions({ ...routine, confirmation: 'after' }, { ...who(), locked: false, posted: true }), ['take']);
    });
    it('lets any active member post it, one at a time and not while it is done', function () {
      assert.deepStrictEqual(routineActions(routine, { ...who(), locked: false, posted: false }), ['take', 'done', 'post']);
      assert.deepStrictEqual(routineActions(routine, { ...who(), locked: false, posted: true }), ['take', 'done']);
      assert.deepStrictEqual(routineActions(routine, { ...who(), locked: true, posted: false }), ['done']);
      assert.deepStrictEqual(routineActions(routine, { ...who({ active: false }), locked: false, posted: false }), []);
    });
    it('lets its group edit, archive and restore it', function () {
      assert.deepStrictEqual(routineActions(routine, { ...who({ manages: true }), locked: false, posted: true }), ['take', 'done', 'edit', 'archive', 'comment']);
      assert.deepStrictEqual(routineActions({ ...routine, status: 'archived' }, { ...who({ manages: true }), locked: false }), ['restore', 'comment']);
      assert.deepStrictEqual(routineActions({ ...routine, status: 'archived' }, { ...who(), locked: false }), []);
    });
  });
});

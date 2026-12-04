import assert from 'assert';
import { Expenses } from '/imports/common/collections/expenses';
import { ExpenseAccounts } from '/imports/common/collections/expenseAccounts';
import { AuditLog } from '/imports/common/collections/auditLog';
import { setExpenseAccount } from '/imports/common/server/expenses/expenses';

// Setting the account of a submitted expense, a general one or one on the
// wrong account, in the app and in admin alike. Raw inserts: fixtures only.
const prefix = 'expset-';
const raw = (c) => c.rawCollection();

describe('setting an expense\'s account', function () {
  before(async function () {
    await raw(ExpenseAccounts).insertMany([
      { _id: `${prefix}a`, name: 'Keramik', explanation: 'Lera' },
      { _id: `${prefix}b`, name: 'Trä', explanation: 'Virke' },
    ]);
    await raw(Expenses).insertMany([
      { _id: `${prefix}general`, memberId: `${prefix}bo`, status: 'submitted', amount: 120, outsideAccount: true },
      { _id: `${prefix}draft`, memberId: `${prefix}bo`, status: 'pending', amount: 120 },
    ]);
  });

  after(async function () {
    for (const c of [Expenses, ExpenseAccounts]) await raw(c).deleteMany({ _id: { $regex: `^${prefix}` } });
    await raw(AuditLog).deleteMany({ docId: { $regex: `^${prefix}` } });
  });

  it('sets it, keeps the mark that its submitter was outside, and records it', async function () {
    await setExpenseAccount(`${prefix}general`, `${prefix}a`, { userId: 'u1', memberId: `${prefix}dave` });
    const expense = await raw(Expenses).findOne({ _id: `${prefix}general` });
    assert.strictEqual(expense.expenseAccountId, `${prefix}a`);
    assert.strictEqual(expense.outsideAccount, true);
    const logged = await raw(AuditLog).findOne({ docId: `${prefix}general`, action: 'setAccount' });
    assert.deepStrictEqual(logged.changes.expenseAccountId, { from: null, to: `${prefix}a` });
    // And changes a wrong one.
    await setExpenseAccount(`${prefix}general`, `${prefix}b`, { userId: 'u1', memberId: `${prefix}dave` });
    assert.strictEqual((await raw(Expenses).findOne({ _id: `${prefix}general` })).expenseAccountId, `${prefix}b`);
  });

  it("refuses one's own, one not submitted, and an account that is not there", async function () {
    await assert.rejects(setExpenseAccount(`${prefix}general`, `${prefix}a`, { userId: 'u1', memberId: `${prefix}bo` }), /self-review/);
    await assert.rejects(setExpenseAccount(`${prefix}draft`, `${prefix}a`, { userId: 'u1' }), /bad-state/);
    await assert.rejects(setExpenseAccount(`${prefix}general`, `${prefix}none`, { userId: 'u1' }), /not-found/);
  });
});

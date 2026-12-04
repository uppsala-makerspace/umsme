import { Meteor } from 'meteor/meteor';
import { Expenses } from '/imports/common/collections/expenses';
import { ExpenseAccounts } from '/imports/common/collections/expenseAccounts';
import { Members } from '/imports/common/collections/members';
import { recordChange } from '/imports/common/server/auditLog';
import { publishManagerEvent, ManagerEventType } from '/imports/common/server/managerEvents';
import { adminLink } from '/imports/common/lib/links';
import { isInvoice } from '/imports/common/lib/expenseType';

/**
 * Handling a submitted expense in both the app and admin. Who may is the
 * caller's to check (canSetExpenseAccount in the app, the roles in admin);
 * these functions keep the expense whole and record the change.
 */

const DOMAIN = 'expenses';

/**
 * Set or change the account of a submitted expense: a general one (sent in
 * without an account) or one on the wrong account. It goes on to the
 * account's approvers; whether its submitter was outside the account's groups
 * (`outsideAccount`) stays as it was when submitted.
 *
 * @param {{ userId: string, memberId?: string|null, byName?: string }} options
 *   `memberId`, the one setting it (no member: the bare admin login), may not
 *   be its submitter.
 */
export const setExpenseAccount = async (expenseId, accountId, { userId, memberId = null, byName = null }) => {
  const expense = await Expenses.findOneAsync(expenseId);
  if (!expense) throw new Meteor.Error('not-found', 'Expense not found');
  if (expense.status !== 'submitted') throw new Meteor.Error('bad-state', 'Only a submitted expense gets its account set');
  if (memberId && memberId === expense.memberId) throw new Meteor.Error('self-review', 'You cannot handle your own expense');
  const account = accountId ? await ExpenseAccounts.findOneAsync(accountId) : null;
  if (!account) throw new Meteor.Error('not-found', 'Expense account not found');
  if (expense.expenseAccountId === accountId) return;
  await Expenses.updateAsync(expenseId, { $set: { expenseAccountId: accountId }, $unset: { general: '' } });
  await recordChange({
    userId, domain: DOMAIN, action: 'setAccount', docId: expenseId,
    before: { expenseAccountId: expense.expenseAccountId || null }, after: { expenseAccountId: accountId },
  });
  const submitter = await Members.findOneAsync(expense.memberId, { fields: { name: 1 } });
  const url = adminLink(`expense/${expenseId}`);
  await publishManagerEvent(ManagerEventType.EXPENSE_SUBMITTED, {
    subject: 'Expense account set',
    body: `*${submitter?.name || expense.memberId}*'s ${isInvoice(expense) ? 'invoice' : 'expense'} of ${expense.amount} kr `
      + `was put on \`${account.name}\`${byName ? ` by ${byName}` : ''}, for its approvers.${url ? `\n<${url}|Open in admin>` : ''}`,
  });
};

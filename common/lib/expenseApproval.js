/**
 * Who may review (approve or reject) an expense.
 *
 * Pure: takes plain objects, no Meteor, so the rules can be unit tested without
 * a database. The Meteor wiring (role lookup, fetching accounts) lives in
 * app/server/methods/utils.js.
 *
 * Note the deliberate split from *spending* rights: an account's `groupIds`
 * decide who may charge an expense to it (see expenseAccountsFor), while
 * `approverMemberIds` and `approverGroupIds` decide who may review one. Being in
 * the owning group grants no review rights, unless that group is also listed
 * among the approver groups.
 */

/** Roles that may review every expense, regardless of account. */
export const REVIEWER_ROLES = ["admin", "board", "treasurer"];

/**
 * The accounts whose expenses this member may review: those naming the member
 * as an approver, or naming a group the member is an active member of.
 *
 * @param {Array<object>} accounts  All expense accounts
 * @param {string} memberId
 * @param {boolean} hasReviewerRole  Holds admin/board/treasurer
 * @param {Array<string>} memberGroupIds  Groups the member is an active member of
 * @return {Array<string>} account ids
 */
export const approvableAccountIds = (accounts, memberId, hasReviewerRole, memberGroupIds = []) => {
  if (hasReviewerRole) return accounts.map((a) => a._id);
  if (!memberId) return [];
  return accounts
    .filter(
      (a) =>
        (a.approverMemberIds || []).includes(memberId) ||
        (a.approverGroupIds || []).some((g) => memberGroupIds.includes(g))
    )
    .map((a) => a._id);
};

const hasApprovers = (a) => (a.approverMemberIds || []).length > 0 || (a.approverGroupIds || []).length > 0;

/**
 * The accounts whose expenses are this member's to review, as opposed to
 * those they only may: the ones naming the member as an approver or naming a
 * group the member is an active member of, and, for a holder of a reviewer
 * role, those naming no approvers at all (no one else is there to). What the
 * app counts as waiting for the member; always within approvableAccountIds.
 *
 * @param {Array<object>} accounts  All expense accounts
 * @param {string} memberId
 * @param {boolean} hasReviewerRole  Holds admin/board/treasurer
 * @param {Array<string>} memberGroupIds  Groups the member is an active member of
 * @return {Array<string>} account ids
 */
export const assignedAccountIds = (accounts, memberId, hasReviewerRole, memberGroupIds = []) => {
  const named = new Set(approvableAccountIds(accounts, memberId, false, memberGroupIds));
  return accounts
    .filter((a) => named.has(a._id) || (hasReviewerRole && !hasApprovers(a)))
    .map((a) => a._id);
};

/** Statuses a reviewer may look at: everything that has left the submitter's
 *  hands. A `pending` draft is the submitter's private working copy. */
const VISIBLE_TO_REVIEWER = ["submitted", "confirmed", "rejected", "reimbursed"];

/**
 * Whether this member may *read* this expense as a reviewer.
 *
 * Wider than canReviewExpense on purpose: having approved or rejected
 * something, the reviewer still needs to open it — to see the outcome, and to
 * re-read the reason they gave. Only acting on it is restricted to `submitted`.
 *
 * Says nothing about the submitter's own access, which is handled separately.
 *
 * @param {object} expense
 * @param {{memberId: string, accountIds: Array<string>}} reviewer
 * @return {boolean}
 */
export const canViewExpense = (expense, { memberId, accountIds = [], reviewerRole = false } = {}) => {
  if (!expense) return false;
  if (!VISIBLE_TO_REVIEWER.includes(expense.status)) return false;
  if (expense.memberId === memberId) return false;
  // A general one (no account): for the reviewer roles, who set its account.
  if (!expense.expenseAccountId) return reviewerRole;
  return reviewerRole || accountIds.includes(expense.expenseAccountId);
};

/**
 * Whether this member may review this particular expense.
 *
 * Only submitted expenses are reviewable in the app, and never one's own — the
 * same no-self-review rule the admin app enforces. Correcting an already
 * confirmed expense stays an admin/treasurer task.
 *
 * @param {object} expense
 * @param {{memberId: string, accountIds: Array<string>}} reviewer
 * @return {boolean}
 */
export const canReviewExpense = (expense, { memberId, accountIds = [] } = {}) => {
  if (!expense || expense.status !== "submitted") return false;
  if (!expense.expenseAccountId) return false;
  if (expense.memberId === memberId) return false;
  return accountIds.includes(expense.expenseAccountId);
};

/**
 * Whether this member may undo the approval of this expense, sending it back
 * to `submitted` for another review. The same people who may approve it may
 * undo it — not only whoever approved — so a second approver can catch a
 * mistake too. Only while it is `confirmed`: once the treasurer has paid it,
 * correcting it is an admin task.
 *
 * @param {object} expense
 * @param {{memberId: string, accountIds: Array<string>}} reviewer
 * @return {boolean}
 */
export const canUnapproveExpense = (expense, { memberId, accountIds = [] } = {}) => {
  if (!expense || expense.status !== "confirmed") return false;
  if (!expense.expenseAccountId) return false;
  if (expense.memberId === memberId) return false;
  return accountIds.includes(expense.expenseAccountId);
};

/**
 * Whether this member may reject this expense: whoever may approve it, and,
 * for a general one (submitted without an account), a holder of a reviewer
 * role. A general one is never approved before it has an account.
 *
 * @param {object} expense
 * @param {{memberId: string, accountIds: Array<string>, reviewerRole?: boolean}} reviewer
 * @return {boolean}
 */
export const canRejectExpense = (expense, reviewer = {}) => {
  if (canReviewExpense(expense, reviewer)) return true;
  return !!expense && expense.status === "submitted" && !expense.expenseAccountId
    && expense.memberId !== reviewer.memberId && !!reviewer.reviewerRole;
};

/**
 * Whether this member may set or change the account of a submitted expense,
 * sending it on to that account's approvers: a holder of a reviewer role,
 * never on their own.
 *
 * @param {object} expense
 * @param {{memberId: string, reviewerRole?: boolean}} reviewer
 * @return {boolean}
 */
export const canSetExpenseAccount = (expense, { memberId, reviewerRole = false } = {}) =>
  !!expense && expense.status === "submitted" && expense.memberId !== memberId && reviewerRole;

/**
 * Whether an expense submitted on `accountId` (none: general) comes from
 * outside the submitter's accounts: they do not have it through their groups.
 * One who may spend on every account (admin, board, the treasurer) never is.
 *
 * @param {string|null} accountId
 * @param {Array<string>} spendableIds  The accounts of the submitter's groups
 * @param {boolean} seesAll  May spend on every account
 * @return {boolean}
 */
export const isOutsideAccount = (accountId, spendableIds = [], seesAll = false) => {
  if (seesAll) return false;
  return !accountId || !spendableIds.includes(accountId);
};

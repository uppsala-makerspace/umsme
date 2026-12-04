# Expense Reimbursement (Utlägg)

## 1. Overview

Members who buy things for the makerspace can submit expenses in the member
PWA: photograph or upload the receipt, fill in amount and details, and submit.
On the admin side a board member confirms that the expense is legitimate, and
the treasurer pays it out and marks it reimbursed — choosing the bookkeeping
account at the same time. Receipts are stored in Google Drive; Slack is
notified at every step via manager events.

The feature spans all of `common/`, `app/`, and `admin/`. Reimbursed expenses
feed verification series `U` in the accounting export — see
[accounting.md](accounting.md).

### Receipt or invoice

A new expense starts with a choice (`/expenses/new?type=receipt|invoice`):

- **Receipt (kvitto)** — the member has paid and is reimbursed.
- **Invoice (faktura)** — not paid yet; the treasurer pays the supplier. It
  needs a **due date** to be submitted, and the place field is the **supplier**.

Either can be a photo or a **PDF** (at most 10 MB). Photos are downscaled in
the browser; a PDF is stored as is and opened in a new tab rather than shown
inline.

The workflow is the same for both. An invoice's final step is "paid" rather
than "reimbursed", but the stored status is `reimbursed` either way, so
budgets, the bookkeeping export and bank matching need no special case. The
type can be changed while the expense is editable. Field
`type` (`receipt` | `invoice`, missing means receipt) and `dueDate` on the
expense; the rules are in `common/lib/expenseType.js`.

In admin the reimburse queue splits into **Invoices to pay**, soonest due date
first, and **Receipts to reimburse**. An invoice's page says "Mark as paid",
shows the due date, and points to the payment details on the invoice instead
of the member's bank account.

## 2. Access Control

Expense features in the member app are visible only to members for whom
`expenseAccessAllowed` returns true (`app/server/methods/utils.js`): the
user has the `admin`, `board` or `treasurer` role, the member is an active member of a group that
has at least one expense account (section 3), the member is an appointed
approver, **or** the member has a paid membership: any member may send in an
expense agreed beforehand (section 3, "Outside one's accounts"). The flag is exposed to the client
as `expensesAllowed` in the member info payload and also gates the bank-details
section of the profile (section 7).

Admin actions are role-gated per method (section 6), and **no one can review
their own expense**: confirm, unconfirm and reject refuse when the acting
admin's member record is the submitter (`assertNotOwnExpense`). Two
exceptions for the treasurer. They may confirm, and undo confirming, their own
**invoice** (`assertMayReviewOwn`): it is paid to the supplier, not to them.
Their own receipt still needs someone else's confirmation. And reimburse
refuses too, except for the treasurer, who may pay out their own expense once
it is confirmed; for a receipt that confirmation is someone else's, the
control.

## 3. Expense Accounts and Groups

An **expense account** is the category a member picks when submitting an
expense. Per the workshops-and-groups guideline (`inbox/Riktlinjer.md`) every
account belongs to one or more **groups**, which decides who may spend on it:

- `expenseAccount.groupIds` — the groups the account belongs to. Their active
  members may make expenses on it, and the account is listed on each of those
  groups' pages (app and admin).
- `expenseAccount.approverMemberIds` — the expense approvers (the guideline
  requires at least two). They must be **active members of the account's
  groups**; the admin picker only offers those, and a deny rule on the
  collection enforces it server-side. In admin, groups are added and removed
  one at a time on the account page; removing a group that would leave an
  approver outside the account's groups asks for confirmation, naming them,
  and then drops those approvers in the same update.
- `expenseAccount.approverGroupIds` — whole groups whose **active members**
  may all approve on the account, in addition to the named approvers. Any
  group may be chosen, not only the account's own, so for example a finance
  group can approve for several accounts. The admin page lists them with their
  number of active members, and the "at least two" warning counts named
  approvers and approver-group members together. A group named here cannot be
  deleted.

Helpers in `app/server/methods/utils.js` implement the access rules:
`myActiveGroupIds`, `myGroupExpenseAccounts`, `seesAllExpenseAccounts`
(admin/board/treasurer), and `expenseAccountsFor` — the last one is the single
source for "which accounts are this member's own" (`mine` in
`expenses.getAccounts`, the picker's "Your accounts").

**Outside one's accounts, and general expenses.** Members who are in no group
with an account sometimes make an expense agreed beforehand with someone. The
account is chosen first, when the expense is started (receipt and invoice are
greyed out until then), and can be changed on the draft, in three: **my
accounts** (the default: those of the groups one is an active member of —
for admin, board and the treasurer too, as when approving), **other accounts**, or
**unspecified**, a general one without an account (kept on the draft as
`general`). With no accounts of one's own, mine says so instead of a list.
Turning to other accounts or unspecified shows a big warning right below the
choice at once: the expense is rejected unless agreed beforehand, and the note
should say with whom; not for admin, board and the treasurer, who may use
every account (`mayUseAll` from `expenses.getAccounts`, `seesAllExpenseAccounts`)
and whose expenses are never marked outsideAccount. When submitted, `outsideAccount` is set if the
account is not among the member's own, or there is none
(`isOutsideAccount` in `common/lib/expenseApproval.js`; never for those who
see every account). The flag stays when the account is set later, and is
worked out anew when resubmitted. Reviewers see it plainly: a warning on the
expense in the app and in admin, a badge in the app's Approve list, a chip in
admin's lists.

A general expense (submitted, no account) waits for the reviewer roles
(admin, board, treasurer): it is counted for them and listed under their
expenses to approve. They **set its account** (`expenses.setAccount` in both
apps, `setExpenseAccount` in `common/server/expenses/expenses.js`, recorded in
the audit log), and it goes on to that account's approvers; they may also
change a wrongly chosen account of any submitted expense. A general expense
can be rejected but not approved or confirmed until it has an account
(`canRejectExpense`, `canSetExpenseAccount`; admin's confirm refuses with
`missing-account`).

In the app the account's approvers, and holders of the admin, board and
treasurer roles, approve and reject (`canReviewExpense`); in admin
confirm/reject/reimburse stay role-based (section 6).

**What waits for whom.** A reviewer role may approve on every account, but
only some are the member's to approve (`assignedAccountIds` in
`common/lib/expenseApproval.js`): the accounts naming them as an approver or
naming a group they are an active member of, and, for a reviewer role, the
accounts naming no approvers at all (no one else is there to). The red count
on the home page's Expenses card and on the Approve tab counts only those
(`findInfoForUser`, `expenses.getToApprove`'s `pending`); the Approve tab lists
the rest the role allows below them, under "Others you may also approve"
(`otherPending`), uncounted. So the board is not told to approve what an
account's own approvers are there for, and what is theirs is not lost among
the rest.

### The group's account overview (app)

A group's page lists its expense accounts at the bottom — for the group's
active members only (same gate as the member list). Each card opens
`/expense-accounts/:accountId` — deliberately *not* group-scoped, since an
account can belong to several groups — a read-only overview of everything booked
on that account, served by `expenses.getAccountExpenses`:

- A year filter (defaults to the current year, "all years" available), applied
  to the **receipt date**.
- The **budget** for the selected year, if one is set: what is spent, with the
  same progress bar as the budget view. What counts as spent follows the
  status filter; rejected expenses never count. Years that only have a budget
  can be picked too. "All years" shows no budget. The box folds out to show
  the year's reimbursements per bookkeeping account, like the cards in the
  budget view.
- Three totals of what is shown: reimbursed, confirmed, submitted.
- One card per expense showing submitter, and the **status with the date that
  status change refers to** (submitted → `submittedAt`, confirmed →
  `confirmedAt`, rejected → `rejectedAt`, reimbursed → `reimbursedDate`) plus
  the amount. The shared `statusDate` helper in
  `app/imports/pages/expenses/utils.js` picks both, and is used by the member's
  own expense list too.
- Tapping a card expands the receipt date, place, a truncated note, the status
  timeline (submitted, rejected, confirmed by/at, bookkeeping account,
  reimbursement date — each row appears once that step has happened) and a
  **Show receipt** button that opens the receipt image in a dialog (signed URL,
  minted after the same authorization — see section 5).

Drafts (`pending`) are excluded — they are not claims yet. The view
deliberately shows *other members'* expenses and receipts: the receipts are the
evidence for what the group has spent. Drive ids are never exposed.

From the same page a member can **create** an expense on that account — the
button opens `/expenses/new?account=<id>&returnTo=<the account page>`, so
`expenses.create` preselects the account (validated like any other account
choice) and finishing the expense returns to the account page. The `returnTo`
parameter is honoured by the new/detail pages for save, submit and abort, and
only when it is an in-app path (`safeReturnTo` in
`app/imports/pages/expenses/utils.js`). The expanded card has a link to the
expense page, carrying the same `returnTo`, for the member's own expenses
(where a submitted expense can be retracted and a rejected one edited) and for
every expense the member may see as a reviewer (`canViewExpense`). A submitted
expense the member may approve is marked **Waiting for you** and its link reads
**Review** instead of **Show**. The status filter normally starts at confirmed
and reimbursed, but adds submitted when something waits for the member, so an
approver sees it straight away; on the expense page they approve or reject it,
or undo an approval. The DTO's `canOpen` and `canReview` flags drive this
without exposing member ids.

The expense's own page shows the same review trail once the expense is locked:
submitted date, who confirmed it and when, the bookkeeping account and the
reimbursement date (`expenses.getOne` resolves `confirmedByName`; it stays null
when the confirmer had no member record, since `confirmedBy` is then never set). The expense page links back to its account (the picked account
while editing, the saved one otherwise). Back navigation everywhere is the
standard top-bar arrow — the account page is registered in `DETAIL_PAGES`
(`app/imports/components/TopBar/index.jsx`) with `/groups` as its fallback.

### Budgets

Each expense account can have a **budget per calendar year**. It is set and
revised in the admin app, on the account's page, by anyone with the `admin`,
`board` or `treasurer` role (`expenseBudgets.add` in
`admin/server/methods/expenseBudgets.js`).

- A budget is never edited in place. Revising it adds a new entry in the
  `expenseBudgets` collection with an amount, a date, a comment and who set
  it. An entry made by mistake can be removed (`expenseBudgets.remove`); the
  previous entry for the year then applies again. The first entry of a year may skip the comment; every later one must say
  why the budget changed.
- The budget in force is the entry with the **latest date**; the time it was
  saved breaks ties. The others are its history, shown in admin newest first.
- An expense counts towards the year of its **receipt date**, the same rule as
  the account overview's year filter.
- An account that has a budget cannot be deleted, just like one with expenses.

In the app, the **Accounts** tab on `/expenses` has a **List / Budget**
toggle (`?tab=accounts&view=budget`). The budget view, served by
`expenses.getBudgetOverview`, shows the same accounts as the list, per account
with the year's budget, what is spent, what is **remaining** and a bar
that turns red when overspent. Checkboxes next to the year choose which
statuses count as spent: **submitted**, **confirmed** and **reimbursed**
(which includes paid invoices). Confirmed and reimbursed are on by default.

Rejected expenses and drafts never count.

The view also shows **where the money was booked**: reimbursed expenses summed
per bookkeeping account, once across all shown accounts and once per expense
account. The bookkeeping account is chosen at reimbursement, so this part
counts only reimbursed expenses, whatever the checkboxes say. The names come
from `accounting.expense.accountOptions`, which the app's `settings.json` needs
too — the same list as the admin app's. Without it only the account numbers
show. The rules live in
`common/lib/expenseBudget.js`, which both apps use and
`admin/tests/expenseBudget.tests.js` covers.

## 4. Lifecycle

Statuses (`expenses.status`): `pending → submitted → confirmed → reimbursed`,
with `rejected` as a side exit and three backward transitions (undoing a confirmation exists in both apps).

| Transition | Who (where) | Method | Notes |
| --- | --- | --- | --- |
| create → `pending` | member (app) | `expenses.create` | photo uploaded to Drive first |
| edit while `pending`/`rejected` | member (app) | `expenses.update`, `expenses.replacePhoto` | amount, account, place, date, note |
| `pending`/`rejected` → `submitted` | member (app) | `expenses.submit` | requires amount > 0 and an expense account, or `general`; sets or clears `outsideAccount`; clears any old rejection reason |
| account set while `submitted` | admin/board/treasurer (app and admin) | `expenses.setAccount` | a general one, or a wrongly chosen account; not your own; goes on to the account's approvers |
| `submitted` → `pending` | member (app) | `expenses.retract` | pull back for editing |
| `pending`/`rejected` → deleted | member (app) | `expenses.abort` | deletes the expense and trashes the Drive file |
| `submitted` → `confirmed` | admin/board/treasurer (admin) | `expenses.confirm` | not your own, but the treasurer their own invoice; sets `confirmedAt/By` |
| `submitted` → `confirmed` | account approver or admin/board/treasurer (app) | `expenses.approve` | not your own; sets `confirmedAt/By` |
| `submitted` → `rejected` | account approver or admin/board/treasurer (app) | `expenses.reject` | reason required |
| `confirmed` → `submitted` | account approver or admin/board/treasurer (app) | `expenses.unapprove` | undo an approval made by mistake; anyone who may review the account, not your own; clears `confirmedAt/By`; refused once reimbursed |
| `confirmed` → `submitted` | admin/board/treasurer (admin) | `expenses.unconfirm` | undo a confirmation; not your own, but the treasurer their own invoice; clears `confirmedAt/By`; refused once reimbursed |
| `submitted`/`confirmed` → `rejected` | admin/board/treasurer (admin) | `expenses.reject` | reason required (shown to the member); clears `confirmedAt/By` |
| `confirmed` → `reimbursed` | treasurer/admin (admin) | `expenses.reimburse` | the treasurer also their own, admins not their own; sets `bookkeepingAccount`, `reimbursedDate`, `reimbursedAt/By` — see [accounting.md](accounting.md) §4 |
| `reimbursed` → `confirmed` | treasurer/admin (admin) | `expenses.unreimburse` | keeps `bookkeepingAccount`/`reimbursedDate` as defaults for a redo |

All writes go through server methods; direct client writes to the collection
are denied. Every step publishes a manager event (`expenseSubmitted`,
`expenseRetracted`, `expenseConfirmed`, `expenseUnconfirmed`, `expenseRejected`,
`expenseReimbursed`, `expenseUnreimbursed`) that typically lands in Slack.

## 5. Receipts

### Storage

Receipt images live in Google Drive on a shared drive, uploaded server-side
through a service account (`common/server/googleDrive.js`; configured under
`settings.private.googleDrive`: `keyFile`, `sharedDriveId`, `rootFolder`).
Before upload the client downscales the image (long edge ≤ 1600 px, JPEG) to
keep uploads fast. The member can take a photo or upload a file — both
options are offered on all devices. Deleting an expense **trashes** the Drive
file rather than hard-deleting it (the service account's Content manager role
cannot permanently delete on a shared drive).

### Serving — signed capability URLs

An `<img>` request carries no DDP session, so receipts are served over HTTP
with signed, unguessable URLs
(`/api/expenses/:id/receipt?v=<driveFileId>&t=<token>`, minted by
`common/server/receiptToken.js` and mounted in both the app and admin):

- The token is an HMAC over expense id + Drive file id + a day bucket,
  keyed by `settings.private.receiptTokenSecret`.
- It is minted only by methods that already passed authorization (owner in
  the app, an active member of the account's groups in the group overview, role
  in admin) — the endpoint then trusts it like a signed S3 URL.
- Scoping to the Drive file id means replacing the photo changes the URL;
  day-bucketing keeps URLs stable for browser caching while a leaked URL
  expires within ~48 hours.

## 6. Admin Workflows

Menu group **Expenses** in the admin app:

| Page | Route | Contents |
| --- | --- | --- |
| All | `/expenses` | every expense (paged on the server) |
| Confirm | `/expenses/confirm` | work queue: status `submitted` |
| Reimburse | `/expenses/reimburse` | work queue: status `confirmed` |
| Expense accounts | `/expenses/accounts` | manage expense-account categories |

The expense detail view (`/expense/:id`) shows the receipt (click to zoom),
member, amount, category (with its accounting dimensions), and the member's
bank details for making the payment. Action buttons follow the status:
Confirm/Reject when submitted; a reimburse panel (bookkeeping-account
dropdown + payment-date picker + button) and Reject when confirmed; Undo when
reimbursed.

**Expense accounts** are the categories members choose from. They have a
name, an explanation, and dimension tags used by the accounting export —
deliberately no fixed ledger account (the treasurer picks that per expense).
An account used by any expense cannot be deleted.

## 7. Member Bank Details

So the treasurer can actually pay, members with expense access get a bank
section on their profile page (app). It is only used for receipts; an invoice
is paid to the supplier with the details on the invoice. The section has: bank name, clearing number, account
number, and account-holder name (the holder is sometimes not the member).
The numbers are stored as entered — no zero-padding or combining; the
treasurer's bank validates the format. The admin expense view shows them
next to the reimburse action, including a digits-only "combined" convenience
string.

Fields on `members`: `bankName`, `bankClearing`, `bankAccountNumber`,
`bankAccountHolder`. They are hidden in the admin members table and only
persisted from the profile when the bank section was shown (a regular
profile save never clobbers them).

## 8. Data Model Summary

`expenses` (see `common/lib/models.js`):

| Field | Meaning |
| --- | --- |
| `memberId`, `amount`, `date`, `place`, `note` | what/who/when |
| `expenseAccountId` | chosen expense-account category; none on a submitted general one |
| `outsideAccount` | set when submitted from outside the submitter's own accounts, or as general |
| `driveFileId`, `mimeType` | the receipt in Google Drive |
| `status` | `pending` / `submitted` / `confirmed` / `rejected` / `reimbursed` |
| `submittedAt`, `confirmedAt/By`, `rejectedAt/By`, `rejectionReason`, `reimbursedAt/By` | audit trail |
| `bookkeepingAccount`, `reimbursedDate` | accounting fields set at reimbursement ([accounting.md](accounting.md)) |

`expenseAccounts`: `name`, `explanation`, `dimensions` (dimension nr →
object code), `groupIds` (owning groups), `approverMemberIds` (expense
approvers, from those groups), `approverGroupIds` (groups whose active members
may approve), `createdAt`.

`expenseBudgets`: one document per budget revision — `expenseAccountId`,
`year`, `amount`, `setAt`, `comment`, `setBy` (member id, omitted for actors
without a member record), `createdAt`. Never edited; entries are only added or,
to correct a mistake, removed. All client writes are denied, so the only way in
is through the admin methods.

Client writes to `expenseAccounts` are admin/board-only, and a deny rule
rejects approvers who are not active members of the account's groups
(`common/collections/expenseAccounts.js`). A group cannot be deleted while an
account still references it.

## Related Documentation

- [accounting.md](accounting.md) -- how reimbursed expenses become SIE verifications
- [auth-and-roles.md](auth-and-roles.md) -- roles and the user/member link
- [messaging-notifications.md](messaging-notifications.md) -- manager events / Slack
- [configuration.md](configuration.md) -- settings including `private.googleDrive`, `private.receiptTokenSecret`

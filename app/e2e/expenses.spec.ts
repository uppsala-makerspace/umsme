import { test, expect } from '@playwright/test';
import { openAs } from './helpers';
import en from '../imports/i18n/en.json';

// One's own expenses, and those sent in from outside the submitter's
// accounts or as general (scenarios/e2e.js). Each test has expenses of its own.

test.describe('Expenses', () => {
  test('removing a draft is confirmed in place, and can be called off', async ({ page }) => {
    await openAs(page, 'steering', '/expenses');
    // Steering's one draft, the only one waiting to be submitted.
    await page.getByRole('link', { name: /Date/ }).first().click();
    await page.getByRole('button', { name: en.expenseAbort }).click();
    const confirm = page.getByRole('group', { name: en.expenseAbort });
    await expect(confirm).toContainText(en.expenseAbortConfirm);
    await confirm.getByRole('button', { name: en.cancel }).click();
    await expect(confirm).toHaveCount(0);
    await expect(page.getByRole('button', { name: en.expenseAbort })).toBeVisible();
  });

  test('a new expense starts with its account, receipt and invoice greyed out until chosen', async ({ page }) => {
    await openAs(page, 'quarterly', '/expenses/new');
    const receipt = page.getByRole('button', { name: new RegExp(en.expenseTypeReceipt) });
    await expect(receipt).toBeDisabled();
    // Mine first: a member in no group has none, and is told so.
    await expect(page.getByRole('radio', { name: en.expenseAccountMine })).toBeChecked();
    await expect(page.getByText(en.expenseNoOwnAccounts)).toBeVisible();
    await page.getByRole('radio', { name: en.expenseAccountUnspecified }).check();
    await expect(page.getByRole('alert')).toContainText(en.expenseOutsideWarningGeneral);
    await expect(receipt).toBeEnabled();
    await receipt.click();
    // The account goes along with the type, in the URL.
    await expect(page).toHaveURL(/account=general/);
  });

  test('a member in no group sends one in on another account, warned that it is rejected unless agreed', async ({ page }) => {
    await openAs(page, 'quarterly', '/expenses');
    await page.getByRole('link', { name: /Utkast utanför/ }).click();
    await page.getByRole('radio', { name: en.expenseAccountUnspecified }).check();
    const warning = page.getByRole('alert');
    await expect(warning).toContainText(en.expenseOutsideWarningTitle);
    await expect(warning).toContainText(en.expenseOutsideWarningGeneral);
    // Turning to the others warns at once, before an account is chosen.
    await page.getByRole('radio', { name: en.expenseAccountOther }).check();
    await expect(warning).toContainText(en.expenseOutsideWarning);
    await page.getByRole('combobox', { name: en.expenseAccount }).selectOption({ label: 'E2E kansli' });
    await expect(warning).toContainText(en.expenseOutsideWarning);
    await page.getByRole('button', { name: en.expenseSubmit }).click();
    await expect(page.getByRole('button', { name: en.expenseSubmit })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /E2E kansli/ })).toBeVisible();
  });

  test('the board puts a general one on an account, and may approve it only then', async ({ page }) => {
    await openAs(page, 'board', '/expenses?tab=approve');
    await page.getByRole('link', { name: /Allmänt utlägg, Bertil sa ok/ }).click();
    await expect(page.getByRole('alert')).toContainText(en.expenseOutsideReviewer);
    await expect(page.getByText(en.expenseNoAccount)).toBeVisible();
    await expect(page.getByRole('button', { name: en.expenseApprove, exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: en.expenseReject, exact: true })).toBeVisible();
    await page.getByLabel(en.expenseSetAccount).selectOption({ label: 'E2E obevakat' });
    await page.getByRole('button', { name: en.expenseSaveAccount }).click();
    await expect(page.getByRole('button', { name: en.expenseApprove, exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /E2E obevakat/ })).toBeVisible();
  });

  test('an account\'s approver sees one from outside its groups marked', async ({ page }) => {
    await openAs(page, 'groupLeader', '/expenses?tab=approve');
    const row = page.getByRole('listitem').filter({ hasText: 'Utanför kontot, Gustav sa ok' });
    await expect(row).toContainText(en.expenseOutsideBadge);
    await row.getByRole('link').click();
    await expect(page.getByRole('alert')).toContainText(en.expenseOutsideReviewer);
    await expect(page.getByRole('button', { name: en.expenseApprove, exact: true })).toBeVisible();
  });

  test('the board\'s own accounts are those of its groups; it may use any other without a warning', async ({ page }) => {
    await openAs(page, 'board', '/expenses/new');
    // The board is in the premises group, whose accounts are its own.
    const select = page.getByRole('combobox', { name: en.expenseAccount });
    await expect(select.locator('option', { hasText: 'E2E kansli' })).toHaveCount(1);
    await expect(select.locator('option', { hasText: 'Keramik' })).toHaveCount(0);
    await page.getByRole('radio', { name: en.expenseAccountOther }).check();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await select.selectOption({ label: 'Keramik' });
    await expect(page.getByRole('alert')).toHaveCount(0);
  });
});

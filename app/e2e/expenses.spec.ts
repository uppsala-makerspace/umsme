import { test, expect } from '@playwright/test';
import { openAs } from './helpers';
import en from '../imports/i18n/en.json';

// One's own expenses. Read-only: the seeded draft (scenarios/e2e.js) is shared
// with nothing else in the app's suite, and is left as it is.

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
});

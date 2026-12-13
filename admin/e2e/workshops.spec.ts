import { test, expect, type Page } from '@playwright/test';
import { openAs } from './helpers';
import { dataRows, expectSearch, sortBy } from './lists';
import { field, action, saveButton, confirmed, deleteConfirmed, openTab } from './forms';

// Workshops and areas of interest: list, add, edit, completeness, steering
// group, image, delete, and who sees them. Written against the Blaze pages
// and meant to pass against their replacement (see liability.spec.ts).

const CERAMICS = 'Keramikverkstaden';
const RETRO = 'Retrodatorer';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const rows = dataRows;

const openWorkshop = async (page: Page, name: string) => {
  await openAs(page, 'admin', '/workshops');
  await page.getByText(name, { exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(name);
};

test.describe('Workshops and areas of interest', () => {
  test('lists them with kind and status', async ({ page }) => {
    await openAs(page, 'admin', '/workshops');
    await expect(page.getByRole('heading', { name: /workshops/i, level: 1 })).toBeVisible();
    await expect(rows(page).filter({ hasText: CERAMICS })).toContainText(/established/i);
    await expect(rows(page).filter({ hasText: RETRO })).toContainText(/area ?of ?interest/i);
  });

  test('the board sees them too', async ({ page }) => {
    await openAs(page, 'board', '/workshops');
    await expect(page.getByText(CERAMICS, { exact: true })).toBeVisible();
  });

  test('the treasurer does not see them', async ({ page }) => {
    await openAs(page, 'treasurer', '/workshops');
    await expect(page.getByRole('heading', { name: /workshops/i, level: 1 })).toBeVisible();
    await expect(page.getByText(CERAMICS, { exact: true })).not.toBeVisible();
  });

  test('searches and sorts the list', async ({ page }) => {
    await openAs(page, 'admin', '/workshops');
    await expect(page.getByText(CERAMICS, { exact: true })).toBeVisible();
    await sortBy(page, 'Status', 'descending');
    await expect(rows(page).first()).toContainText(/trial/i);
    await expectSearch(page, 'retro', RETRO, CERAMICS);
  });

  test('adds a workshop and shows its page', async ({ page }) => {
    await openAs(page, 'admin', '/workshops');
    await action(page, /^add workshop/i).click();
    await field(page, 'Name (Swedish)').fill('E2E ny verkstad');
    await action(page, /^(add|save|create)$/i).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('E2E ny verkstad');
  });

  test('edits a workshop', async ({ page }) => {
    await openWorkshop(page, 'E2E edit verkstad');
    await field(page, 'Description (Swedish, markdown)').fill('En verkstad för test.');
    await field(page, 'Slack channel').fill('#e2e-verkstad');
    await page.getByRole('combobox', { name: 'Status' }).selectOption('trial');
    await page.getByRole('combobox', { name: 'Categories' }).fill('kur');
    await page.getByRole('listbox').getByRole('option', { name: 'Kurs' }).click();
    await saveButton(page).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/E2E edit verkstad|^Workshops/);

    await openWorkshop(page, 'E2E edit verkstad');
    await expect(field(page, 'Description (Swedish, markdown)')).toHaveValue('En verkstad för test.');
    await expect(field(page, 'Slack channel')).toHaveValue('#e2e-verkstad');
    await expect(page.getByRole('button', { name: 'Kurs Remove Kurs' })).toBeVisible();
  });

  test('sets the steering group and the spaces, on save', async ({ page }) => {
    const primary = page.getByRole('combobox', { name: 'Primary space' });
    const secondary = page.getByRole('combobox', { name: 'Secondary spaces' });
    const ceramicsRoom = page.getByRole('button', { name: 'Keramikrummet (Floor 2)' });
    await openWorkshop(page, 'E2E links verkstad');
    await page.getByRole('combobox', { name: 'Steering group' }).selectOption({ label: 'Styrgrupp Keramik' });
    await primary.selectOption({ label: 'Stora rummet (Floor 1)' });
    await secondary.fill('keramik');
    await page.getByRole('listbox').getByRole('option', { name: 'Keramikrummet (Floor 2)' }).click();
    await expect(ceramicsRoom).toBeVisible();
    await saveButton(page).click();
    await expect(page.getByText(/^saved\.?$/i)).toBeVisible();

    await openWorkshop(page, 'E2E links verkstad');
    await expect(page.getByRole('link', { name: 'Open Styrgrupp Keramik' })).toBeVisible();
    await expect(page.getByText(/2 active members/i)).toBeVisible();
    await expect(primary.locator('option:checked')).toHaveText('Stora rummet (Floor 1)');
    await expect(ceramicsRoom).toBeVisible();
    await page.getByRole('img', { name: 'Remove Keramikrummet (Floor 2)' }).click();
    await saveButton(page).click();
    await expect(page.getByText(/^saved\.?$/i)).toBeVisible();
    await openWorkshop(page, 'E2E links verkstad');
    await expect(secondary).toBeVisible();
    await expect(ceramicsRoom).not.toBeVisible();
  });

  test('tells what the guideline still misses', async ({ page }) => {
    await openWorkshop(page, CERAMICS);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(/incomplete/i);
    await expect(page.getByText(/missing/i).first()).toContainText(/image/i);
  });

  test('shows the steering group and its members', async ({ page }) => {
    await openWorkshop(page, CERAMICS);
    await expect(page.getByRole('link', { name: /Styrgrupp Keramik/ })).toBeVisible();
    await expect(page.getByText(/2 active members/i)).toBeVisible();
  });

  test('uploads and removes an image', async ({ page }) => {
    await openWorkshop(page, RETRO);
    await openTab(page, /^image$/i);
    await page.locator('input[type="file"]').setInputFiles({ name: 'retro.png', mimeType: 'image/png', buffer: PNG });
    await action(page, /^upload image$/i).click();
    await expect(page.getByRole('img', { name: RETRO })).toBeVisible();
    await confirmed(page, /^remove image$/i);
    await expect(page.getByText(/no image uploaded/i)).toBeVisible();
  });

  test('deletes a workshop', async ({ page }) => {
    await openWorkshop(page, 'E2E delete verkstad');
    await deleteConfirmed(page);
    await expect(page.getByText(CERAMICS, { exact: true })).toBeVisible();
    await expect(page.getByText('E2E delete verkstad', { exact: true })).not.toBeVisible();
  });
});

test.describe('Workshop tabs', () => {
  test('lists what refers to a workshop, the tab in the URL', async ({ page }) => {
    await openWorkshop(page, CERAMICS);
    await expect(page.getByRole('tab', { name: /^details$/i, selected: true })).toBeVisible();
    await openTab(page, /^references \(\d+\)$/i);
    await expect(page).toHaveURL(/\?tab=references$/);
    await expect(page.getByRole('link', { name: 'Drejskiva' })).toBeVisible();
    await expect(page.getByRole('heading', { name: /through the steering group/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /^expense accounts \(\d+\)$/i })).toBeVisible();
    await openTab(page, /^image$/i);
    await page.goBack();
    await expect(page.getByRole('tab', { name: /^references/i, selected: true })).toBeVisible();
  });
});

test.describe('Courses', () => {
  test('a course has its semesters: one is added, and a participant is added to the one under way', async ({ page }) => {
    await openWorkshop(page, 'E2E kurser');
    await openTab(page, /^semesters$/i);
    // The semester under way: Pia's children, paid for.
    const semester = page.getByRole('region').or(page.locator('section')).filter({ hasText: 'E2E termin' }).first();
    await semester.getByRole('button', { name: 'Participants' }).click();
    await expect(rows(page).filter({ hasText: 'Lilla Familj' })).toContainText('Paid');
    await page.getByRole('combobox', { name: 'Add a participant' }).fill('Maja');
    await page.getByRole('listbox').getByRole('option', { name: /Maja Medlem/ }).click();
    await expect(rows(page).filter({ hasText: 'Maja Medlem' })).toContainText('Not paid');

    await page.getByRole('button', { name: 'Add semester' }).click();
    await page.getByRole('textbox', { name: 'Name (Swedish)', exact: true }).fill('E2E admintermin');
    await page.getByRole('textbox', { name: 'First day', exact: true }).fill('2099-08-20');
    await page.getByRole('textbox', { name: 'Last day', exact: true }).fill('2099-12-15');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText(/E2E admintermin/)).toBeVisible();
  });
});

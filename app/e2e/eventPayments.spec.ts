import { test, expect, type Page } from '@playwright/test';
import { openAs } from './helpers';
import en from '../imports/i18n/en.json';

// Paying for an event in the web shop, and signing up the day it is held
// (scenarios/e2e.js): "E2E paid course", members 100 kr (item kursm), others
// 150 kr (kurs). Today's started an hour ago; Fredrik signed up and paid, Kalle
// paid without signing up. The app runs in English.

const COURSE = 'E2E paid course';

/** Open today's event of the course, the first of it in the calendar. */
const openToday = async (page: Page, persona: string) => {
  await openAs(page, persona, '/calendar');
  await page.getByRole('link', { name: new RegExp(COURSE) }).first().click();
  await expect(page.getByRole('heading', { name: COURSE, level: 2 })).toBeVisible();
};

test.describe('Paying for an event', () => {
  test('the event says what it costs, and one who has paid sees so', async ({ page }) => {
    await openToday(page, 'family');
    await expect(page.getByText('100 kr for members, 150 kr for others')).toBeVisible();
    await expect(page.getByText(en.eventPaid)).toBeVisible();
  });

  test('paying again from the event chooses it, and warns that it is paid', async ({ page }) => {
    await openToday(page, 'family');
    await page.getByRole('link', { name: en.eventPayAgain }).click();
    await expect(page).toHaveURL(/\/store\/kursm\?event=/);
    await expect(page.getByLabel(en.storeForEvent).locator('option:checked')).toContainText(COURSE);
    await expect(page.getByText(en.storeEventPaidAlready)).toBeVisible();
  });

  test('one who has not paid is offered the web shop, the event chosen', async ({ page }) => {
    await openToday(page, 'base');
    await page.getByRole('link', { name: en.eventPayInShop }).click();
    await expect(page.getByLabel(en.storeForEvent).locator('option:checked')).toContainText(COURSE);
    await expect(page.getByText(en.storeEventPaidAlready)).toHaveCount(0);
  });

  test('going straight to the item offers the day\'s event, and yesterday\'s', async ({ page }) => {
    await openAs(page, 'base', '/store/kursm');
    const select = page.getByLabel(en.storeForEvent);
    await expect(select.locator('option:checked')).toContainText(COURSE);
    // None, yesterday's and today's: today's is the one chosen.
    await expect(select.locator('option')).toHaveCount(3);
  });

  test('the host sees who has paid, and who paid without signing up', async ({ page }) => {
    await openToday(page, 'steering');
    const fredrik = page.getByRole('listitem').filter({ hasText: 'Fredrik Familj' });
    await expect(fredrik.getByText(en.participantPaid, { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: en.participantsOtherPayers })).toBeVisible();
    await expect(page.getByText('Kalle Kvartal')).toBeVisible();
    await expect(page.getByText('För Kalles vän')).toBeVisible();
  });

  test('one may sign up the day it is held, after it has started', async ({ page }) => {
    await openToday(page, 'expiring');
    await page.getByRole('button', { name: en.registrationSignUp }).click();
    await expect(page.getByText(en.registrationState_approved, { exact: true })).toBeVisible();
  });
});

import { test, expect, type Page } from '@playwright/test';
import { openAs, testUsers } from './helpers';
import en from '../imports/i18n/en.json';

// Courses (scenarios/e2e.js): E2E courses with its semester under way, whose
// fee Pia (familyParent) has paid for Lilla Familj and Stora Barnet; a course
// evening today without registration, and cooking in five days with seats.

const openCourse = async (page: Page, persona: string) => {
  await openAs(page, persona, '/workshops');
  await page.getByRole('button', { name: en.courses, exact: true }).click();
  await page.getByRole('link', { name: /E2E courses/ }).first().click();
  await expect(page.getByRole('heading', { name: 'E2E courses' }).first()).toBeVisible();
};

/** An event, from the calendar, loading more until it shows. */
const openEvent = async (page: Page, persona: string, name: string) => {
  await openAs(page, persona, '/calendar');
  const link = page.getByRole('link', { name: new RegExp(name) }).first();
  const more = page.getByRole('button', { name: en.eventsLoadMore });
  await expect(link.or(more).first()).toBeVisible();
  while (!(await link.isVisible()) && (await more.isVisible())) {
    await more.click();
    await page.waitForTimeout(300);
  }
  await link.click();
  await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
};

test.describe('Courses', () => {
  test('the Courses tab lists a course, whose page shows its semester and fee', async ({ page }) => {
    await openCourse(page, 'member');
    await expect(page.getByText('E2E semester', { exact: true })).toBeVisible();
    await expect(page.getByText(new RegExp(en.courseFee.replace('{{amount}}', '300')))).toBeVisible();
  });

  test('a payer enrols without paying, and pays in the web shop for the unpaid', async ({ page }) => {
    await openCourse(page, 'familyParent');
    // The semester under way (another test may add one).
    const semester = page.getByRole('listitem').filter({ hasText: 'E2E semester' }).first();
    // The children, paid for already.
    const lilla = semester.getByRole('listitem').filter({ hasText: 'Lilla Familj' });
    await expect(lilla).toContainText(en.coursePaid);
    // Pia enrols herself, not paying.
    const enrolment = semester.getByRole('group', { name: en.courseEnrol });
    await enrolment.getByLabel(new RegExp(testUsers.familyParent.name as string)).check();
    await enrolment.getByRole('button', { name: en.courseEnrol }).click();
    const pia = semester.getByRole('listitem').filter({ hasText: testUsers.familyParent.name as string });
    await expect(pia).toContainText(en.courseUnpaid);
    // Paying: the unpaid chosen, the paid ones greyed out.
    await semester.getByRole('button', { name: en.coursePay }).click();
    await expect(page).toHaveURL(/\/store\/kterm\?semester=/);
    await expect(page.getByLabel(testUsers.familyParent.name as string)).toBeChecked();
    await expect(page.getByLabel('Lilla Familj')).toBeDisabled();
    await expect(page.getByText('1 × 300 kr = 300 kr')).toBeVisible();
  });

  test('one not enrolled cannot be paid for, and is told to enrol first', async ({ page }) => {
    await openAs(page, 'base', '/store/kterm');
    const me = page.getByLabel(new RegExp(testUsers.base.name as string));
    await expect(me).toBeDisabled();
    await expect(page.getByText(en.storeNotEnrolled, { exact: true })).toBeVisible();
    await expect(page.getByText(en.storePayForEnrolFirst)).toBeVisible();
  });

  test('a host marks one of the semester\'s participants as come; nobody else is added', async ({ page }) => {
    await openEvent(page, 'familyParent', 'E2E course evening');
    await expect(page.getByRole('heading', { name: en.participantsOfSemester.replace('{{semester}}', 'E2E semester') })).toBeVisible();
    const row = page.getByRole('listitem').filter({ hasText: 'Stora Barnet' });
    await expect(row).toContainText(en.registrationState_enrolled);
    await row.getByRole('button', { name: en.participantsCame }).click();
    await expect(row).toContainText(en.registrationState_attended);
    await expect(page.getByLabel(en.participantsAddSearch)).toHaveCount(0);
  });

  test('only the semester\'s participants sign up for a course with seats; a payer signs up the family', async ({ page }) => {
    await openEvent(page, 'familyParent', 'E2E cooking');
    // In the box for signing up (Pia also hosts, and sees the participants).
    const box = page.locator('section', { has: page.getByRole('heading', { name: en.registrationRequired }) });
    const lilla = box.getByRole('listitem').filter({ hasText: 'Lilla Familj' });
    await lilla.getByRole('button', { name: en.registrationSignUp }).click();
    await expect(lilla).toContainText(en.registrationState_approved);

    await openEvent(page, 'member', 'E2E cooking');
    await expect(page.getByText(en.registrationCourseOnly)).toBeVisible();
    await expect(page.getByRole('button', { name: en.registrationSignUp })).toBeDisabled();
  });

  test('an event and its activity lead back to their course', async ({ page }) => {
    await openEvent(page, 'member', 'E2E course evening');
    // The event's card names both its activity and, through its group, its course.
    await expect(page.getByRole('link', { name: `${en.course} E2E courses` })).toBeVisible();
    await page.getByRole('link', { name: `${en.eventFieldActivity} E2E course evening` }).click();
    await expect(page.getByRole('heading', { name: 'E2E course evening', level: 2 })).toBeVisible();
    await page.getByRole('link', { name: `${en.course} E2E courses` }).click();
    await expect(page.getByRole('heading', { name: 'E2E courses' }).first()).toBeVisible();
  });

  test('the steering group adds a semester', async ({ page }) => {
    await openCourse(page, 'familyParent');
    await page.getByRole('button', { name: `+ ${en.courseSemesterNew}` }).click();
    await page.getByLabel(en.courseSemesterNameSv).fill('E2E ny termin');
    await page.getByLabel(en.courseSemesterStart).fill('2099-01-10');
    await page.getByLabel(en.courseSemesterEnd).fill('2099-05-31');
    await page.getByRole('button', { name: en.save }).click();
    await expect(page.getByText('E2E ny termin')).toBeVisible();
  });
});

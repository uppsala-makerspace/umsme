import { test, expect } from '@playwright/test';
import { openAs } from './helpers';
import en from '../imports/i18n/en.json';

// Activities and events in the app: every member sees them; the ceramics
// steering group's members (steering, groupLeader) add and change its
// activities and events, with hosts among the group's members.

// The app runs in English in the tests, so names are the English ones.
const WHEEL = 'Wheel introduction';
const CERAMICS = 'Ceramics steering group';
const inDays = (n: number) => {
  const d = new Date(Date.now() + n * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

test.describe('Activities', () => {
  test('a member sees the events to come and the activities, and may change none', async ({ page }) => {
    await openAs(page, 'member', '/calendar');
    await expect(page.getByRole('link', { name: new RegExp(WHEEL) }).first()).toBeVisible();
    // After the times, the workshop.
    await expect(page.getByRole('link', { name: new RegExp(WHEEL) }).first()).toContainText(/\d{2}:\d{2} · Ceramics workshop/);
    // Below the name the start of the description, not the place and the group.
    await expect(page.getByRole('link', { name: new RegExp(WHEEL) }).first()).not.toContainText(CERAMICS);
    await expect(page.getByRole('link', { name: `+ ${en.eventNew}` })).toHaveCount(0);

    await page.goto('/activities');
    await page.getByRole('link', { name: new RegExp(WHEEL) }).click();
    await expect(page.getByRole('heading', { name: WHEEL })).toBeVisible();
    await expect(page.getByRole('link', { name: CERAMICS, exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: en.edit })).toHaveCount(0);
    await expect(page.getByRole('link', { name: `+ ${en.eventAdd}` })).toHaveCount(0);
  });

  test('tells the language, the activity\'s unless an event says otherwise', async ({ page }) => {
    await openAs(page, 'member', '/activities');
    await page.getByRole('link', { name: new RegExp(WHEEL) }).click();
    const facts = page.getByRole('definition');
    await expect(page.getByRole('term').filter({ hasText: en.activityFieldLanguage })).toBeVisible();
    await expect(facts.filter({ hasText: en.languageSwedishOrEnglish })).toBeVisible();

    // The next event is decided for English.
    await page.goto('/calendar');
    await page.getByRole('link', { name: new RegExp(WHEEL) }).first().click();
    await expect(page.getByRole('heading', { name: WHEEL, level: 2 })).toBeVisible();
    await expect(page.getByRole('definition').filter({ hasText: en.languageEnglish })).toBeVisible();
  });

  test('an event to come may be added to one\'s own calendar', async ({ page }) => {
    await openAs(page, 'member', '/calendar');
    await page.getByRole('link', { name: new RegExp(WHEEL) }).first().click();
    await expect(page.getByRole('heading', { name: WHEEL, level: 2 })).toBeVisible();
    const add = page.getByRole('link', { name: en.addToCalendar });
    await expect(add).toHaveAttribute('download', `${WHEEL}.ics`);
    const href = decodeURIComponent((await add.getAttribute('href')) || '');
    expect(href).toContain('BEGIN:VEVENT');
    expect(href).toContain(`SUMMARY:${WHEEL}`);
  });

  test('the calendar is in the bottom navigation, the activities a card on the home page', async ({ page }) => {
    await openAs(page, 'member', '/');
    // The card says how many activities there are, as the groups' says how many groups.
    const card = page.getByRole('link', { name: new RegExp(`^${en.activities}.*\\d+ activit`) });
    await card.click();
    await expect(page).toHaveURL(/\/activities$/);
    // Each with the number of its planned events, as on a workshop's page.
    const wheel = page.getByRole('link', { name: new RegExp(WHEEL) });
    await expect(wheel).toBeVisible();
    await expect(wheel.getByLabel(/planned event/)).toBeVisible();
    await page.getByRole('navigation').getByRole('link', { name: en.navCalendar }).click();
    await expect(page).toHaveURL(/\/calendar$/);
    await expect(page.getByRole('searchbox', { name: en.searchEvents })).toBeVisible();
  });

  test('a cancelled event is marked', async ({ page }) => {
    await openAs(page, 'member', '/calendar');
    const cancelled = page.getByRole('link', { name: new RegExp(`${WHEEL}.*${en.eventCancelled}`) });
    const more = page.getByRole('button', { name: en.eventsLoadMore });
    await expect(cancelled.or(more).first()).toBeVisible();
    while (!(await cancelled.isVisible()) && (await more.isVisible())) await more.click();
    await expect(cancelled).toBeVisible();
  });

  test('a member of the steering group adds an event, its hosts among the group', async ({ page }) => {
    await openAs(page, 'steering', '/activities');
    await page.getByRole('link', { name: new RegExp(WHEEL) }).click();
    await page.getByRole('link', { name: `+ ${en.eventAdd}` }).click();
    await expect(page.getByRole('heading', { name: en.eventNew })).toBeVisible();
    await expect(page.getByLabel(en.activityFieldNameSv)).toHaveAttribute('placeholder', 'Drejintroduktion');
    await page.getByLabel(en.eventFieldDay).fill(inDays(6));
    await page.getByLabel(en.eventFieldStarts).fill('17:00');
    // Only the group's active members are offered as hosts.
    const hosts = page.locator('#event-hosts').getByRole('button');
    await expect(hosts).toHaveCount(2);
    await hosts.first().click();
    await page.getByRole('button', { name: en.save }).click();

    await expect(page.getByRole('heading', { name: WHEEL })).toBeVisible();
    await expect(page.getByText(/17:00–19:00/)).toBeVisible();
    await expect(page.getByRole('heading', { name: en.activityBelongsTo })).toBeVisible();
    await expect(page.getByRole('link', { name: `${en.eventFieldActivity} ${WHEEL}` })).toBeVisible();
  });

  test('a member of the steering group adds a free-standing event of the group', async ({ page }) => {
    await openAs(page, 'groupLeader', '/events/new');
    await page.getByLabel(en.activityFieldGroup).selectOption({ label: CERAMICS });
    await page.getByLabel(en.activityFieldNameSv).fill('E2E drejkväll');
    await page.getByLabel(en.eventFieldDay).fill(inDays(8));
    await page.getByLabel(en.eventFieldStarts).fill('18:00');
    await page.getByLabel(en.eventFieldEnds).fill('21:00');
    await page.getByRole('button', { name: en.save }).click();
    await expect(page.getByRole('heading', { name: 'E2E drejkväll' })).toBeVisible();
    await expect(page.getByRole('link', { name: CERAMICS, exact: true })).toBeVisible();
  });

  test('a free-standing event of another group warns, and saves only for one of one\'s own', async ({ page }) => {
    await openAs(page, 'steering', '/events/new');
    await expect(page.getByRole('radio', { name: en.todoGroupKind_mine })).toBeChecked();
    await page.getByRole('radio', { name: en.todoGroupKind_other }).check();
    await page.getByLabel(en.activityFieldGroup).selectOption({ label: 'Premises group' });
    await expect(page.getByRole('alert')).toHaveText(en.eventGroupOtherNew);
    await expect(page.getByRole('button', { name: en.save })).toBeDisabled();
    await page.getByRole('radio', { name: en.activityAssociation }).check();
    await expect(page.getByRole('alert')).toHaveText(en.eventGroupAssociation);
    await page.getByRole('radio', { name: en.todoGroupKind_mine }).check();
    await page.getByLabel(en.activityFieldGroup).selectOption({ label: CERAMICS });
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('button', { name: en.save })).toBeEnabled();
  });

  test('a member of the steering group changes the activity', async ({ page }) => {
    await openAs(page, 'steering', '/activities');
    await page.getByRole('link', { name: /E2E edit aktivitet/ }).click();
    await page.getByRole('link', { name: en.edit }).click();
    await page.getByLabel(en.activityFieldDescriptionSv).fill('Ändrad i appen.');
    await page.getByRole('button', { name: en.save }).click();
    await expect(page.getByText('Ändrad i appen.')).toBeVisible();
  });

  test('a member outside the group is sent back from the edit page', async ({ page }) => {
    await openAs(page, 'member', '/activities');
    await page.getByRole('link', { name: new RegExp(WHEEL) }).click();
    const url = page.url();
    await page.goto(`${url}/edit`);
    await expect(page).toHaveURL(url);
    await expect(page.getByRole('heading', { name: WHEEL })).toBeVisible();
  });

  test('the workshop shows its calendar and its activities as tabs; the group links to them', async ({ page }) => {
    await openAs(page, 'member', '/workshops');
    await page.getByRole('link', { name: /Ceramics workshop/ }).first().click();
    // The calendar's tab first: the events to come (other tests add some, so
    // which five come first varies), not the activities.
    const calendar = page.locator('section', { has: page.getByRole('button', { name: en.navCalendar, exact: true }) });
    await expect(calendar.getByRole('list').first().getByRole('listitem').first()).toBeVisible();
    // With the number of its planned events: other tests may add some.
    const activity = page.getByRole('link', { name: new RegExp(`${WHEEL} \\d+ planned events?`) });
    await expect(activity).toHaveCount(0);
    await calendar.getByRole('button', { name: /^Activities \(\d+\)$/ }).click();
    await expect(page).toHaveURL(/\?tab=activities$/);
    await expect(activity).toBeVisible();
    await calendar.getByRole('button', { name: en.navCalendar, exact: true }).click();
    await expect(activity).toHaveCount(0);
    await calendar.getByRole('button', { name: /^Activities/ }).click();
    await activity.click();
    await expect(page.getByRole('heading', { name: WHEEL })).toBeVisible();
    // Back from the activity, on the activities' tab.
    await page.goBack();
    await expect(page).toHaveURL(/\?tab=activities$/);
    await expect(activity).toBeVisible();
    await activity.click();
    await page.getByRole('link', { name: CERAMICS, exact: true }).click();
    await expect(page.getByRole('link', { name: new RegExp(WHEEL) })).toBeVisible();
  });

  test('the workshop shows five events to come, and loads more', async ({ page }) => {
    await openAs(page, 'member', '/workshops');
    await page.getByRole('link', { name: /Ceramics workshop/ }).first().click();
    const calendar = page.locator('section', { has: page.getByRole('button', { name: en.navCalendar, exact: true }) });
    const events = calendar.getByRole('list').first().getByRole('listitem');
    await expect(events).toHaveCount(5);
    await calendar.getByRole('button', { name: en.eventsLoadMore }).click();
    await expect.poll(() => events.count()).toBeGreaterThan(5);
  });

  test("an activity group's activity that names no workshop is at its steering group's", async ({ page }) => {
    const GLAZING = 'E2E glazing evening';
    await openAs(page, 'steering', '/workshops');
    await page.getByRole('link', { name: /Ceramics workshop/ }).first().click();
    // Among its activities (its event is too far ahead for the workshop's calendar).
    await page.getByRole('button', { name: /^Activities \(\d+\)$/ }).click();
    await page.getByRole('link', { name: new RegExp(`${GLAZING} \\d+ planned events?`) }).click();
    await expect(page.getByRole('heading', { name: GLAZING })).toBeVisible();
    // What it belongs to, in a card of its own.
    await expect(page.getByRole('heading', { name: en.activityBelongsTo })).toBeVisible();
    await expect(page.getByRole('link', { name: `${en.activityFactWorkshop} Ceramics workshop` })).toBeVisible();
    // Its form says where an empty workshop field puts it.
    await page.getByRole('link', { name: en.edit }).click();
    const workshop = page.getByLabel(en.activityFieldWorkshop);
    await expect(workshop).toHaveValue('');
    await expect(workshop.locator('option').first()).toHaveText(en.activityFieldFromGroup.replace('{{value}}', 'Ceramics workshop'));
  });

  test('the activities say their workshop, and are filtered by area or group', async ({ page }) => {
    await openAs(page, 'member', '/activities');
    const wheel = page.getByRole('link', { name: new RegExp(WHEEL) });
    const glazing = page.getByRole('link', { name: /E2E glazing evening/ });
    await expect(wheel).toContainText('Ceramics workshop');
    // One at no workshop is the makerspace's.
    const makerspace = page.getByRole('main').getByText(new RegExp(`^${en.activityNoWorkshop} ·`));
    await expect(makerspace.first()).toBeVisible();
    const filterButton = page.getByRole('button', { name: /^Filter activities/ });
    await expect(filterButton).toHaveAttribute('aria-label', en.activitiesFilter);
    await filterButton.click();
    const place = page.getByLabel(en.filterPlace);
    // The area holds its steering group's and its activity groups' activities.
    await place.selectOption({ label: 'Ceramics workshop' });
    await expect(page).toHaveURL(/\?place=area/);
    await expect(wheel).toBeVisible();
    await expect(glazing).toBeVisible();
    await expect(makerspace).toHaveCount(0);
    await expect(filterButton).toHaveAttribute('aria-label', en.activitiesFilterActive);
    // A group only its own; the steering group is offered as its area.
    await expect(place.locator('option', { hasText: 'Ceramics steering group' })).toHaveCount(0);
    await place.selectOption({ label: 'Glazing group' });
    await expect(glazing).toBeVisible();
    await expect(wheel).toHaveCount(0);
    await place.selectOption({ label: en.activityAssociation });
    await expect(glazing).toHaveCount(0);
    // Back from an activity, the choice is still there.
    await page.getByRole('main').getByRole('listitem').first().getByRole('link').click();
    await page.goBack();
    await expect(page).toHaveURL(/\?place=none$/);
    // The section may still be open from before.
    const section = page.getByRole('button', { name: /^Filter activities/ });
    if ((await section.getAttribute('aria-expanded')) !== 'true') await section.click();
    await page.getByRole('button', { name: en.filterClear }).click();
    await expect(page).toHaveURL(/\/activities$/);
    await expect(wheel).toBeVisible();
  });

  test('the activities are searched and filtered by category', async ({ page }) => {
    await openAs(page, 'member', '/activities');
    const wheel = page.getByRole('link', { name: new RegExp(WHEEL) });
    const other = page.getByRole('link', { name: /E2E historik/ });
    await page.getByRole('searchbox', { name: en.searchActivities }).fill('wheel');
    await expect(wheel).toBeVisible();
    await expect(other).toHaveCount(0);
    await page.getByRole('searchbox', { name: en.searchActivities }).fill('');
    await page.getByRole('button', { name: /^Filter activities/ }).click();
    await page.getByRole('button', { name: en.filterCategories, exact: true }).click();
    await page.getByRole('checkbox', { name: 'Course' }).check();
    await expect(page).toHaveURL(/category=/);
    await expect(wheel).toBeVisible();
    await expect(other).toHaveCount(0);
  });

  test('the list is detailed or compact, and adding an activity is a +', async ({ page }) => {
    await openAs(page, 'steering', '/activities');
    await expect(page.getByRole('link', { name: en.activityNew, exact: true })).toBeVisible();
    await page.getByRole('button', { name: en.lessInfo }).click();
    await expect(page.getByRole('button', { name: en.moreInfo })).toBeVisible();
    await page.getByRole('button', { name: en.moreInfo }).click();
    await page.getByRole('link', { name: en.activityNew, exact: true }).click();
    await expect(page.getByRole('heading', { name: en.activityNew })).toBeVisible();
  });

  test('a member may not add an activity', async ({ page }) => {
    await openAs(page, 'member', '/activities');
    await expect(page.getByRole('link', { name: new RegExp(WHEEL) })).toBeVisible();
    await expect(page.getByRole('link', { name: en.activityNew, exact: true })).toHaveCount(0);
  });

  test('going back from an activity lands on the activities', async ({ page }) => {
    await openAs(page, 'member', '/activities');
    await page.getByRole('link', { name: new RegExp(WHEEL) }).click();
    await expect(page.getByRole('heading', { name: WHEEL })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/activities$/);
    await expect(page.getByRole('link', { name: /E2E historik/ })).toBeVisible();
  });

  test('the calendar is searched, and filtered by area or group', async ({ page }) => {
    await openAs(page, 'member', '/calendar');
    const wheel = page.getByRole('link', { name: new RegExp(WHEEL) }).first();
    const glazing = page.getByRole('link', { name: /E2E glazing evening/ });
    // A search on the name, the activity's where the event has none.
    await page.getByRole('searchbox', { name: en.searchEvents }).fill('wheel intro');
    await expect(wheel).toBeVisible();
    await expect(glazing).toHaveCount(0);
    await page.getByRole('searchbox', { name: en.searchEvents }).fill('');
    await page.getByRole('button', { name: /^Filter events/ }).click();
    const place = page.getByLabel(en.filterPlace);
    // The area: the ceramics introduction, not the lab evening of no group.
    await place.selectOption({ label: 'Ceramics workshop' });
    await expect(page).toHaveURL(/\?place=area/);
    await expect(wheel).toBeVisible();
    await expect(page.getByRole('link', { name: /E2E lab evening/ })).toHaveCount(0);
    await place.selectOption({ label: 'Glazing group' });
    await expect(glazing).toBeVisible();
    await expect(page.getByRole('link', { name: new RegExp(WHEEL) })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /^Filter events/ })).toHaveAttribute('aria-label', en.eventsFilterActive);
    await page.getByRole('button', { name: en.filterClear }).click();
    await expect(page).toHaveURL(/\/calendar$/);
  });

  test('lists past events, latest first, ten at a time', async ({ page }) => {
    // Someone who may add events: a + beside the filter.
    await openAs(page, 'steering', '/calendar');
    await expect(page.getByRole('link', { name: en.eventNew })).toBeVisible();
    await page.getByRole('button', { name: /^Filter events/ }).click();
    await page.getByLabel(en.eventsWhen).selectOption('past');
    await expect(page).toHaveURL(/\?when=past$/);
    const rows = page.getByRole('main').getByRole('listitem');
    await expect(rows).toHaveCount(10);
    // Yesterday's closed attendance and paid course, then the weekly one a week
    // back; the wheel introduction ten days ago before the weekly ones from two weeks back.
    await expect(rows.nth(0)).toContainText('E2E closed attendance');
    await expect(rows.nth(3)).toContainText(WHEEL);
    await page.getByRole('button', { name: en.eventsLoadMore }).click();
    // Twelve weekly ones, the wheel introduction, the closed attendance, the
    // paid course and a free-standing one to take in (admin's test).
    await expect(rows).toHaveCount(16);
    await expect(page.getByRole('button', { name: en.eventsLoadMore })).toHaveCount(0);
  });

  test("an activity's past events are folded in, and fetched ten at a time when folded out", async ({ page }) => {
    await openAs(page, 'member', '/activities');
    await page.getByRole('link', { name: /E2E historik/ }).click();
    await expect(page.getByRole('heading', { name: 'E2E historik', level: 2 })).toBeVisible();
    const toggle = page.getByRole('button', { name: en.activityPastEvents });
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    const past = page.locator('section').filter({ has: page.getByRole('heading', { name: en.activityPastEvents }) });
    await expect(past.getByRole('listitem')).toHaveCount(0);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await expect(past.getByRole('listitem')).toHaveCount(10);
    await past.getByRole('button', { name: en.eventsLoadMore }).click();
    await expect(past.getByRole('listitem')).toHaveCount(12);
    await expect(past.getByRole('button', { name: en.eventsLoadMore })).toHaveCount(0);
    // Folded in and out again, what was fetched stays.
    await toggle.click();
    await expect(past.getByRole('listitem')).toHaveCount(0);
    await toggle.click();
    await expect(past.getByRole('listitem')).toHaveCount(12);
  });

  test('a member of the steering group creates an activity from an activity group below it', async ({ page }) => {
    await openAs(page, 'steering', '/groups');
    await page.getByRole('link', { name: /Glazing group/ }).first().click();
    await expect(page.getByRole('heading', { name: en.activities })).toBeVisible();
    await page.getByRole('link', { name: `+ ${en.activityNew}` }).click();
    await expect(page.getByLabel(en.activityFieldGroup).locator('option:checked')).toHaveText('Glazing group');
    await page.getByLabel(en.activityFieldNameSv).fill('E2E glasyrkurs');
    await page.getByRole('button', { name: en.save }).click();
    await expect(page.getByRole('heading', { name: 'E2E glasyrkurs' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Glazing group', exact: true })).toBeVisible();
  });

  test('a member of an activity group does not create its activities', async ({ page }) => {
    await openAs(page, 'discounted', '/groups');
    await page.getByRole('link', { name: /Glazing group/ }).first().click();
    await expect(page.getByRole('heading', { name: en.activities })).toBeVisible();
    await expect(page.getByRole('link', { name: `+ ${en.activityNew}` })).toHaveCount(0);
  });

  test('an activity may keep its events to those who may change it', async ({ page }) => {
    await openAs(page, 'discounted', '/activities');
    await page.getByRole('link', { name: /E2E open activity/ }).click();
    await expect(page.getByRole('link', { name: `+ ${en.eventAdd}` })).toBeVisible();
    await page.goBack();
    await page.getByRole('link', { name: /E2E kept activity/ }).click();
    await expect(page.getByRole('heading', { name: 'E2E kept activity' })).toBeVisible();
    await expect(page.getByRole('link', { name: `+ ${en.eventAdd}` })).toHaveCount(0);
  });

  test('the responsible books the events of an activity kept to its editors', async ({ page }) => {
    await openAs(page, 'groupLeader', '/activities');
    await page.getByRole('link', { name: /E2E kept activity/ }).click();
    await expect(page.getByRole('link', { name: `+ ${en.eventAdd}` })).toBeVisible();
    await page.getByRole('link', { name: en.edit }).click();
    await expect(page.getByLabel(en.activityFieldEventBookers).locator('option:checked')).toHaveText(en.activityEventBookersActivityEditors);
  });

  test('only those who may create activities see New event on the calendar', async ({ page }) => {
    // A member of a function group and an activity group, responsible for neither.
    await openAs(page, 'discounted', '/calendar');
    await expect(page.getByRole('link', { name: new RegExp(WHEEL) }).first()).toBeVisible();
    await expect(page.getByRole('link', { name: `+ ${en.eventNew}` })).toHaveCount(0);
  });

  test('a steering group member moves an activity only to their group or an activity group below it', async ({ page }) => {
    await openAs(page, 'steering', '/activities');
    await page.getByRole('link', { name: /E2E edit aktivitet/ }).click();
    await page.getByRole('link', { name: en.edit }).click();
    const owner = page.getByLabel(en.activityFieldGroup);
    await expect(owner.locator('option:not([value=""])')).toHaveCount(2);
    expect((await owner.locator('option:not([value=""])').allTextContents()).sort()).toEqual([CERAMICS, 'Glazing group'].sort());
  });

  test('a new activity from a list filtered on another group warns, and saves only for one of one\'s own', async ({ page }) => {
    await openAs(page, 'steering', '/activities');
    await page.getByRole('button', { name: /^Filter activities/ }).click();
    await page.getByLabel(en.filterPlace).selectOption({ label: 'Premises group' });
    await page.getByRole('link', { name: en.activityNew }).click();
    await expect(page.getByRole('radio', { name: en.todoGroupKind_other })).toBeChecked();
    await expect(page.getByLabel(en.activityFieldGroup).locator('option:checked')).toHaveText('Premises group');
    await expect(page.getByRole('alert')).toHaveText(en.activityGroupOtherNew);
    await expect(page.getByRole('button', { name: en.save })).toBeDisabled();
    await page.getByRole('radio', { name: en.todoGroupKind_mine }).check();
    await expect(page.getByRole('button', { name: en.save })).toBeDisabled();
    await page.getByLabel(en.activityFieldGroup).selectOption({ label: CERAMICS });
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('button', { name: en.save })).toBeEnabled();
  });

  test('a member of the steering group gives an activity an image, and a new event one of its own', async ({ page }) => {
    const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await openAs(page, 'steering', '/activities');
    await page.getByRole('link', { name: /E2E image aktivitet|E2E edit aktivitet/ }).first().click();
    await page.getByRole('link', { name: en.edit }).click();
    await page.locator('input[type="file"]').setInputFiles({ name: 'a.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByRole('button', { name: en.removeImage })).toBeVisible();
    await page.getByRole('button', { name: en.removeImage }).click();
    await expect(page.getByText(en.imageNone)).toBeVisible();

    // A new event: the image waits until the event is created.
    await page.goto('/events/new');
    await page.getByLabel(en.activityFieldGroup).selectOption({ label: CERAMICS });
    await page.getByLabel(en.activityFieldNameSv).fill('E2E bildkväll');
    await page.getByLabel(en.eventFieldDay).fill(inDays(9));
    await page.getByLabel(en.eventFieldStarts).fill('18:00');
    await page.getByLabel(en.eventFieldEnds).fill('20:00');
    await page.locator('input[type="file"]').setInputFiles({ name: 'b.png', mimeType: 'image/png', buffer: png });
    await expect(page.getByRole('button', { name: en.removeImage })).toBeVisible();
    await page.getByRole('button', { name: en.save }).click();
    await expect(page.getByRole('heading', { name: 'E2E bildkväll' })).toBeVisible();
    await expect(page.locator('main img').first()).toHaveAttribute('src', /\/api\/events\/.+\/image\?v=/);
  });

  test('one who may not create activities makes no free-standing event', async ({ page }) => {
    // Books events of the function group's open activity, creates no activities.
    await openAs(page, 'discounted', '/events/new');
    const activity = page.getByLabel(en.eventFieldActivity);
    await expect(activity.locator('option', { hasText: en.eventFieldFree })).toHaveCount(0);
    await expect(activity.locator('option:checked')).not.toHaveText('');
    await expect(page.getByLabel(en.activityFieldGroup)).toHaveCount(0);
  });

  test('one who may create activities may make a free-standing event', async ({ page }) => {
    await openAs(page, 'groupLeader', '/events/new');
    await expect(page.getByLabel(en.eventFieldActivity).locator('option', { hasText: en.eventFieldFree })).toHaveCount(1);
    // Free-standing, nothing is as an activity: a yes/no is just yes or no, no registration just one choice.
    await page.getByLabel(en.eventFieldActivity).selectOption({ label: en.eventFieldFree });
    await expect(page.getByLabel(en.activityFieldParticipants).locator('option'))
      .toHaveText([en.activityParticipants_anyone, en.activityParticipants_members, en.activityParticipants_lab]);
    await expect(page.getByLabel(en.activityFieldParticipants)).toHaveValue('anyone');
    await expect(page.getByLabel(en.activityFieldHostsPublished).locator('option')).toHaveText([en.activityYes, en.activityNo]);
    await expect(page.getByLabel(en.activityFieldPublished, { exact: true })).toHaveValue('no');
    await expect(page.getByLabel(en.registrationFieldKind).locator('option', { hasText: en.registrationKind_none })).toHaveCount(1);
  });

  test('a new event of an activity with usual times needs only its day', async ({ page }) => {
    await openAs(page, 'steering', '/activities');
    await page.getByRole('link', { name: /E2E evening course/ }).click();
    await page.getByRole('link', { name: `+ ${en.eventAdd}` }).click();
    await expect(page.getByLabel(en.eventFieldStarts)).toHaveValue('18:30');
    await expect(page.getByLabel(en.eventFieldEnds)).toHaveValue('21:00');
    await page.getByLabel(en.eventFieldDay).fill(inDays(11));
    await page.getByRole('button', { name: en.save }).click();
    await expect(page.getByRole('heading', { name: 'E2E evening course' })).toBeVisible();
    await expect(page.getByText(/18:30–21:00/)).toBeVisible();
  });
});


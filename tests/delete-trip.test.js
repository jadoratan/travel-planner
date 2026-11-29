import { test, expect } from '@playwright/test';
import { signUpAndLogIn, logIn, logOut } from './helpers/auth';
import { createTrip, tripButton, expectManualEntryDisabled, expectManualEntryEnabled } from './helpers/trips';
import { fillManualEntry, openPopup } from './helpers/manualEntry';

// A trip is deleted with the × button that appears next to it in the sidebar when
// the trip is hovered, which opens a "Delete Trip?" popup that has to be confirmed.

const japan = { name: 'Spring Break Japan Trip', destination: 'Japan', startDate: '2027-04-01', endDate: '2027-04-15' };
const italy = { name: 'Summer Italy Trip', destination: 'Italy', startDate: '2027-07-10', endDate: '2027-07-24' };

const activity = {
  name: 'Fushimi Inari Hike',
  location: 'Kyoto',
  date: '2027-04-05',
  start_time: '08:00',
  end_time: '11:00',
  cost: '0',
};

/** The × button next to a trip in the sidebar. */
const deleteTripButton = (page, name) =>
  page.getByRole('button', { name: `Delete trip ${name}`, exact: true });

/** Hover a trip so its × appears, click it, and wait for the confirmation popup. */
async function openDeletePopup(page, name) {
  await tripButton(page, name).hover();
  await deleteTripButton(page, name).click();
  await expect(openPopup(page).getByRole('heading', { name: 'Delete Trip?' })).toBeVisible();
  await expect(openPopup(page)).toContainText(name);
}

/** Delete a trip through its × button and confirm. */
async function deleteTrip(page, name) {
  await openDeletePopup(page, name);
  await openPopup(page).getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(openPopup(page)).toBeHidden();
}

/** The dashboard heading that names the open trip (or "none selected"). */
async function expectCurrentTrip(page, name) {
  await expect(page.getByRole('heading', { name: new RegExp(`${name}$`) })).toBeVisible();
}

let user;
test.beforeEach(async ({ page }) => {
  user = await signUpAndLogIn(page);
  await createTrip(page, japan);
  await expect(tripButton(page, japan.name)).toBeVisible();
});

// deleting the only trip leaves the dashboard with no trip open
test('deleting the only trip removes it and leaves no trip selected', async ({ page }) => {
  await deleteTrip(page, japan.name);

  await expect(tripButton(page, japan.name)).toHaveCount(0);
  await expectCurrentTrip(page, 'none selected');
  await expectManualEntryDisabled(page);
});

// the open trip is deleted, so the dashboard switches to a trip that still exists
test('deleting the open trip opens the remaining trip', async ({ page }) => {
  await createTrip(page, italy);
  await expectCurrentTrip(page, italy.name);

  await deleteTrip(page, italy.name);

  await expect(tripButton(page, italy.name)).toHaveCount(0);
  await expect(tripButton(page, japan.name)).toBeVisible();
  await expectCurrentTrip(page, japan.name);
  await expectManualEntryEnabled(page);
});

// deleting a trip in the background doesn't change which trip is open
test('deleting another trip keeps the open trip open', async ({ page }) => {
  await createTrip(page, italy);
  await expectCurrentTrip(page, italy.name);

  await deleteTrip(page, japan.name);

  await expect(tripButton(page, japan.name)).toHaveCount(0);
  await expect(tripButton(page, italy.name)).toBeVisible();
  await expectCurrentTrip(page, italy.name);
});

// a trip's entries are deleted with it and don't show up under another trip
test('deleting a trip removes its entries from the dashboard', async ({ page }) => {
  await page.getByRole('button', { name: /activity/i }).click();
  await fillManualEntry(page, activity);
  await expect(page.getByText(activity.name, { exact: true })).toBeVisible();

  await deleteTrip(page, japan.name);

  await expect(page.getByText(activity.name, { exact: true })).toHaveCount(0);
});

// the trip was deleted on the server, not just hidden on the page
test('a deleted trip is still gone after logging out and back in', async ({ page }) => {
  await createTrip(page, italy);
  await deleteTrip(page, japan.name);

  await logOut(page);
  await logIn(page, user);

  await expect(tripButton(page, italy.name)).toBeVisible();
  await expect(tripButton(page, japan.name)).toHaveCount(0);
});

// Cancel closes the popup and nothing is deleted
test('cancelling keeps the trip', async ({ page }) => {
  await openDeletePopup(page, japan.name);
  await openPopup(page).getByRole('button', { name: 'Cancel' }).click();

  await expect(openPopup(page)).toBeHidden();
  await expect(tripButton(page, japan.name)).toBeVisible();
  await expectCurrentTrip(page, japan.name);

  // still there on the server too
  await logOut(page);
  await logIn(page, user);
  await expect(tripButton(page, japan.name)).toBeVisible();
});

// if the server can't delete the trip, the popup stays open with an error and the trip stays
test('shows an error and keeps the trip when the server fails', async ({ page }) => {
  await page.route('**/trips/*', (route) =>
    route.request().method() === 'DELETE'
      ? route.fulfill({ status: 500, json: { error: 'Something went wrong' } })
      : route.fallback());

  await openDeletePopup(page, japan.name);
  await openPopup(page).getByRole('button', { name: 'Delete', exact: true }).click();

  await expect(openPopup(page).getByRole('alert')).toBeVisible();
  await expect(openPopup(page)).toBeVisible();

  await openPopup(page).getByRole('button', { name: 'Cancel' }).click();
  await expect(tripButton(page, japan.name)).toBeVisible();
});

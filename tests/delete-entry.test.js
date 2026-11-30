import { test, expect } from '@playwright/test';
import { signUpAndLogIn, logIn, logOut } from './helpers/auth';
import { createTrip, expectCurrentTrip } from './helpers/trips';
import { fillManualEntry, openPopup, entryCard } from './helpers/manualEntry';

// sign up, make a trip, and add an entry to it
async function setUpTripWithEntry(page, button, values) {
    const user = await signUpAndLogIn(page);
    await createTrip(page, { name: 'Japan Trip', destination: 'Japan', startDate: '2027-04-01', endDate: '2027-04-10' });
    await expectCurrentTrip(page, 'Japan Trip');

    await page.getByRole('button', { name: button }).click();
    await fillManualEntry(page, values);
    await expect(openPopup(page)).toBeHidden();
    return user;
}

// click Delete on an entry's card and wait for the confirm popup
async function openDeletePopup(page, text) {
    await entryCard(page, text).getByRole('button', { name: 'Delete' }).click();
    await expect(openPopup(page).getByRole('heading', { name: 'Delete Entry?' })).toBeVisible();
}


// canceling keeps the entry, deleting removes it, and it's still gone after logging back in
test('delete an activity', async ({ page }) => {
    const user = await setUpTripWithEntry(page, /activity/i, { name: 'Disney Sea', location: 'Tokyo', date: '2027-04-05' });
    await expect(entryCard(page, 'Disney Sea')).toBeVisible();

    // cancel shouldn't delete anything
    await openDeletePopup(page, 'Disney Sea');
    await openPopup(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(entryCard(page, 'Disney Sea')).toBeVisible();

    await openDeletePopup(page, 'Disney Sea');
    await openPopup(page).getByRole('button', { name: 'Delete' }).click();
    await expect(entryCard(page, 'Disney Sea')).toHaveCount(0);

    // log out and back in so the entries load from the database
    await logOut(page);
    await logIn(page, user);
    await expect(entryCard(page, 'Disney Sea')).toHaveCount(0);
});


// a hotel shows up as a check in and a check out card, so deleting it removes both
test('delete an accommodation removes both of its cards', async ({ page }) => {
    await setUpTripWithEntry(page, /accommodations/i, { name: 'Hotel Gracery', city: 'Tokyo', check_in: '2027-04-02', check_out: '2027-04-08' });
    await expect(entryCard(page, 'Check In: Hotel Gracery')).toBeVisible();
    await expect(entryCard(page, 'Check Out: Hotel Gracery')).toBeVisible();

    await openDeletePopup(page, 'Check In: Hotel Gracery');
    await openPopup(page).getByRole('button', { name: 'Delete' }).click();
    await expect(entryCard(page, 'Check In: Hotel Gracery')).toHaveCount(0);
    await expect(entryCard(page, 'Check Out: Hotel Gracery')).toHaveCount(0);
});

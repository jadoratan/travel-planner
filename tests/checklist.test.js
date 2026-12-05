/* [GENAI USE]
[prompt]: I came up with test cases based on what I already tested by hand and asked
Claude to help format them into Playwright tests using our team's helper functions. I also asked it to see if there were any edge cases that I missed and if there were, to fill them in for me. 

[response]: Claude formatted my test cases into Playwright tests using getByRole, fill,
and expect. It also suggested extra edge cases like adding an empty checklist item.

[reflection]: Claude made testing a lot easier by formatting the tests for me. I also thought the edge cases that it made were super helpful because it covered a lot of things that I didn’t think about while I was creating these tests. I felt a lot more confident about my code after it created these edge cases and it even led to some errors that I had to debug, that I probably wouldn’t have noticed with the test cases that I had written myself.
*/

import { test, expect } from '@playwright/test';
import { signUpAndLogIn, logIn, logOut } from './helpers/auth';
import { createTrip, tripButton, expectCurrentTrip } from './helpers/trips';

// every new trip's checklist starts with these (DEFAULT_CHECKLIST_ITEMS in server/index.js)
const DEFAULT_ITEMS = ['Book flight', 'Book hotel'];

// type item into checklist box and click add
async function addChecklistItem(page, text) {
    await page.getByRole('textbox', { name: 'New checklist item' }).fill(text);
    await page.getByRole('button', { name: 'add', exact: true }).click();

    // wait for the item to show up before adding the next one
    if (text.trim() !== '') {
        await expect(page.getByRole('checkbox', { name: text })).toBeVisible();
    }
}

// sign up and make a trip so checklist shows up
async function setUpTrip(page) {
    const user = await signUpAndLogIn(page);
    await createTrip(page, { name: 'Paris Trip', destination: 'France', startDate: '2027-06-01', endDate: '2027-06-08' });
    await expectCurrentTrip(page, 'Paris Trip');
    return user;
}


// a new trip's checklist starts with the default booking items, not checked off
test('a new trip starts with the default checklist items', async ({ page }) => {
    await setUpTrip(page);

    for (const text of DEFAULT_ITEMS) {
        const checkbox = page.getByRole('checkbox', { name: text, exact: true });
        await expect(checkbox).toBeVisible();
        await expect(checkbox).not.toBeChecked();
    }
    await expect(page.getByRole('checkbox')).toHaveCount(DEFAULT_ITEMS.length);
});


// the default items work like any other: they can be checked off and deleted
test('default items can be checked off and deleted', async ({ page }) => {
    const user = await setUpTrip(page);

    await page.getByRole('checkbox', { name: 'Book flight', exact: true }).click();
    await page.getByRole('button', { name: 'Delete Book hotel' }).click();
    await expect(page.getByRole('checkbox', { name: 'Book hotel', exact: true })).toHaveCount(0);

    // log out and back in so checklist loads from the database
    await logOut(page);
    await logIn(page, user);
    await expect(page.getByRole('checkbox', { name: 'Book flight', exact: true })).toBeChecked();
    await expect(page.getByRole('checkbox', { name: 'Book hotel', exact: true })).toHaveCount(0);
});


// deleting every item leaves the empty message
test('an emptied checklist says nothing is on it', async ({ page }) => {
    await setUpTrip(page);

    for (const text of DEFAULT_ITEMS) {
        await page.getByRole('button', { name: `Delete ${text}` }).click();
    }
    await expect(page.getByText('Nothing on the checklist yet')).toBeVisible();
});


// adding items shows them on list & empty items don't get added
test('add checklist items', async ({ page }) => {
    await setUpTrip(page);

    await addChecklistItem(page, 'book tickets');
    await addChecklistItem(page, 'renew passport');
    await expect(page.getByRole('checkbox', { name: 'book tickets' })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'renew passport' })).toBeVisible();

    // empty item shouldn't be added
    await addChecklistItem(page, '   ');
    await expect(page.getByRole('checkbox')).toHaveCount(DEFAULT_ITEMS.length + 2);
});


// checking off an item saves, so it's still checked after logging back in
test('check off an item', async ({ page }) => {
    const user = await setUpTrip(page);
    await addChecklistItem(page, 'book tickets');

    const checkbox = page.getByRole('checkbox', { name: 'book tickets' });
    await checkbox.click();
    await expect(checkbox).toBeChecked();

    // log out and back in so checklist loads from the database
    await logOut(page);
    await logIn(page, user);
    await expect(page.getByRole('checkbox', { name: 'book tickets' })).toBeChecked();
});


// deleting item removes it from list
test('delete an item', async ({ page }) => {
    await setUpTrip(page);
    await addChecklistItem(page, 'book tickets');
    await addChecklistItem(page, 'renew passport');

    await page.getByRole('button', { name: 'Delete book tickets' }).click();
    await expect(page.getByRole('checkbox', { name: 'book tickets' })).toHaveCount(0);
    await expect(page.getByRole('checkbox', { name: 'renew passport' })).toBeVisible();
});


// each trip has its own checklist
test('checklist is separate for each trip', async ({ page }) => {
    await setUpTrip(page);
    await addChecklistItem(page, 'book tickets');

    await createTrip(page, { name: 'Japan Trip', destination: 'Japan', startDate: '2027-04-01', endDate: '2027-04-10' });
    await expectCurrentTrip(page, 'Japan Trip');
    // the new trip has only its own default items, not the Paris item
    await expect(page.getByRole('checkbox')).toHaveCount(DEFAULT_ITEMS.length);
    await expect(page.getByRole('checkbox', { name: 'book tickets' })).toHaveCount(0);

    // going back to paris still shows its item
    await tripButton(page, 'Paris Trip').click();
    await expect(page.getByRole('checkbox', { name: 'book tickets' })).toBeVisible();
});

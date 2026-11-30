import { test, expect } from '@playwright/test';
import { signUpAndLogIn, logIn, logOut } from './helpers/auth';
import { createTrip, tripButton, expectCurrentTrip } from './helpers/trips';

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


// adding items shows them on list & empty items don't get added
test('add checklist items', async ({ page }) => {
    await setUpTrip(page);
    await expect(page.getByText('Nothing on the checklist yet')).toBeVisible();

    await addChecklistItem(page, 'book tickets');
    await addChecklistItem(page, 'renew passport');
    await expect(page.getByRole('checkbox', { name: 'book tickets' })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'renew passport' })).toBeVisible();

    // empty item shouldn't be added
    await addChecklistItem(page, '   ');
    await expect(page.getByRole('checkbox')).toHaveCount(2);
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
    await expect(page.getByText('Nothing on the checklist yet')).toBeVisible();

    // going back to paris still shows its item
    await tripButton(page, 'Paris Trip').click();
    await expect(page.getByRole('checkbox', { name: 'book tickets' })).toBeVisible();
});

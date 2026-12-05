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
import { openPopup } from './helpers/manualEntry';

// open edit trip popup for trip that's selected
async function openEditTrip(page) {
    await page.getByRole('button', { name: /edit trip/i }).click();
    await expect(openPopup(page)).toBeVisible();
}


// edit popup starts with trip's current info filled in
test('edit trip popup is filled in with the trip info', async ({ page }) => {
    await signUpAndLogIn(page);
    await createTrip(page, { name: 'Japan Trip', destination: 'Japan', startDate: '2027-04-01', endDate: '2027-04-10' });
    await expectCurrentTrip(page, 'Japan Trip');

    await openEditTrip(page);
    const popup = openPopup(page);
    await expect(popup.getByRole('textbox', { name: /trip name/i })).toHaveValue('Japan Trip');
    await expect(popup.getByRole('textbox', { name: /destination/i })).toHaveValue('Japan');
    await expect(popup.getByRole('textbox', { name: /start date/i })).toHaveValue('2027-04-01');
    await expect(popup.getByRole('textbox', { name: /end date/i })).toHaveValue('2027-04-10');
});


// changing trip's info updates sidebar and heading (still there after logging back in)
test('editing a trip saves the new info', async ({ page }) => {
    const user = await signUpAndLogIn(page);
    await createTrip(page, { name: 'Japan Trip', destination: 'Japan', startDate: '2027-04-01', endDate: '2027-04-10' });
    await expectCurrentTrip(page, 'Japan Trip');

    await openEditTrip(page);
    const popup = openPopup(page);
    await popup.getByRole('textbox', { name: /trip name/i }).fill('Tokyo Trip');
    await popup.getByRole('textbox', { name: /destination/i }).fill('Tokyo');
    await popup.getByRole('button', { name: /done/i }).click();
    await expect(popup).toBeHidden();

    // new name shows up and old one is gone
    await expectCurrentTrip(page, 'Tokyo Trip');
    await expect(tripButton(page, 'Tokyo Trip')).toBeVisible();
    await expect(tripButton(page, 'Japan Trip')).toHaveCount(0);

    // log out and back in so the trip loads from the database
    await logOut(page);
    await logIn(page, user);
    await expect(tripButton(page, 'Tokyo Trip')).toBeVisible();
    await expectCurrentTrip(page, 'Tokyo Trip');
});

/* [GENAI USE]
[prompt]: I came up with test cases based on what I already tested by hand and asked
Claude to help format them into Playwright tests using our team's helper functions. I also asked it to see if there were any edge cases that I missed and if there were, to fill them in for me. 

[response]: Claude formatted my test cases into Playwright tests using getByRole, fill,
and expect. It also suggested extra edge cases like adding an empty checklist item.

[reflection]: Claude made testing a lot easier by formatting the tests for me. I also thought the edge cases that it made were super helpful because it covered a lot of things that I didn’t think about while I was creating these tests. I felt a lot more confident about my code after it created these edge cases and it even led to some errors that I had to debug, that I probably wouldn’t have noticed with the test cases that I had written myself.
*/

import { test, expect } from '@playwright/test';
import { signUpAndLogIn } from './helpers/auth';
import { createTrip, tripButton, expectCurrentTrip } from './helpers/trips';
import { fillManualEntry, openPopup } from './helpers/manualEntry';

// type into sidebar search bar and press enter
async function searchTrips(page, text) {
    const searchBar = page.getByRole('textbox', { name: 'Search trips' });
    await searchBar.fill(text);
    await searchBar.press('Enter');
}

// sign up, then make two trips so the search has something to filter
async function setUpTwoTrips(page) {
    await signUpAndLogIn(page);
    await createTrip(page, { name: 'Japan Trip', destination: 'Japan', startDate: '2027-04-01', endDate: '2027-04-10' });
    await createTrip(page, { name: 'Paris Trip', destination: 'France', startDate: '2027-06-01', endDate: '2027-06-08' });
    await expect(tripButton(page, 'Japan Trip')).toBeVisible();
    await expect(tripButton(page, 'Paris Trip')).toBeVisible();
}


// searching a trip's name only shows trips that match
test('search by trip name', async ({ page }) => {
    await setUpTwoTrips(page);

    await searchTrips(page, 'paris');
    await expect(tripButton(page, 'Paris Trip')).toBeVisible();
    await expect(tripButton(page, 'Japan Trip')).toHaveCount(0);
});


// search also looks through each trip's activities, not just trip name
test('search finds a trip through one of its activities', async ({ page }) => {
    await setUpTwoTrips(page);

    // add an activity to the japan trip
    await tripButton(page, 'Japan Trip').click();
    await page.getByRole('button', { name: /activity/i }).click();
    await fillManualEntry(page, { name: 'Disney Sea', location: 'Tokyo' });

    // wait for the popup to finish saving and close before using the search bar
    await expect(openPopup(page)).toBeHidden();

    // "disney" isn't in the trip name or destination, only in the activity
    await searchTrips(page, 'disney');
    await expect(tripButton(page, 'Japan Trip')).toBeVisible();
    await expect(tripButton(page, 'Paris Trip')).toHaveCount(0);
});


// no matches shows a message, and clearing the search brings every trip back
test('no results message and clearing the search', async ({ page }) => {
    await setUpTwoTrips(page);

    await searchTrips(page, 'test');
    await expect(page.getByText('No trips match "test"')).toBeVisible();
    await expect(tripButton(page, 'Japan Trip')).toHaveCount(0);
    await expect(tripButton(page, 'Paris Trip')).toHaveCount(0);

    await searchTrips(page, '');
    await expect(tripButton(page, 'Japan Trip')).toBeVisible();
    await expect(tripButton(page, 'Paris Trip')).toBeVisible();
});


// the trip being viewed stays open if it's still in the search results
test('selected trip stays open after searching', async ({ page }) => {
    await setUpTwoTrips(page);

    await tripButton(page, 'Paris Trip').click();
    await expectCurrentTrip(page, 'Paris Trip');

    // both trips match "trip", so paris should stay open instead of jumping to japan
    await searchTrips(page, 'trip');
    await expectCurrentTrip(page, 'Paris Trip');
});

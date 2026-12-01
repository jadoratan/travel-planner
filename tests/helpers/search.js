import { expect } from '@playwright/test';

/** @typedef {import('@playwright/test').Page} Page */

/**
 * Check that each text in texts is not present.
 * @param {Page} page
 * @param {string} text exact title or description of the entered info
 */
export async function searchTrips(page, text) {
    const searchBar = page.getByRole('textbox', { name: 'Search trips' });
    await searchBar.fill(text);
    await searchBar.press('Enter');
}

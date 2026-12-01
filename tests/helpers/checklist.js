import { expect } from '@playwright/test';

/** @typedef {import('@playwright/test').Page} Page */

/**
 * Check that each text in texts is not present.
 * @param {Page} page
 * @param {string} text exact title or description of the entered info
 */
export async function addChecklistItem(page, text) {
      await page.getByRole('textbox', { name: 'New checklist item' }).fill(text);
      await page.getByRole('button', { name: 'add', exact: true }).click();
  
      // wait for the item to show up before adding the next one
      if (text.trim() !== '') {
          await expect(page.getByRole('checkbox', { name: text })).toBeVisible();
      }
  }

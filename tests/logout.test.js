import { test, expect } from '@playwright/test';
import { signUpAndLogIn, logIn, logOut } from './helpers/auth';

// Logging out returns to the login page and confirms it with a message.

const logoutMessage = (page) => page.getByRole('status').filter({ hasText: 'You have been logged out.' });

let user;
test.beforeEach(async ({ page }) => {
  user = await signUpAndLogIn(page);
});

// the confirmation appears on the login page, and the dashboard is gone
test('logging out shows a confirmation on the login page', async ({ page }) => {
  await logOut(page);

  await expect(logoutMessage(page)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dashboard Page' })).toHaveCount(0);
});

// a fresh visit to the login page (not straight after logging out) has no message
test('the confirmation is not shown on a fresh visit', async ({ page }) => {
  await logOut(page);
  await expect(logoutMessage(page)).toBeVisible();

  await page.reload();

  await expect(page.getByRole('heading', { name: 'Welcome!' })).toBeVisible();
  await expect(logoutMessage(page)).toHaveCount(0);
});

// leaving the login page clears the message, so it isn't there when the user comes back
test('the confirmation is cleared after visiting the sign up page', async ({ page }) => {
  await logOut(page);
  await page.getByRole('button', { name: /sign up/i }).click();
  await expect(page.getByRole('heading', { name: 'SIGN UP PAGE' })).toBeVisible();

  await page.getByRole('button', { name: /log in/i }).click();

  await expect(page.getByRole('heading', { name: 'Welcome!' })).toBeVisible();
  await expect(logoutMessage(page)).toHaveCount(0);
});

// logging back in works, and logging out again shows the message again
test('logging in again after logging out works', async ({ page }) => {
  await logOut(page);
  await logIn(page, user);
  await expect(page.getByRole('heading', { name: 'Dashboard Page' })).toBeVisible();

  await logOut(page);
  await expect(logoutMessage(page)).toBeVisible();
});

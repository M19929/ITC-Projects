import { test, expect } from '@playwright/test';
import { COMMERCE, IDENTITY } from '../helpers/env';

test('Identity legacy MVC login page still renders (cookie auth, antiforgery)', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const res = await page.goto(`${IDENTITY}/Account/Login`);
  expect(res?.status()).toBe(200);
  await expect(page.locator('form input[name="Email"]')).toBeVisible();
  await expect(page.locator('form input[name="Password"]')).toBeVisible();
  await expect(page.locator('input[name="__RequestVerificationToken"]')).toHaveCount(1);
  expect(errors).toEqual([]);

  // A wrong password is handled by the page (no 500), and API-style JSON is not used here.
  await page.fill('input[name="Email"]', 'nobody@example.com');
  await page.fill('input[name="Password"]', 'Wrong!Passw0rd');
  await page.locator('form button[type="submit"], form input[type="submit"]').first().click();
  await expect(page).toHaveURL(/\/Account\/Login/);
  await expect(page.locator('body')).toContainText(/invalid|incorrect/i);
});

test('Identity MVC pages redirect to login (not JSON 401); API paths never redirect', async ({ request }) => {
  const mvc = await request.get(`${IDENTITY}/Profile`, { maxRedirects: 0 });
  expect(mvc.status()).toBe(302);
  expect(mvc.headers()['location']).toContain('/Account/Login');

  const api = await request.get(`${IDENTITY}/api/v1/profile`, { maxRedirects: 0 });
  expect(api.status()).toBe(401);
});

test('Commerce legacy MVC (unauthenticated ?userId= screens) is disabled by default', async ({ request }) => {
  const res = await request.get(`${COMMERCE}/Cart?userId=1`, { maxRedirects: 0 });
  expect(res.status()).toBe(404);
});

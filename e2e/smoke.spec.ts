import { expect, test } from '@playwright/test';

test.describe('Zenyme core smoke & security checks', () => {
  test('public storefront renders services and stylists', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Curated Service Menu')).toBeVisible();
    await expect(page.getByText('Meet Your Personal Stylists')).toBeVisible();
  });

  test('unauthenticated access to /dashboard redirects to /login', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login\?next=%2Fdashboard/);
    await expect(page.getByRole('heading', { name: 'Sign in to Zenyme' })).toBeVisible();
  });

  test('/book loads catalog and advances to stylist selection', async ({ page }) => {
    await page.goto('/book');
    await expect(page.getByRole('heading', { name: 'Choose Your Services' })).toBeVisible();
    const firstService = page.locator('button:has-text("mins")').first();
    await firstService.click();
    await page.getByRole('button', { name: /Continue/ }).click();
    await expect(page.getByRole('heading', { name: 'Choose Your Stylist' })).toBeVisible();
  });
});

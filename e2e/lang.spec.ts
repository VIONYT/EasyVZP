import { expect, test } from '@playwright/test';

test.use({ locale: 'en-GB' });

test('Sprache folgt dem Browser und lässt sich im Profil umstellen', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Profile' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');

  await page.getByRole('button', { name: 'Profile' }).click();
  await page.getByText('Deutsch', { exact: true }).click();
  await expect(page.getByRole('button', { name: 'Profil' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');

  // bleibt nach dem Neuladen gespeichert
  await page.reload();
  await expect(page.getByRole('button', { name: 'Plans' })).toHaveCount(0);
  await expect(page.getByRole('navigation').getByRole('button', { name: 'Pläne' })).toBeVisible();
});

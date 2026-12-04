import { expect, test as setup } from '@playwright/test';

export const ADMIN = { email: 'admin@example.org', password: 'e2e-neues-passwort-1' };

setup('Admin meldet sich an und ändert das Startpasswort', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel(/^E-Mail/).fill(ADMIN.email);
  await page.getByLabel(/^Passwort/).fill('e2e-start-passwort');
  await page.getByRole('button', { name: 'Anmelden' }).click();
  await page.getByLabel(/^Aktuelles Passwort/).fill('e2e-start-passwort');
  await page.getByLabel(/^Neues Passwort( \*)?$/).fill(ADMIN.password);
  await page.getByLabel(/^Neues Passwort wiederholen/).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Passwort ändern' }).click();
  await expect(page.getByRole('button', { name: 'Pläne' }).first()).toBeVisible();
  await page.context().storageState({ path: 'e2e/.auth/admin.json' });
});

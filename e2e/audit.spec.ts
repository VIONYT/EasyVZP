import { expect, test } from '@playwright/test';

test('Protokoll: Admin sieht Anmeldungen und filtert nach Aktion', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('button', { name: 'Protokoll' }).click();
  const audit = page.getByTestId('audit');
  await expect(audit.getByRole('cell', { name: 'Anmeldung' }).first()).toBeVisible();
  await audit.getByRole('combobox', { name: 'Aktion' }).click();
  await page.getByRole('option', { name: 'Anmeldung' }).click();
  const actions = audit.locator('tbody tr td:nth-child(3)');
  await expect(actions.first()).toHaveText('Anmeldung');
  expect(new Set(await actions.allTextContents())).toEqual(new Set(['Anmeldung']));
  // Zeitraum in der Zukunft: keine Einträge
  await audit.getByLabel('von').fill('2099-01-01');
  await expect(audit.getByText('Keine Einträge.')).toBeVisible();
});

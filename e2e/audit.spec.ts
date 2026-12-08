import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';

test('Protokoll: Admin sieht Anmeldungen und filtert nach Aktion', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('button', { name: 'Protokoll' }).click();
  const audit = page.getByTestId('audit');
  await expect(audit.getByRole('cell', { name: 'Anmeldung' }).first()).toBeVisible();
  await expect(audit.getByText('Einträge werden nach 365 Tagen gelöscht')).toBeVisible();
  await expect(audit.getByText('IP-Adressen werden nach 30 Tagen entfernt')).toBeVisible();
  await audit.getByRole('combobox', { name: 'Aktion' }).click();
  await page.getByRole('option', { name: 'Anmeldung' }).click();
  const actions = audit.locator('tbody tr td:nth-child(3)');
  await expect(actions.first()).toHaveText('Anmeldung');
  expect(new Set(await actions.allTextContents())).toEqual(new Set(['Anmeldung']));
  // gefiltertes Protokoll als CSV (Excel: Semikolon, BOM)
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    audit.getByRole('button', { name: 'Als CSV herunterladen' }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/^Protokoll-\d{4}-\d{2}-\d{2}\.csv$/);
  const lines = readFileSync((await download.path())!, 'utf8')
    .trimEnd()
    .split('\r\n');
  expect(lines[0]).toBe('\uFEFFZeit;Person;Aktion;Schlüssel;Details');
  expect(lines.length).toBe((await actions.count()) + 1);
  expect(lines.slice(1).every((l) => l.includes(';Anmeldung;login;ip: '))).toBe(true);
  // Zeitraum in der Zukunft: keine Einträge
  await audit.getByLabel('von').fill('2099-01-01');
  await expect(audit.getByText('Keine Einträge.')).toBeVisible();
});

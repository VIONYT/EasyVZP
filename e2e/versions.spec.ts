import { expect, test } from '@playwright/test';
import { blurEscape, boxSelect, newBlankPlan, placeSign, saved, savedFeatures } from './helpers';

// Testserver legt bei jedem Speichern einen Zwischenstand an (PLAN_VERSION_MINUTES=0)
test('Versionsverlauf: versehentlich gelöscht, Stand wiederherstellen und als neuen Plan öffnen', async ({
  page,
  browserName,
}) => {
  const { map, at } = await newBlankPlan(page, `Verlauf ${browserName}`, `Plan ${browserName}`);
  await placeSign(page, '250', map, at(-100, 0));
  await blurEscape(page);
  await saved(page);
  await placeSign(page, '123', map, at(60, 0));
  await blurEscape(page);
  await saved(page);

  // alles markieren und löschen
  await boxSelect(page, browserName, [-200, -100], [200, 100]);
  await page.keyboard.press('Delete');
  await saved(page);
  expect(await savedFeatures(page)).toHaveLength(0);

  // Verlauf: Stand mit 2 Elementen wiederherstellen (Seite lädt neu)
  await page.getByRole('button', { name: 'Verlauf' }).click();
  const rows = page.getByTestId('versions').getByRole('row');
  const two = rows.filter({ hasText: '2 Elemente' });
  await expect(two).toHaveCount(1);
  page.once('dialog', (d) => void d.accept());
  await two.getByRole('button', { name: 'Wiederherstellen' }).click();
  await page.waitForLoadState('load');
  await saved(page);
  expect((await savedFeatures(page)).map((f) => f.properties.signId).sort()).toEqual([
    '123',
    '250',
  ]);

  // der gelöschte (leere) Stand wird nicht gespeichert, wohl aber der vorige: als neuen Plan öffnen
  await page.getByRole('button', { name: 'Verlauf' }).click();
  const one = page
    .getByTestId('versions')
    .getByRole('row')
    .filter({ hasText: '1 Element' })
    .first();
  const before = page.url();
  await one.getByRole('button', { name: 'Als neuen Plan öffnen' }).click();
  await expect.poll(() => page.url()).not.toBe(before);
  await saved(page);
  expect((await savedFeatures(page)).map((f) => f.properties.signId)).toEqual(['250']);
  await expect(page.getByText(/Plan .+ \(Stand /)).toBeVisible();
});

test('Speicherplatz: Übersicht für Admins, Versionsverlauf ausdünnen', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('button', { name: 'Bereinigung' }).click();
  const storage = page.getByTestId('storage');
  await expect(storage.getByRole('row', { name: /Datenbank gesamt/ })).toBeVisible();
  await expect(storage.getByRole('row', { name: /Versionsverlauf/ })).toContainText(/Einträge?/);
  await expect(storage.getByRole('row', { name: /Kachel-Cache/ })).toBeVisible();
  page.once('dialog', (d) => void d.accept());
  await storage.getByRole('button', { name: 'Ältere Zwischenstände löschen' }).click();
  await expect(storage.getByRole('status')).toContainText('gelöscht');
});

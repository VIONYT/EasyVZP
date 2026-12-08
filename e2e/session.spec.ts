import { expect, test } from '@playwright/test';
import { blurEscape, newBlankPlan, placeSign, saved, savedFeatures } from './helpers';

test('Sperre kurz verloren: Ungespeichertes wird nachgeholt, nicht verworfen', async ({
  page,
  browserName,
}) => {
  test.setTimeout(150_000); // Heartbeat alle 30 s
  const { map, at } = await newBlankPlan(page, `Sitzung ${browserName}`, `Plan ${browserName}`);
  await placeSign(page, '250', map, at(-100, 0));
  await blurEscape(page);
  await saved(page);

  // Server lehnt das nächste Speichern einmal mit „nicht gesperrt“ ab (z. B. Sperre nach Netzausfall abgelaufen)
  let rejected = false;
  await page.route('**/api/plans/*', async (route) => {
    if (route.request().method() === 'PUT' && !rejected) {
      rejected = true;
      return route.fulfill({
        status: 423,
        contentType: 'application/json',
        body: '{"error":"not_locked"}',
      });
    }
    return route.continue();
  });
  await placeSign(page, '205', map, at(100, 0));
  await blurEscape(page);
  await expect(page.getByRole('status').first()).toHaveText('Nur lesen');
  // nächster Heartbeat holt die Sperre zurück und speichert das Offene
  await expect(page.getByRole('status').first()).toHaveText('Gespeichert', { timeout: 45_000 });
  expect(rejected).toBe(true);
  expect(await savedFeatures(page)).toHaveLength(2);
});

test('Verantwortliche Person: abgelehnte Auswahl wird nicht übernommen', async ({
  page,
  browserName,
}) => {
  await newBlankPlan(page, `Verantwortlich ${browserName}`, `Plan ${browserName}`);
  await page.route('**/api/plans/*', (route) =>
    route.request().method() === 'PATCH'
      ? route.fulfill({
          status: 400,
          contentType: 'application/json',
          body: '{"error":"invalid_user"}',
        })
      : route.continue(),
  );
  await page.getByRole('button', { name: 'Export …' }).click();
  const panel = page.getByTestId('export-panel');
  await panel.getByRole('tab', { name: /Schriftfeld/ }).click();
  const select = panel.getByRole('combobox', { name: 'Verantwortliche Person (unterschreibt)' });
  await select.click();
  await page.getByRole('option').first().click();
  await expect(
    panel.getByText('Diese Person kann nicht gewählt werden (z. B. deaktiviert).'),
  ).toBeVisible();
  await expect(select).toHaveValue('');
});

test('Favoriten: schnell nacheinander gesetzt, beide landen auf dem Server', async ({
  page,
  browserName,
}) => {
  await newBlankPlan(page, `Favoriten ${browserName}`, `Plan ${browserName}`);
  // erste Speicherung künstlich verzögern: ohne Reihenfolge überholt die zweite sie
  let first = true;
  await page.route('**/api/me/favorites', async (route) => {
    if (route.request().method() === 'PUT' && first) {
      first = false;
      await new Promise((r) => setTimeout(r, 1500));
    }
    return route.continue();
  });
  const search = page.getByLabel('Zeichen suchen (Nummer oder Name)');
  await search.fill('250');
  await page.getByRole('button', { name: 'Zeichen 250 zu den Favoriten' }).click();
  await search.fill('205');
  await page.getByRole('button', { name: 'Zeichen 205 zu den Favoriten' }).click();
  await expect(
    page.getByRole('button', { name: 'Zeichen 205 aus den Favoriten entfernen' }),
  ).toBeVisible();
  await page.waitForTimeout(2500); // beide Anfragen abgeschlossen
  const saved = await page.evaluate(
    async () => (await (await fetch('/api/me/favorites')).json()).favorites,
  );
  expect(saved).toEqual(expect.arrayContaining(['250', '205']));
  // aufräumen (Favoriten gehören zum gemeinsamen Admin-Konto der Tests)
  await page.unroute('**/api/me/favorites');
  await page.getByRole('button', { name: 'Zeichen 205 aus den Favoriten entfernen' }).click();
  await search.fill('250');
  await page.getByRole('button', { name: 'Zeichen 250 aus den Favoriten entfernen' }).click();
});

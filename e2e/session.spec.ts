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

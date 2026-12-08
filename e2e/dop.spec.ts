import { expect, test } from '@playwright/test';

// Landesdienste werden nicht wirklich abgefragt: Playwright fängt die Anfragen ab.
test('Luftbild-Ausfall: Prüfung in den Firmendaten, Hinweis im Editor', async ({
  page,
  browserName,
}) => {
  await page.route('**/api/admin/dop-status', (r) =>
    r.fulfill({
      json: {
        services: [
          { code: '03', name: 'Niedersachsen', ok: true, ms: 800 },
          {
            code: '08',
            name: 'Baden-Württemberg',
            ok: false,
            ms: 900,
            error: 'Dataset IMAGES_DOP_20_RGB not found',
          },
        ],
      },
    }),
  );
  await page.route('**/tiles/dop/**', (r) => r.fulfill({ status: 502, body: '' }));
  await page.route('**/tiles/basemap/**', (r) => r.abort());

  await page.goto('/');
  await page.getByRole('navigation').getByRole('button', { name: 'Firmendaten' }).click();
  const check = page.getByTestId('dop-check');
  await check.getByRole('button', { name: 'Jetzt prüfen' }).click();
  await expect(
    check.getByRole('row', { name: /Baden-Württemberg ✗ gestört 0\.9 s Dataset/ }),
  ).toBeVisible();
  await expect(check.getByRole('row', { name: /Niedersachsen ✓ erreichbar/ })).toBeVisible();

  // Kartenplan am Startort (Zoom 18): Luftbildkacheln schlagen fehl → Hinweis
  await page.getByRole('button', { name: 'Pläne' }).first().click();
  await page.getByRole('button', { name: 'Neues Projekt' }).click();
  const pd = page.getByRole('dialog', { name: 'Neues Projekt' });
  await pd.getByLabel(/^Name/).fill(`Luftbild ${browserName}`);
  await pd.getByRole('button', { name: 'Speichern' }).click();
  await page.getByRole('button', { name: 'Plan erstellen' }).click();
  const dlg = page.getByRole('dialog', { name: 'Plan erstellen' });
  await dlg.getByLabel(/^Name des Plans/).fill(`Plan ${browserName}`);
  const start = dlg.getByRole('textbox', { name: 'Adresse oder Koordinaten suchen …' });
  await start.fill('52.37, 9.73');
  await start.press('Enter');
  await dlg.getByRole('button', { name: 'Plan erstellen' }).click();
  await page.getByText('Luftbild', { exact: true }).click();
  const warn = page.getByTestId('tile-error');
  await expect(warn).toBeVisible();
  await warn.getByRole('button', { name: 'Zur Karte wechseln' }).click();
  await expect(warn).toHaveCount(0);
});

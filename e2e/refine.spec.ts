import { expect, test } from '@playwright/test';
import { blurEscape, boxSelect, newBlankPlan, placeSign, saved, savedFeatures } from './helpers';

test('Gruppe drehen, Seitenleiste einklappen, Vorlage mit Vorschau, Ebenen rückgängig, Enter direkt nach Klick', async ({
  page,
  browserName,
}) => {
  const { map, at } = await newBlankPlan(page, `Feinschliff ${browserName}`, `Plan ${browserName}`);
  const props = page.getByTestId('properties');

  await placeSign(page, '250', map, at(-150, -50));
  await blurEscape(page);
  await placeSign(page, '123', map, at(-50, -50));
  await blurEscape(page);
  await expect(props).toHaveCount(0);

  // Gruppe 90° im Uhrzeigersinn drehen: West-Ost-Reihe wird Nord-Süd-Reihe
  await boxSelect(page, browserName, [-200, -100], [0, 0]);
  await expect(props.getByText('2 Elemente ausgewählt')).toBeVisible();
  for (let i = 0; i < 6; i++)
    await props.getByRole('button', { name: 'Auswahl 15° nach rechts drehen' }).click();
  await saved(page);
  const f = await savedFeatures(page);
  expect(f.map((x) => x.properties.rotation)).toEqual([90, 90]);
  const [a, b] = f.map(
    (x) => (x as unknown as { geometry: { coordinates: number[] } }).geometry.coordinates,
  );
  expect(Math.abs(a![0]! - b![0]!)).toBeLessThan(1e-6); // gleiche Länge
  expect(a![1]!).toBeGreaterThan(b![1]!); // 250 (vorher West) liegt jetzt im Norden

  // Seitenleiste einklappen und wieder aufklappen
  await page.getByRole('button', { name: 'Seitenleiste einklappen' }).click();
  await expect(props).toBeHidden();
  await page.getByRole('button', { name: 'Seitenleiste ausklappen' }).click();
  await expect(props).toBeVisible();

  // Vorlage mit Vorschaubild
  await props.getByRole('button', { name: 'Als Vorlage' }).click();
  const dlg = page.getByRole('dialog', { name: 'Als Vorlage' });
  await expect(dlg.getByRole('img', { name: 'Vorschau der Vorlage' })).toBeVisible();
  await dlg.getByLabel(/^Name der Vorlage/).fill(`Gedreht ${browserName}`);
  await dlg.getByRole('button', { name: 'Speichern' }).click();
  await expect(dlg).toHaveCount(0);
  await blurEscape(page);
  await page.getByLabel('Zeichen suchen (Nummer oder Name)').fill('');
  await page.getByRole('combobox', { name: 'Kategorie' }).click();
  await page.getByRole('option', { name: 'Vorlagen' }).click();
  const tile = page.getByRole('button', { name: `Vorlage Gedreht ${browserName}`, exact: true });
  await expect(tile.locator('img')).toHaveAttribute('src', /^data:image\/png;base64,/);

  // Neue Ebene anlegen und mit Rückgängig wieder entfernen
  await page.getByRole('button', { name: 'Ebene: Standard' }).click();
  page.once('dialog', (d) => void d.accept('Bauphase 2'));
  await page.getByTestId('layers-panel').getByRole('button', { name: '+ Ebene' }).click();
  await expect(page.getByRole('button', { name: 'Ebene: Bauphase 2' })).toBeVisible();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await expect(page.getByRole('button', { name: 'Ebene: Standard' })).toBeVisible();
  await expect(page.getByTestId('layers-panel').getByTestId('layer-Bauphase 2')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ebene: Standard' }).click();

  // Linie: Enter unmittelbar nach dem letzten Klick – Auswahl bleibt bestehen (U50)
  await map.click(at(100, 100));
  await page.keyboard.press('Shift+L');
  await map.click(at(50, 150));
  await map.click(at(200, 150));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(600);
  await expect(props.getByText('Linie', { exact: true })).toBeVisible();
});

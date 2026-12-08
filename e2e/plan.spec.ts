import { readFileSync } from 'node:fs';
import { expect, stubTiles, test } from './fixtures';
import { newBlankPlan, placeSign, saved, savedFeatures } from './helpers';

test('Vollsperrung zeichnen, rückgängig machen, neu laden und als PDF exportieren', async ({
  page,
  browserName,
}) => {
  const { map, at } = await newBlankPlan(page, `E2E ${browserName}`, `Vollsperrung ${browserName}`);
  const props = page.getByTestId('properties');

  // Schild 250 mit Zusatzzeichen
  await placeSign(page, '250', map, at(-200, -120));
  await props.getByLabel('Zusatzzeichen hinzufügen …').click();
  await page.getByRole('option').first().click();
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur()); // Fokus aus dem Auswahlfeld
  await page.keyboard.press('Escape'); // Platzieren beenden
  await page.keyboard.press('Escape'); // Auswahl aufheben
  await expect(props).toHaveCount(0);

  // Absperrung (Shift+B), Enter beendet
  await map.click(at(0, 0)); // Fokus auf die Karte
  await page.keyboard.press('Shift+B');
  await map.click(at(-100, -150));
  await map.click(at(-100, 50));
  await page.waitForTimeout(400); // nachlaufenden Einzelklick abwarten (sonst hebt er die Auswahl auf)
  await page.keyboard.press('Enter');
  await expect(props.getByText('Linie', { exact: true })).toBeVisible();
  await page.keyboard.press('Escape');

  // Leitbaken entlang einer Linie: 30 m nach Osten über Länge/Richtung
  await page.getByRole('toolbar').getByRole('button', { name: 'Schilder entlang Linie' }).click();
  await map.click(at(0, 100));
  const hint = page.getByTestId('draw-hint');
  await hint.getByLabel('Länge').fill('30');
  await hint.getByLabel('Richtung').fill('90');
  await hint.getByRole('button', { name: 'Punkt setzen' }).click();
  await page.keyboard.press('Enter');
  await expect(props.getByText(/^4 Schilder/)).toBeVisible();
  await saved(page);
  expect((await savedFeatures(page)).map((f) => f.properties.kind)).toEqual([
    'sign',
    'line',
    'signLine',
  ]);

  // Rückgängig / Wiederholen
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await saved(page);
  expect(await savedFeatures(page)).toHaveLength(2);
  await page.getByRole('button', { name: 'Wiederholen' }).click();
  await saved(page);

  // Neu laden: alles gespeichert
  await page.reload();
  await saved(page);
  const features = await savedFeatures(page);
  expect(features).toHaveLength(3);
  expect(features[0]!.properties.subSigns).toHaveLength(1);

  // Export: A4, Blatt + Schilderübersicht
  await page.getByRole('button', { name: 'Export …' }).click();
  const panel = page.getByTestId('export-panel');
  await expect(panel.getByTestId('area-1')).toBeVisible();
  await panel.getByRole('combobox', { name: 'Papierformat' }).click();
  await page.getByRole('option', { name: 'A4' }).click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    panel.getByRole('button', { name: /PDF erzeugen/ }).click(),
  ]);
  const pdf = readFileSync((await download.path())!, 'latin1');
  expect(pdf.startsWith('%PDF-')).toBe(true);
  expect(pdf.match(/\/Type \/Page\b/g)).toHaveLength(2); // Kartenblatt + Schilderübersicht
  const [dxfDownload] = await Promise.all([
    page.waitForEvent('download'),
    panel.getByRole('button', { name: 'DXF für CAD (UTM 32)' }).click(),
  ]);
  expect(dxfDownload.suggestedFilename()).toMatch(/\.dxf$/);
  const dxf = readFileSync((await dxfDownload.path())!, 'latin1');
  expect(dxf).toContain('AC1009');
  expect(dxf.match(/\r\nPOLYLINE\r\n/g)?.length).toBeGreaterThan(0);
  // Schildgrafik aus dem SVG: farbige Flächen (SOLID) im Block statt nur Umriss
  const block = dxf.slice(dxf.indexOf('\r\nBLOCK\r\n'), dxf.indexOf('\r\nENDBLK\r\n'));
  expect(block.match(/\r\nSOLID\r\n/g)?.length).toBeGreaterThan(10);
  await panel.getByRole('tab', { name: 'Frühere' }).click();
  await expect(
    panel.getByTestId('export-history').getByRole('link', { name: 'PDF' }),
  ).toBeVisible();
});

test('Lese-Link: Plan ohne Konto ansehen, nach Widerruf gesperrt', async ({
  page,
  browser,
  browserName,
}) => {
  const { map, at } = await newBlankPlan(page, `Teilen ${browserName}`, `Hinweis ${browserName}`);
  await placeSign(page, '123', map, at(0, 0));
  await saved(page);
  await page.getByRole('button', { name: 'Teilen …' }).click();
  const dlg = page.getByRole('dialog', { name: 'Lese-Link' });
  await dlg.getByRole('button', { name: 'Link erzeugen' }).click();
  const link = await dlg.getByLabel('Lese-Link').inputValue();
  expect(link).toMatch(/\/#share=[A-Za-z0-9_-]{43}$/);

  const guest = await browser.newContext(); // ohne Anmeldung
  await stubTiles(guest);
  const view = await guest.newPage();
  await view.goto(link);
  await expect(view.getByText(`Teilen ${browserName} / Hinweis ${browserName}`)).toBeVisible();
  await expect(view.getByText('Nur Ansicht')).toBeVisible();
  await expect(view.getByLabel(/^E-Mail/)).toHaveCount(0);

  await dlg.getByRole('button', { name: 'Widerrufen' }).click();
  await expect(dlg.getByText('0 gültige Links')).toBeVisible();
  await view.reload();
  await expect(view.getByText(/ungültig, abgelaufen oder wurde widerrufen/)).toBeVisible();
  await guest.close();
});

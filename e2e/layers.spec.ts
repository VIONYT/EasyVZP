import { expect, test } from '@playwright/test';
import { newBlankPlan, placeSign, saved, savedFeatures } from './helpers';

test('Ebenen: anlegen, aktive Ebene, ausblenden/sperren, je Exportblatt wählen', async ({
  page,
  browserName,
}) => {
  const { map, at } = await newBlankPlan(page, `Ebenen ${browserName}`, `Bauphasen ${browserName}`);
  const props = page.getByTestId('properties');
  const panel = page.getByTestId('layers-panel');
  const answer = (text: string) => page.once('dialog', (d) => void d.accept(text));
  const blurEsc = async () => {
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
  };

  // Standard → „Bestand“, neue Ebene „Bauphase 1“ (wird aktiv)
  await page.getByRole('button', { name: 'Ebene: Standard' }).click();
  answer('Bestand');
  await panel.getByRole('button', { name: 'Standard umbenennen' }).click();
  answer('Bauphase 1');
  await panel.getByRole('button', { name: '+ Ebene' }).click();
  await expect(page.getByRole('button', { name: 'Ebene: Bauphase 1' })).toBeVisible();
  await page.getByRole('button', { name: 'Ebene: Bauphase 1' }).click(); // Panel schließen

  await placeSign(page, '250', map, at(-150, -50)); // → Bauphase 1
  await blurEsc();
  await page.getByRole('button', { name: 'Ebene: Bauphase 1' }).click();
  await panel.getByRole('radio', { name: 'Bestand als aktive Ebene' }).check();
  await page.getByRole('button', { name: 'Ebene: Bestand' }).click();
  await placeSign(page, '123', map, at(-50, -50)); // → Bestand
  await blurEsc();
  await saved(page);
  const f = await savedFeatures(page);
  expect(f[0]!.properties.layer).toEqual(expect.any(String));
  expect(f[1]!.properties.layer).toBeUndefined(); // Standard-Ebene ohne Eintrag

  // Rahmenauswahl über beide Schilder: ausgeblendete Ebene zählt nicht mit
  const mod = browserName === 'webkit' ? 'Meta' : 'Control';
  const boxSelect = async () => {
    const b = (await map.boundingBox())!;
    await page.keyboard.down(mod);
    await page.mouse.move(b.x + b.width / 2 - 220, b.y + b.height / 2 - 120);
    await page.mouse.down();
    await page.mouse.move(b.x + b.width / 2 + 20, b.y + b.height / 2 + 20, { steps: 8 });
    await page.mouse.up();
    await page.keyboard.up(mod);
  };
  await boxSelect();
  await expect(props.getByText('2 Elemente ausgewählt')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Ebene: Bestand' }).click();
  await panel.getByRole('switch', { name: 'Bauphase 1 anzeigen' }).uncheck({ force: true });
  await panel.getByRole('button', { name: 'Bestand sperren' }).click();
  await page.getByRole('button', { name: 'Ebene: Bestand' }).click();
  await boxSelect();
  await expect(props).toHaveCount(0); // eine Ebene aus-, die andere gesperrt → nichts auswählbar
  await saved(page);

  // Neu laden: Ebenen bleiben
  await page.reload();
  await saved(page);
  await page.getByRole('button', { name: /^Ebene: / }).click();
  await expect(panel.getByTestId('layer-Bestand')).toBeVisible();
  await expect(panel.getByRole('switch', { name: 'Bauphase 1 anzeigen' })).not.toBeChecked();
  await panel.getByRole('switch', { name: 'Bauphase 1 anzeigen' }).check({ force: true });

  // Export: Blatt 1 druckt nur „Bestand“
  await page.getByRole('button', { name: 'Export …' }).click();
  const ep = page.getByTestId('export-panel');
  await ep.getByRole('combobox', { name: 'Ebenen auf diesem Blatt' }).click({ force: true }); // Pillen-Feld liegt darüber
  await page.getByRole('option', { name: 'Bauphase 1' }).click(); // abwählen
  await page.keyboard.press('Escape');
  await Promise.all([
    page.waitForEvent('download'),
    ep.getByRole('button', { name: /PDF erzeugen/ }).click(),
  ]);
  await saved(page);
  const content = await page.evaluate(async () => {
    const r = await fetch(`/api/plans/${location.hash.split('=')[1]}`);
    return (await r.json()).plan.content;
  });
  expect(content.exportAreas[0].layers).toEqual(['default']);
  expect(content.layers.map((l: { name: string }) => l.name)).toEqual(['Bestand', 'Bauphase 1']);
});

import { expect, test } from '@playwright/test';
import { newBlankPlan, placeSign, saved, savedFeatures } from './helpers';

test('Zusatzzeichen mit Text, Rechteckmaß, gemeinsame Größe, Vorlage umbenennen, früheren Stand öffnen', async ({
  page,
  browserName,
}) => {
  const project = `Verbessert ${browserName}`;
  const { map, at } = await newBlankPlan(page, project, `Plan ${browserName}`);
  const props = page.getByTestId('properties');
  const blur = () => page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());

  // Schild 250 mit eigenem Zusatztext
  await placeSign(page, '250', map, at(-200, -100));
  await props.getByLabel('Zusatzzeichen hinzufügen …').click();
  await page.getByRole('option', { name: 'Zusatzzeichen mit eigenem Text' }).click();
  await props.getByLabel('Text des Zusatzzeichens').fill('Bus frei');
  await saved(page);
  await blur();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  expect((await savedFeatures(page))[0]!.properties.subSigns).toEqual(['tafel-weiss|Bus frei']);

  // Zweites Schild, beide per Shift+Klick wählen, gemeinsame Größe 3 m
  await placeSign(page, '123', map, at(-100, -100));
  await blur();
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(props).toHaveCount(0);
  // Rahmenauswahl: Strg bzw. Cmd (WebKit meldet sich als Mac-Safari, OpenLayers erwartet dann Cmd)
  const box = (await map.boundingBox())!;
  const mod = browserName === 'webkit' ? 'Meta' : 'Control';
  await page.keyboard.down(mod);
  await page.mouse.move(box.x + box.width / 2 - 260, box.y + box.height / 2 - 160);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 - 40, box.y + box.height / 2 - 40, { steps: 8 });
  await page.mouse.up();
  await page.keyboard.up(mod);
  await expect(props.getByText('2 Elemente ausgewählt')).toBeVisible();
  await props.getByLabel('Größe (alle 2 Schilder)').fill('3');
  await saved(page);
  expect((await savedFeatures(page)).map((f) => f.properties.sizeM)).toEqual([3, 3]);

  // Als Vorlage speichern und umbenennen
  await props.getByRole('button', { name: 'Als Vorlage' }).click();
  const sd = page.getByRole('dialog', { name: 'Als Vorlage' });
  await sd.getByLabel(/^Name der Vorlage/).fill(`Bus-Sperre ${browserName}`);
  await sd.getByRole('button', { name: 'Speichern' }).click();
  await expect(sd).toHaveCount(0);
  await blur();
  await page.keyboard.press('Escape');
  await page.getByLabel('Zeichen suchen (Nummer oder Name)').fill(''); // Suche sperrt die Kategorien
  await page.getByRole('combobox', { name: 'Kategorie' }).click();
  await page.getByRole('option', { name: 'Vorlagen' }).click();
  page.once('dialog', (d) => void d.accept(`Bus-Sperre ${browserName} (neu)`));
  await page.getByRole('button', { name: `Vorlage Bus-Sperre ${browserName} umbenennen` }).click();
  await expect(
    page.getByRole('button', { name: `Vorlage Bus-Sperre ${browserName} (neu)`, exact: true }),
  ).toBeVisible();

  // Rechteck: Breite über das Panel, Form bleibt rechteckig
  await map.click(at(0, 0));
  await page.keyboard.press('Shift+R');
  await map.click(at(50, 50));
  await page.waitForTimeout(400); // zwei schnelle Klicks wären ein Doppelklick (Zoom)
  await map.click(at(150, 120));
  await page.waitForTimeout(400); // der zweite Klick wird ~250 ms später noch als Einzelklick gemeldet
  const width = props.getByLabel('Breite', { exact: true });
  await expect(width).toBeVisible();
  await width.fill('12');
  await saved(page);
  await expect(width).toHaveValue('12 m');

  // Export, dann den früheren Stand als neuen Plan öffnen
  await blur();
  await page.getByRole('button', { name: 'Export …' }).click();
  const panel = page.getByTestId('export-panel');
  await Promise.all([
    page.waitForEvent('download'),
    panel.getByRole('button', { name: /PDF erzeugen/ }).click(),
  ]);
  await panel.getByRole('tab', { name: 'Frühere' }).click();
  await panel.getByRole('button', { name: 'Als neuen Plan öffnen' }).click();
  await expect(
    page.getByText(new RegExp(`^${project} / Plan ${browserName} \\(Stand `)),
  ).toBeVisible();
  await saved(page);
  expect(await savedFeatures(page)).toHaveLength(3);
});

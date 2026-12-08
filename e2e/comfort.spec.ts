import { expect, test } from '@playwright/test';
import { blurEscape, boxSelect, newBlankPlan, placeSign, saved, savedFeatures } from './helpers';

type Pt = { geometry: { coordinates: number[] } };

test('Kopieren/Einfügen zwischen Plänen, Ausrichten, Suche im Plan, Tastenkürzel', async ({
  page,
  browserName,
}) => {
  const mod = browserName === 'webkit' ? 'Meta' : 'Control';
  const { map, at } = await newBlankPlan(page, `Komfort ${browserName}`, `Plan A ${browserName}`);
  await placeSign(page, '250', map, at(-150, -40));
  await blurEscape(page);
  await placeSign(page, '123', map, at(-40, 30));
  await blurEscape(page);
  await placeSign(page, '205', map, at(80, -10));
  await blurEscape(page);

  // drei Schilder links ausrichten (Karte ungedreht → gleiche x-Koordinate)
  await boxSelect(page, browserName, [-200, -100], [140, 80]);
  const props = page.getByTestId('properties');
  await expect(props.getByText('3 Elemente ausgewählt')).toBeVisible();
  await props.getByRole('button', { name: 'Links ausrichten' }).click();
  await saved(page);
  const xs = (await savedFeatures(page)).map((f) => (f as unknown as Pt).geometry.coordinates[0]!);
  expect(new Set(xs.map((x) => Math.round(x * 1000))).size).toBe(1);

  // kopieren, im selben Plan einfügen
  await page.keyboard.press(`${mod}+c`);
  await page.keyboard.press(`${mod}+v`);
  await saved(page);
  expect(await savedFeatures(page)).toHaveLength(6);

  // Suche im Plan
  await blurEscape(page);
  const find = page.getByRole('textbox', { name: 'Im Plan suchen …' });
  await find.fill('205');
  await page.getByRole('option', { name: /^205 / }).first().click();
  await expect(props.getByText(/^205 – /)).toBeVisible();

  // Tastenkürzel-Übersicht
  await blurEscape(page);
  await page.keyboard.press('?');
  const dlg = page.getByRole('dialog', { name: 'Tastenkürzel' });
  await expect(dlg.getByText('Auswahl kopieren (auch in einen anderen Plan)')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dlg).toHaveCount(0);

  // in einen anderen Plan einfügen (Zwischenablage im Browser)
  await newBlankPlan(page, `Komfort 2 ${browserName}`, `Plan B ${browserName}`);
  await page.keyboard.press(`${mod}+v`);
  await saved(page);
  const pasted = await savedFeatures(page);
  expect(pasted.map((f) => f.properties.signId).sort()).toEqual(['123', '205', '250']);
});

test('Tablet-Bedienung: Kopieren-Knopf, Einfügen per Antippen, Rahmen ohne Taste', async ({
  page,
  browserName,
}) => {
  const { map, at } = await newBlankPlan(page, `Tippen ${browserName}`, `Plan ${browserName}`);
  await placeSign(page, '250', map, at(-120, 0));
  await page.getByTestId('properties').getByRole('button', { name: 'Kopieren' }).click();
  await blurEscape(page);

  // Einfügen: Knopf, dann an zwei Stellen tippen, „Fertig“
  await page.getByRole('button', { name: 'Einfügen', exact: true }).click();
  await expect(page.getByTestId('place-hint')).toContainText('Kopierte Elemente');
  await map.click(at(0, 0));
  await page.waitForTimeout(400); // zwei schnelle Klicks wären ein Doppelklick (Zoom)
  await map.click(at(120, 0));
  await page.waitForTimeout(400);
  await page.getByTestId('place-hint').getByRole('button', { name: 'Fertig' }).click();
  await saved(page);
  const xs = (await savedFeatures(page)).map((f) => (f as unknown as Pt).geometry.coordinates[0]!);
  expect(xs).toHaveLength(3);
  expect(xs[1]! - xs[0]!).toBeCloseTo(xs[2]! - xs[1]!, 0); // eingefügt genau an den getippten Stellen

  // Rahmen: einmal ziehen ohne Strg wählt alles darin, die Karte verschiebt sich nicht
  await blurEscape(page);
  await page.getByRole('button', { name: 'Rahmen' }).click();
  const b = (await map.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2 - 200, b.y + b.height / 2 - 60);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2 + 200, b.y + b.height / 2 + 60, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId('properties').getByText('3 Elemente ausgewählt')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Rahmen' })).toHaveAttribute(
    'aria-pressed',
    'false',
  );
});

import { expect, test } from '@playwright/test';
import { newBlankPlan, saved, savedFeatures } from './helpers';

// Tablet quer (iPad-Größe) mit Touch; bedient wird nur durch Antippen, ohne Tastatur
test.use({ viewport: { width: 1024, height: 768 }, hasTouch: true });

test('Tablet: Schild setzen, Absperrung und Linie mit 15°-Raster, Mehrfachauswahl per Antippen', async ({
  page,
  browserName,
}) => {
  // Namen je Browser: alle Browser laufen gegen dieselbe Testdatenbank
  await newBlankPlan(page, `Tablet ${browserName}`, `Tablet-Plan ${browserName}`);
  const props = page.getByTestId('properties');

  // Schmaler Bildschirm: Katalog startet eingeklappt
  await page.getByRole('button', { name: 'Katalog ausklappen' }).tap();
  await page.getByLabel('Zeichen suchen (Nummer oder Name)').fill('250');
  const map = page.getByTestId('map');
  const box = (await map.boundingBox())!;
  const tap = (dx: number, dy: number) =>
    page.touchscreen.tap(box.x + box.width / 2 + dx, box.y + box.height / 2 + dy);

  // Schild antippen, dann Karte antippen; „Fertig“ beendet das Setzen
  await page.getByRole('button', { name: /^Zeichen 250:/ }).tap();
  await expect(page.getByTestId('place-hint')).toBeVisible();
  await tap(-150, -80);
  await expect(props.getByText(/^250 – /)).toBeVisible();
  await page.getByTestId('place-hint').getByRole('button', { name: 'Fertig' }).tap();
  await expect(page.getByTestId('place-hint')).toHaveCount(0);

  // Katalog einklappen: der Plan bleibt an seiner Bildschirmstelle (das Schild liegt noch unter dem Finger)
  await tap(-250, 200); // freie Stelle: Auswahl aufheben
  await expect(props).toHaveCount(0);
  await page.getByRole('button', { name: 'Katalog einklappen' }).tap();
  await page.waitForTimeout(300);
  await tap(-150, -80);
  await expect(props.getByText(/^250 – /)).toBeVisible();
  await tap(-250, 200);
  await expect(props).toHaveCount(0);

  // Absperrung: Punkte antippen, „Fertig“ statt Enter
  await page.getByRole('toolbar').getByRole('button', { name: 'Absperrung' }).tap();
  const hint = page.getByTestId('draw-hint');
  await tap(-200, 40);
  await page.waitForTimeout(400); // zwei schnelle Taps wären ein Doppeltipp (Zoom)
  await tap(-60, 40);
  await page.waitForTimeout(400);
  await hint.getByRole('button', { name: 'Fertig' }).tap();
  await expect(props.getByText('Linie', { exact: true })).toBeVisible();

  // Linie mit 15°-Raster (Schalter statt Shift)
  await page.getByRole('toolbar').getByRole('button', { name: 'Linie', exact: true }).tap();
  await hint.getByRole('button', { name: '15°-Raster' }).tap();
  await tap(0, 100);
  await page.waitForTimeout(400);
  await tap(150, 45); // ca. 20° über der Waagrechten → rastet auf 15°/30°
  await page.waitForTimeout(400);
  await hint.getByRole('button', { name: 'Fertig' }).tap();
  await saved(page);
  const line = (await savedFeatures(page)).at(-1) as unknown as {
    geometry: { coordinates: number[][] };
  };
  const [[x1, y1], [x2, y2]] = line.geometry.coordinates as [[number, number], [number, number]];
  const deg = (Math.atan2((x2 - x1) * Math.cos((y1 * Math.PI) / 180), y2 - y1) * 180) / Math.PI;
  expect(Math.abs(deg - Math.round(deg / 15) * 15)).toBeLessThan(0.5);

  // Mehrfachauswahl per Antippen, gemeinsam löschen
  await tap(-250, 200); // leere Stelle: Auswahl aufheben (im Antipp-Modus ergänzt Antippen nur)
  await expect(props).toHaveCount(0);
  await page.getByRole('switch', { name: 'Mehrfachauswahl (antippen)' }).tap();
  await tap(-150, -80); // Schild
  await page.waitForTimeout(400);
  await tap(-130, 40); // Absperrung
  await expect(props.getByText('2 Elemente ausgewählt')).toBeVisible();
  await page.waitForTimeout(400);
  await tap(-250, 200); // Tipp ins Leere hebt die Auswahl auch im Antipp-Modus auf
  await expect(props).toHaveCount(0);
  await tap(-150, -80);
  await page.waitForTimeout(400);
  await tap(-130, 40);
  await expect(props.getByText('2 Elemente ausgewählt')).toBeVisible();
  await props.getByRole('button', { name: 'Löschen' }).tap();
  await saved(page);
  expect((await savedFeatures(page)).map((f) => f.properties.kind)).toEqual(['line']);
});

test('Tablet: Rahmen mit dem Finger ziehen, Einfügen per Antippen', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Touch-Ziehen nur über das Chromium-Protokoll auslösbar');
  await newBlankPlan(page, `Finger ${browserName}`, `Finger-Plan ${browserName}`);
  await page.getByRole('button', { name: 'Katalog ausklappen' }).click();
  const map = page.getByTestId('map');
  const b = (await map.boundingBox())!;
  const [cx, cy] = [b.x + b.width / 2, b.y + b.height / 2];
  // zwei Schilder per Antippen setzen
  // beide links der Mitte: rechts liegt nach dem ersten Schild das Eigenschaften-Panel über der Karte
  // Ein Antippen zählt erst nach ~250 ms als Einzelklick (Doppelklick = Zoom): auf das Element warten
  const count = (n: number) => expect.poll(async () => (await savedFeatures(page)).length).toBe(n);
  for (const [i, dx] of [-200, -80].entries()) {
    await page.getByLabel('Zeichen suchen (Nummer oder Name)').fill('250');
    await page.getByRole('button', { name: /^Zeichen 250:/ }).tap();
    await expect(page.getByTestId('place-hint')).toBeVisible();
    await page.touchscreen.tap(cx + dx, cy);
    await count(i + 1);
    await page.getByTestId('place-hint').getByRole('button', { name: 'Fertig' }).tap();
  }
  await saved(page);
  await page.getByRole('button', { name: 'Katalog einklappen' }).tap();
  await page.waitForTimeout(400);
  const b2 = (await map.boundingBox())!;
  const [mx, my] = [b2.x + b2.width / 2, b2.y + b2.height / 2];

  // Rahmen einschalten und mit einem Finger über beide Schilder ziehen
  await page.getByRole('button', { name: 'Rahmen' }).tap();
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, x: number, y: number) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
    });
  await touch('touchStart', mx - 250, my - 80);
  for (let i = 1; i <= 8; i++) await touch('touchMove', mx - 250 + i * 62, my - 80 + i * 20);
  await touch('touchEnd', mx + 250, my + 80);
  await expect(page.getByTestId('properties').getByText('2 Elemente ausgewählt')).toBeVisible();

  // kopieren, einfügen per Antippen
  await page.getByTestId('properties').getByRole('button', { name: 'Kopieren' }).tap();
  await page.getByRole('button', { name: 'Einfügen', exact: true }).tap();
  await expect(page.getByTestId('place-hint')).toBeVisible();
  await page.touchscreen.tap(mx, my + 150);
  await count(4);
  await page.getByTestId('place-hint').getByRole('button', { name: 'Fertig' }).tap();
});

test('Tablet: Schild mit dem Finger aus dem Katalog auf die Karte ziehen', async ({
  page,
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'Touch-Ziehen nur über das Chromium-Protokoll auslösbar');
  await newBlankPlan(page, `Ziehen ${browserName}`, `Ziehen-Plan ${browserName}`);
  await page.getByRole('button', { name: 'Katalog ausklappen' }).tap();
  await page.getByLabel('Zeichen suchen (Nummer oder Name)').fill('123');
  const tile = page.getByRole('button', { name: /^Zeichen 123:/ });
  const t = (await tile.boundingBox())!;
  const m = (await page.getByTestId('map').boundingBox())!;
  const [x0, y0] = [t.x + t.width / 2, t.y + t.height / 2];
  const [x1, y1] = [m.x + m.width / 2 - 100, m.y + m.height / 2];

  const cdp = await page.context().newCDPSession(page);
  const touch = (type: string, x = 0, y = 0) =>
    cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x, y }],
    });
  await touch('touchStart', x0, y0);
  for (let i = 1; i <= 10; i++)
    await touch('touchMove', x0 + ((x1 - x0) * i) / 10, y0 + ((y1 - y0) * i) / 10);
  await expect(page.getByTestId('drag-ghost')).toBeVisible();
  await touch('touchEnd');
  await expect(page.getByTestId('drag-ghost')).toHaveCount(0);

  // abgelegt, ausgewählt und nicht im Setz-Modus
  await expect(page.getByTestId('properties').getByText(/^123 – /)).toBeVisible();
  await expect(page.getByTestId('place-hint')).toHaveCount(0);
  await expect.poll(async () => (await savedFeatures(page)).length).toBe(1);
  // liegt unter dem Finger: Antippen dort wählt es wieder aus
  await page.waitForTimeout(400);
  await page.touchscreen.tap(x1, y1 + 200); // freie Stelle: Auswahl aufheben
  await expect(page.getByTestId('properties')).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.touchscreen.tap(x1, y1);
  await expect(page.getByTestId('properties').getByText(/^123 – /)).toBeVisible();
});

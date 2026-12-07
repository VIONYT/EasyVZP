import { expect, test } from '@playwright/test';
import { newBlankPlan, saved } from './helpers';

test('Lageplan: Bild hochladen und mit zwei Passpunkten einpassen', async ({
  page,
  browserName,
}) => {
  const { map, at } = await newBlankPlan(page, `Lageplan ${browserName}`, `Plan ${browserName}`);
  const content = () =>
    page.evaluate(async () => {
      const r = await fetch(`/api/plans/${location.hash.split('=')[1]}`);
      return (await r.json()).plan.content;
    });

  // Testbild 400 × 300 px im Browser erzeugen (PNG)
  const png = await page.evaluate(async () => {
    const c = document.createElement('canvas');
    c.width = 400;
    c.height = 300;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#eef';
    ctx.fillRect(0, 0, 400, 300);
    ctx.strokeStyle = '#000';
    ctx.strokeRect(20, 20, 360, 260);
    const blob = await new Promise<Blob>((r) => c.toBlob((b) => r(b!), 'image/png'));
    const bytes = new Uint8Array(await blob.arrayBuffer());
    return Array.from(bytes);
  });

  await page.getByRole('button', { name: 'Lageplan', exact: true }).click();
  const panel = page.getByTestId('overlay-panel');
  await panel
    .locator('input[type=file]')
    .setInputFiles({ name: 'lageplan.png', mimeType: 'image/png', buffer: Buffer.from(png) });
  await expect(panel.getByRole('button', { name: 'Mit 2 Punkten einpassen' })).toBeVisible();
  await saved(page);
  const s0 = (await content()).overlay.scale as number;

  // Bildpunkt → Kartenpunkt, zweimal (Bild liegt mittig, 70 % der Kartenbreite)
  await panel.getByRole('button', { name: 'Mit 2 Punkten einpassen' }).click();
  for (const [dx, dy, step] of [
    [-150, -50, 2],
    [-100, 0, 3],
    [150, 50, 4],
    [250, 20, null],
  ] as const) {
    await map.click(at(dx, dy));
    if (step) await expect(panel.getByText(`Schritt ${step} von 4`)).toBeVisible();
    await page.waitForTimeout(300); // keine Doppelklicks
  }
  await expect(panel.getByRole('button', { name: 'Mit 2 Punkten einpassen' })).toBeVisible();
  await saved(page);
  const o = (await content()).overlay;
  // Bildschirm: Bildstrecke (300, 100) wird auf Kartenstrecke (350, 20) gelegt
  expect(o.scale / s0).toBeCloseTo(Math.hypot(350, 20) / Math.hypot(300, 100), 2);
  expect(o.rotation).toBeCloseTo(Math.atan2(-20, 350) - Math.atan2(-100, 300), 2);

  // Neu laden: Lageplan bleibt, Entfernen löscht ihn
  await page.reload();
  await saved(page);
  await page.getByRole('button', { name: 'Lageplan', exact: true }).click();
  await panel.getByRole('button', { name: 'Lageplan entfernen' }).click();
  await saved(page);
  expect((await content()).overlay).toBeUndefined();
});

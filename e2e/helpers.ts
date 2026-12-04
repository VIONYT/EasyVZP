import { expect, type Page } from '@playwright/test';

/** Neues Projekt mit Plan auf weißem Blatt (keine externen Kartendienste nötig). */
export async function newBlankPlan(page: Page, project: string, plan: string) {
  await page.goto('/');
  await page.getByRole('button', { name: 'Pläne' }).first().click();
  await page.getByRole('button', { name: 'Neues Projekt' }).click();
  const pd = page.getByRole('dialog', { name: 'Neues Projekt' });
  await pd.getByLabel(/^Name/).fill(project);
  await pd.getByRole('button', { name: 'Speichern' }).click();
  await page.getByRole('button', { name: 'Plan erstellen' }).click();
  const dlg = page.getByRole('dialog', { name: 'Plan erstellen' });
  await dlg.getByLabel(/^Name des Plans/).fill(plan);
  await dlg.getByRole('combobox', { name: /^Projekt/ }).click();
  await page.getByRole('option', { name: project, exact: true }).click();
  await dlg.getByText('Weißer Hintergrund').click();
  await dlg.getByRole('button', { name: 'Plan erstellen' }).click();
  await saved(page);
  await expect(page.getByRole('button', { name: /^Zeichen [\w-]+:/ }).first()).toBeVisible();
  const map = page.getByTestId('map');
  const box = (await map.boundingBox())!;
  /** Klickposition relativ zur Kartenmitte (Karte bei geschlossenem Eigenschaften-Panel) */
  const at = (dx: number, dy: number) => ({
    position: { x: box.width / 2 + dx, y: box.height / 2 + dy },
  });
  return { map, at };
}

/** Wartet, bis die letzte Änderung gespeichert ist. */
export async function saved(page: Page) {
  await page.waitForTimeout(700); // Autosave ist entprellt
  await expect(page.getByRole('status').first()).toHaveText('Gespeichert');
}

/** Gespeicherte Elemente des offenen Plans (vom Server). */
export const savedFeatures = (page: Page) =>
  page.evaluate(async () => {
    const id = location.hash.split('=')[1];
    const r = await fetch(`/api/plans/${id}`);
    return (await r.json()).plan.content.features.features as {
      properties: Record<string, unknown>;
    }[];
  });

/** Schild aus dem Katalog per Klick setzen; danach Auswahl aufheben. */
export async function placeSign(
  page: Page,
  id: string,
  map: ReturnType<Page['getByTestId']>,
  pos: object,
) {
  await page.getByLabel('Zeichen suchen (Nummer oder Name)').fill(id);
  await page.getByRole('button', { name: new RegExp(`^Zeichen ${id}:`) }).click();
  await map.click(pos);
  await expect(page.getByTestId('properties').getByText(new RegExp(`^${id} – `))).toBeVisible();
}

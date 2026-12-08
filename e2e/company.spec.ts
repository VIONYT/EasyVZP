import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { blurEscape, newBlankPlan, placeSign, saved, savedFeatures } from './helpers';

/** Firmendaten öffnen und Schildgröße setzen (leer = Standard 6 m). */
async function setSignSize(page: Page, value: string) {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('button', { name: 'Firmendaten' }).click();
  const size = page.getByLabel('Standard-Schildergröße');
  await expect(size).toBeVisible();
  await size.fill(value);
  return size;
}

test('Firmen-Vorgaben: Startort, Schildergröße, Vorlagen-Ordner', async ({ page, browserName }) => {
  await setSignSize(page, '4');
  const search = page.getByRole('textbox', { name: 'Adresse oder Koordinaten suchen …' });
  await search.fill('52.37, 9.73');
  await search.press('Enter');
  await expect(page.getByText('52.37, 9.73 (52.37000, 9.73000)')).toBeVisible();
  await page.getByRole('button', { name: 'Speichern' }).click();
  await expect(page.getByText('Gespeichert')).toBeVisible();

  try {
    const { map, at } = await newBlankPlan(page, `Firma ${browserName}`, `Plan ${browserName}`);
    await placeSign(page, '250', map, at(0, 0));
    await saved(page);
    expect((await savedFeatures(page))[0]!.properties.sizeM).toBe(4);

    // Vorlage in einem Ordner speichern
    await page.getByTestId('properties').getByRole('button', { name: 'Als Vorlage' }).click();
    const dlg = page.getByRole('dialog', { name: 'Als Vorlage' });
    await dlg.getByLabel(/^Name der Vorlage/).fill(`Ordnertest ${browserName}`);
    await dlg
      .getByRole('combobox', { name: 'Ordner (optional)' })
      .fill(`Sperrungen ${browserName}`);
    await dlg.getByRole('button', { name: 'Speichern' }).click();
    await expect(dlg).toHaveCount(0);
    await blurEscape(page);
    await page.getByLabel('Zeichen suchen (Nummer oder Name)').fill('');
    await page.getByRole('combobox', { name: 'Kategorie' }).click();
    await page.getByRole('option', { name: 'Vorlagen' }).click();
    await expect(
      page.getByTestId('templates').getByRole('heading', { name: `📁 Sperrungen ${browserName}` }),
    ).toBeVisible();

    // neuer Plan startet am Firmen-Startort
    await page.getByRole('button', { name: 'Pläne' }).first().click();
    await page.getByRole('button', { name: 'Plan erstellen' }).click();
    await expect(page.getByTestId('plan-start')).toHaveText('52.37, 9.73');
    await page.keyboard.press('Escape');
  } finally {
    // Vorgaben zurücksetzen, damit andere Tests mit 6 m und ohne Startort laufen
    await setSignSize(page, '');
    await page.getByRole('button', { name: 'Entfernen' }).first().click();
    await page.getByRole('button', { name: 'Speichern' }).click();
    await expect(page.getByText('Gespeichert')).toBeVisible();
  }
});

test('Unterschrift: Freigabe für andere im Profil umschalten', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('navigation').getByRole('button', { name: 'Profil' }).click();
  const share = page.getByRole('switch', { name: 'Andere dürfen meine Unterschrift verwenden' });
  await expect(share).not.toBeChecked();
  const toggled = page.waitForResponse('**/api/me/signature/shared');
  await share.click({ force: true }); // Mantine legt das Eingabefeld unter die Beschriftung
  await toggled;
  await page.reload();
  await page.getByRole('navigation').getByRole('button', { name: 'Profil' }).click();
  await expect(share).toBeChecked();
  await share.click({ force: true });
  await expect(share).not.toBeChecked();
});

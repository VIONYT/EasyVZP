import { expect, test as base, type BrowserContext } from '@playwright/test';

// 1×1 PNG (weiß) als Ersatz für Luftbildkacheln
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4//8/AwAI/AL+XJ/PbAAAAABJRU5ErkJggg==',
  'base64',
);

/**
 * Kartenkacheln im Browser durch leere Antworten ersetzen: echte Kacheln (basemap.de, Landesdienste)
 * machen die Tests langsam und wackelig – Firefox teilt seine 6 Verbindungen je Server über alle Fenster,
 * hängende Kachel-Anfragen blockierten dort das Laden der nächsten Seite. Echte Kacheln prüft dop.spec.
 */
export async function stubTiles(context: BrowserContext) {
  await context.route(/\/tiles\/(basemap|dop)\//, (route) => {
    const url = route.request().url();
    if (url.endsWith('/style.json'))
      return route.fulfill({ json: { version: 8, sources: {}, layers: [] } });
    if (url.endsWith('.json')) return route.fulfill({ json: {} });
    if (/\.(png|jpg)$/.test(url)) return route.fulfill({ contentType: 'image/png', body: PNG });
    return route.fulfill({ contentType: 'application/x-protobuf', body: Buffer.alloc(0) });
  });
}

export const test = base.extend<{ tiles: void }>({
  tiles: [
    async ({ context }, use) => {
      await stubTiles(context);
      await use();
    },
    { auto: true },
  ],
});
export { expect };

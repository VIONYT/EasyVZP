import { DOP, dopGetMapUrl } from './sources.js';

/** Prüfpunkt je Land (Landeshauptstadt): dort muss jeder Dienst ein Bild liefern. */
const PROBE: Record<string, [number, number]> = {
  '01': [10.13, 54.32],
  '02': [9.99, 53.55],
  '03': [9.74, 52.37],
  '04': [8.8, 53.08],
  '05': [6.78, 51.23],
  '06': [8.24, 50.08],
  '07': [8.27, 50.0],
  '08': [9.18, 48.78],
  '09': [11.58, 48.14],
  '10': [7.0, 49.23],
  '11': [13.4, 52.52],
  '12': [13.06, 52.4],
  '13': [11.41, 53.63],
  '14': [13.74, 51.05],
  '15': [11.63, 52.13],
  '16': [11.03, 50.98],
};

export interface DopStatus {
  code: string;
  name: string;
  ok: boolean;
  ms: number;
  /** Fehlerbeschreibung des Dienstes (gekürzt) */
  error?: string;
}

const R = 6378137;
const merc = ([lon, lat]: [number, number]) => [
  (R * lon * Math.PI) / 180,
  R * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)),
];

/** Ein Testbild (ca. 120 × 120 m) je Landesdienst abrufen, am Cache vorbei. */
export function checkDop(fetchFn: typeof fetch, userAgent: string): Promise<DopStatus[]> {
  return Promise.all(
    Object.entries(DOP).map(async ([code, src]) => {
      const [x, y] = merc(PROBE[code]!);
      const t0 = Date.now();
      const done = (ok: boolean, error?: string) => ({
        code,
        name: src.name,
        ok,
        ms: Date.now() - t0,
        ...(error && { error: error.slice(0, 300) }),
      });
      try {
        const res = await fetchFn(dopGetMapUrl(src, [x! - 60, y! - 60, x! + 60, y! + 60]), {
          headers: { 'User-Agent': userAgent },
          signal: AbortSignal.timeout(15_000),
        });
        const body = await res.text().catch(() => '');
        if (!res.ok) return done(false, `HTTP ${res.status}`);
        if (res.headers.get('content-type')?.startsWith('image/')) return done(true);
        // WMS-Fehler kommen als XML mit 200; den Meldungstext zeigen
        const msg = /<ServiceException(?:\s[^>]*)?>([\s\S]*?)<\/ServiceException>/.exec(body)?.[1];
        const ENT: Record<string, string> = { quot: '"', apos: "'", lt: '<', gt: '>', amp: '&' };
        const text = (msg ?? 'keine Bilddaten').replace(
          /&(quot|apos|lt|gt|amp);/g,
          (_, e: string) => ENT[e]!,
        );
        return done(false, text.replace(/\s+/g, ' ').trim());
      } catch (err) {
        const e = err as Error & { cause?: { code?: string } };
        return done(
          false,
          e.name === 'TimeoutError' ? 'Zeitüberschreitung' : (e.cause?.code ?? e.message),
        );
      }
    }),
  );
}

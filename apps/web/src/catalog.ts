export interface SignEntry {
  id: string;
  name: string;
  category: string;
  file: string;
  width: number;
  height: number;
  license: string;
  author: string | null;
  source: string;
}

export const CATEGORIES = [
  'gefahr',
  'vorfahrt',
  'vorschrift',
  'richt',
  'umleitung',
  'ueberleitung',
  'einrichtung',
  'zusatz',
] as const;

/** Darstellungsgröße eines neu gesetzten Schildes (längere Seite in Metern, bewusst überzeichnet wie üblich). */
export const DEFAULT_SIGN_SIZE_M = 6;

export const signUrl = (e: SignEntry) => `/catalog/signs/${e.file}`;

const byId = new Map<string, SignEntry>();
let loading: Promise<SignEntry[]> | undefined;

/** Lädt den Katalog einmal (vom eigenen Server) und hält ihn für Karte und Export bereit. */
export function loadCatalog(): Promise<SignEntry[]> {
  loading ??= fetch('/catalog/catalog.json')
    .then((r) => (r.ok ? r.json() : { signs: [] }))
    .then((c: { signs: SignEntry[] }) => {
      for (const s of c.signs) byId.set(s.id, s);
      return c.signs;
    });
  return loading;
}

export const signById = (id: string) => byId.get(id);

const svgText = new Map<string, Promise<string>>();
export const signSvg = (e: SignEntry) => {
  if (!svgText.has(e.id))
    svgText.set(
      e.id,
      fetch(signUrl(e)).then((r) => r.text()),
    );
  return svgText.get(e.id)!;
};

/** Suche nach Nummer („605“, „Z 605-10“, „zeichen 250“) oder Name. */
export function matches(e: SignEntry, query: string): boolean {
  const q = query
    .trim()
    .toLowerCase()
    .replace(/^(z(eichen)?\.?\s*)/, '');
  if (!q) return true;
  return e.id.toLowerCase().startsWith(q) || e.name.toLowerCase().includes(q);
}

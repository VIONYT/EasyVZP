import i18n from './i18n';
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
  /** eigene Tafel: Grafik wird aus Farben + Text erzeugt (kein Katalog-SVG) */
  panel?: { bg: string; fg: string; border: string };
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
  'eigene',
] as const;

const panel = (
  id: string,
  name: string,
  h: number,
  bg: string,
  fg: string,
  border: string,
): SignEntry => ({
  id,
  // Name in der Oberflächensprache (Katalog-Schilder behalten ihre amtlichen deutschen Namen)
  get name() {
    return i18n.t(name);
  },
  category: 'eigene',
  file: '',
  width: 600,
  height: h,
  license: 'eigene Grafik (EasyVZP)',
  author: null,
  source: '',
  panel: { bg, fg, border },
});
/** Tafeln mit frei wählbarem Text (Umleitungs-, Hinweis-, Zusatztafeln). */
export const PANELS: SignEntry[] = [
  panel('tafel-gelb', 'catalog.panels.yellow', 400, '#ffd200', '#000000', '#000000'),
  panel('tafel-weiss', 'catalog.panels.white', 300, '#ffffff', '#000000', '#000000'),
  panel('tafel-blau', 'catalog.panels.blue', 400, '#1e5aa8', '#ffffff', '#ffffff'),
];

const esc = (t: string) =>
  t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** SVG einer Tafel; Schriftgröße passt sich Zeilenzahl und -länge an. */
export function panelSvg(e: SignEntry, text = 'Text'): string {
  const { bg, fg, border } = e.panel!;
  const [W, H] = [e.width, e.height];
  const lines = text.split('\n').slice(0, 8);
  const longest = Math.max(1, ...lines.map((l) => l.length));
  const size = Math.min((H * 0.8) / (lines.length * 1.2), (W * 0.88) / (longest * 0.58));
  const top = H / 2 - ((lines.length - 1) * size * 1.2) / 2;
  const rows = lines
    .map(
      (l, i) =>
        `<text x="${W / 2}" y="${top + i * size * 1.2}" font-size="${size.toFixed(1)}" dominant-baseline="central">${esc(l)}</text>`,
    )
    .join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><rect x="6" y="6" width="${W - 12}" height="${H - 12}" rx="24" fill="${bg}" stroke="${border}" stroke-width="12"/><g fill="${fg}" font-family="Helvetica, Arial, sans-serif" font-weight="bold" text-anchor="middle">${rows}</g></svg>`;
}

/** Darstellungsgröße eines neu gesetzten Schildes (längere Seite in Metern, bewusst überzeichnet wie üblich). */
export const DEFAULT_SIGN_SIZE_M = 6;

export const signUrl = (e: SignEntry, text?: string) =>
  e.panel
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(panelSvg(e, text))}`
    : `/catalog/signs/${e.file}`;

const byId = new Map<string, SignEntry>();
let loading: Promise<SignEntry[]> | undefined;

/** Lädt den Katalog einmal (vom eigenen Server) und hält ihn für Karte und Export bereit. */
export function loadCatalog(): Promise<SignEntry[]> {
  loading ??= fetch('/catalog/catalog.json')
    .then((r) => (r.ok ? r.json() : { signs: [] }))
    .then((c: { signs: SignEntry[] }) => {
      const all = [...c.signs, ...PANELS];
      for (const s of all) byId.set(s.id, s);
      return all;
    });
  return loading;
}

export const signById = (id: string) => byId.get(id);

/** Zusatzzeichen-Eintrag: Katalognummer oder eigene Tafel mit Text („tafel-weiss|Text“). */
export function parseSub(entry: string): { id: string; text?: string } {
  const i = entry.indexOf('|');
  return i < 0 ? { id: entry } : { id: entry.slice(0, i), text: entry.slice(i + 1) };
}

const svgText = new Map<string, Promise<string>>();
export const signSvg = (e: SignEntry, text?: string) => {
  if (e.panel) return Promise.resolve(panelSvg(e, text));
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

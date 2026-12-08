// Handbuch aus docs/wiki für GitHub Pages (Jekyll mit Theme „Just the Docs“) aufbereiten und prüfen.
//   node docs/build-docs.mjs --check                 nur prüfen (CI)
//   node docs/build-docs.mjs <ausgabe> [<baseurl>]   prüfen und Jekyll-Quelle nach <ausgabe> schreiben
// Die Seiten verlinken auf „Seite.md“ (klickbar beim Durchsehen des Codes); Jekyll macht daraus HTML-Links.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('./wiki/', import.meta.url));

/** Sprungmarke wie GitHub: klein, Satzzeichen weg (außer - und _), Leerzeichen → - */
export const slug = (heading) =>
  heading
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\- _]/gu, '')
    .replace(/ /g, '-');

const LINK = /\]\(([^)\s]+)\)/g;
/** Code-Blöcke und `Code` bleiben unverändert (ungerade Indizes nach dem Aufteilen). */
const CODE = /(```[\s\S]*?```|`[^`\n]*`)/;
const isLocal = (target) => !/^[a-z]+:/i.test(target) && !target.startsWith('/');

/** Defekte Links: fehlende Seite oder fehlende Überschrift. pages: Dateiname → Inhalt */
export function brokenLinks(pages) {
  const anchors = new Map(
    Object.entries(pages).map(([file, md]) => [
      file,
      new Set([...md.matchAll(/^#{1,6}\s+(.+)$/gm)].map((m) => slug(m[1]))),
    ]),
  );
  const broken = [];
  for (const [file, md] of Object.entries(pages)) {
    const text = md
      .split(CODE)
      .filter((_, i) => i % 2 === 0)
      .join(' ');
    for (const [, target] of text.matchAll(LINK)) {
      if (!isLocal(target)) continue;
      const [page, anchor] = target.split('#');
      const ref = page || file; // „#anker“ = gleiche Seite
      if (!anchors.has(ref)) broken.push(`${file}: Seite fehlt: ${target}`);
      else if (anchor && !anchors.get(ref).has(anchor))
        broken.push(`${file}: Überschrift fehlt: ${target}`);
    }
  }
  return broken;
}

function main(arg, baseurl = '') {
  const pages = Object.fromEntries(
    readdirSync(SRC)
      .filter((f) => f.endsWith('.md'))
      .map((f) => [f, readFileSync(join(SRC, f), 'utf8')]),
  );
  if (!pages['Home.md']) throw new Error('docs/wiki/Home.md fehlt');
  const broken = brokenLinks(pages);
  if (broken.length) {
    console.error(`Defekte Links im Handbuch:\n${broken.join('\n')}`);
    process.exit(1);
  }
  if (arg === '--check')
    return console.log(`Handbuch in Ordnung: ${Object.keys(pages).length} Seiten`);
  mkdirSync(arg, { recursive: true });
  const order = navOrder(pages['_Sidebar.md'] ?? '');
  for (const [file, md] of Object.entries(pages)) {
    if (file.startsWith('_')) continue; // Seitenleiste/Fußzeile des alten Wikis: Navigation macht das Theme
    writeFileSync(join(arg, file), frontMatter(file, md, order) + md);
  }
  writeFileSync(join(arg, '_config.yml'), config(baseurl));
  console.log(`Handbuch geschrieben nach ${arg}: ${Object.keys(pages).length} Seiten`);
}

/** Reihenfolge der Seiten wie in _Sidebar.md (Home zuerst). */
export const navOrder = (sidebar) => [
  'Home.md',
  ...[...sidebar.matchAll(/\]\(([^)#]+\.md)(?:#[^)]*)?\)/g)]
    .map((m) => m[1])
    .filter((f) => f !== 'Home.md'),
];

/** Kopf für Jekyll: Titel aus der ersten Überschrift, Platz in der Navigation, Home als Startseite. */
export function frontMatter(file, md, order) {
  const title = (md.match(/^#\s+(.+)$/m)?.[1] ?? file.replace(/\.md$/, '')).replace(/"/g, '\\"');
  const nav = order.indexOf(file);
  return [
    '---',
    `title: "${title}"`,
    ...(nav >= 0 ? [`nav_order: ${nav + 1}`] : ['nav_exclude: true']),
    ...(file === 'Home.md' ? ['permalink: /'] : []),
    '---',
    '',
  ].join('\n');
}

const config = (baseurl) => `title: EasyVZP
description: Handbuch für EasyVZP – Verkehrszeichenpläne auf der Karte, selbst gehostet
lang: de
baseurl: "${baseurl}"
remote_theme: just-the-docs/just-the-docs@v0.10.1
plugins:
  - jekyll-remote-theme
  - jekyll-relative-links
relative_links:
  enabled: true
kramdown:
  input: GFM
defaults:
  - scope:
      path: ''
    values:
      layout: default
search_enabled: true
heading_anchors: true
aux_links:
  EasyVZP auf GitHub: https://github.com/vionyt/easyvzp
footer_content: >-
  Automatisch erzeugt aus <a href="https://github.com/vionyt/easyvzp/tree/main/docs/wiki">docs/wiki</a>.
  Änderungen bitte dort vornehmen.
`;

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) {
    console.error('Aufruf: node docs/build-docs.mjs --check | <ausgabeordner> [<baseurl>]');
    process.exit(2);
  }
  main(process.argv[2], process.argv[3]);
}

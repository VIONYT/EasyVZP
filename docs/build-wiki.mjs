// Wiki aus docs/wiki für das GitHub-Wiki aufbereiten und prüfen.
//   node docs/build-wiki.mjs --check     nur prüfen (CI)
//   node docs/build-wiki.mjs <ausgabe>   prüfen und umgewandelte Seiten nach <ausgabe> schreiben
// Im Repository verlinken die Seiten auf „Seite.md“ (klickbar beim Durchsehen des Codes); das GitHub-Wiki
// erwartet „Seite“ ohne Endung.
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = fileURLToPath(new URL('./wiki/', import.meta.url));

export const FOOTER =
  'Diese Seiten werden automatisch aus [`docs/wiki`](https://github.com/vionyt/easyvzp/tree/main/docs/wiki) ' +
  'im Repository erzeugt. Änderungen bitte dort vornehmen – Bearbeitungen hier im Wiki werden überschrieben.\n';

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
const outsideCode = (md, fn) =>
  md
    .split(CODE)
    .map((part, i) => (i % 2 ? part : fn(part)))
    .join('');
const isLocal = (target) => !/^[a-z]+:/i.test(target) && !target.startsWith('/');

/** Relative Links „Seite.md#anker“ → „Seite#anker“; externe Links und reine Anker bleiben. */
export const toWikiLinks = (md) =>
  outsideCode(md, (text) =>
    text.replace(LINK, (all, target) =>
      isLocal(target) ? `](${target.replace(/\.md(?=#|$)/, '')})` : all,
    ),
  );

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

function main(arg) {
  const pages = Object.fromEntries(
    readdirSync(SRC)
      .filter((f) => f.endsWith('.md'))
      .map((f) => [f, readFileSync(join(SRC, f), 'utf8')]),
  );
  if (!pages['Home.md']) throw new Error('docs/wiki/Home.md fehlt');
  const broken = brokenLinks(pages);
  if (broken.length) {
    console.error(`Defekte Links im Wiki:\n${broken.join('\n')}`);
    process.exit(1);
  }
  if (arg === '--check') return console.log(`Wiki in Ordnung: ${Object.keys(pages).length} Seiten`);
  mkdirSync(arg, { recursive: true });
  for (const [file, md] of Object.entries(pages)) writeFileSync(join(arg, file), toWikiLinks(md));
  writeFileSync(join(arg, '_Footer.md'), FOOTER);
  console.log(`Wiki geschrieben nach ${arg}: ${Object.keys(pages).length} Seiten`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.argv[2]) {
    console.error('Aufruf: node docs/build-wiki.mjs --check | <ausgabeordner>');
    process.exit(2);
  }
  main(process.argv[2]);
}

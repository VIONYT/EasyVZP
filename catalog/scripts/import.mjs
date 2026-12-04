// Importiert die Schilder aus catalog/selection.json von Wikimedia Commons.
// Aufruf: node catalog/scripts/import.mjs   (schreibt signs/*.svg, catalog.json, LICENSES.md)
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';

const DIR = new URL('..', import.meta.url);
const API = 'https://commons.wikimedia.org/w/api.php';
const UA = 'EasyVZP-catalog-import/0.1 (https://github.com/vionyt/easyvzp)';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function get(url, as = 'json') {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(url, { headers: { 'User-Agent': UA } });
    if (res.ok) return as === 'json' ? res.json() : res.text();
    const wait = Number(res.headers.get('retry-after') ?? 0);
    // Wikimedia drosselt geteilte IPs teils für 10 min: dann abbrechen und später fortsetzen
    if (attempt >= 4 || wait > 120 || (res.status !== 429 && res.status < 500)) {
      throw Object.assign(new Error(`${res.status} ${url}`), {
        status: res.status,
        retryAfter: wait,
      });
    }
    await sleep(Math.max(wait * 1000, 5000 * attempt));
  }
}

const api = (params) => get(`${API}?${new URLSearchParams({ format: 'json', ...params })}`);

/** Alle Dateititel mit Präfix (Namensraum Datei). */
async function listFiles(prefix) {
  const out = [];
  let apcontinue;
  do {
    const d = await api({
      action: 'query',
      list: 'allpages',
      apnamespace: '6',
      apprefix: prefix,
      aplimit: '500',
      ...(apcontinue && { apcontinue }),
    });
    out.push(...d.query.allpages.map((p) => p.title));
    apcontinue = d.continue?.apcontinue;
    await sleep(1000);
  } while (apcontinue);
  return out;
}

// „Zeichen 250 - Verbot für Fahrzeuge aller Art, StVO 1992.svg“ → Nummer, Name, Jahr
const TITLE =
  /^File:(?:Zeichen|Zusatzzeichen) ([0-9][0-9.-]*[0-9]) [-–] (.+?)[,;]? ?(?:\(?\d+ ?x ?\d+\)?[,;] ?)?StVO (\d{4})\.svg$/;

export function pickNewest(titles) {
  const best = new Map();
  for (const t of titles) {
    const m = TITLE.exec(t);
    if (!m) continue;
    const [, id, name, year] = m;
    if (!best.has(id) || Number(year) > best.get(id).year)
      best.set(id, {
        title: t,
        name: name.replace(/\s*\(\d+ ?x ?\d+\)$/, '').trim(),
        year: Number(year),
      });
  }
  return best;
}

export function category(id) {
  const n = parseFloat(id);
  if (n >= 1000) return 'zusatz';
  if (n >= 600) return 'einrichtung';
  if (n >= 500) return 'ueberleitung';
  if (n >= 450) return 'umleitung';
  if ([205, 206, 208, 301, 306, 307, 308].includes(Math.floor(n))) return 'vorfahrt';
  if (n >= 310) return 'richt';
  if (n >= 209) return 'vorschrift';
  return 'gefahr';
}

/** Entfernt aktive Inhalte und Editor-Ballast, setzt viewBox und width/height in Pixeln. */
export function sanitize(svg) {
  let s = svg
    .replace(/<\?xml[^>]*>/g, '')
    .replace(/<!DOCTYPE[^>]*>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|foreignObject|metadata|sodipodi:namedview)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<(script|foreignObject|sodipodi:namedview)\b[^>]*\/>/gi, '')
    .replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '')
    .replace(/(xlink:)?href\s*=\s*("|')(?!#|data:image\/(png|jpeg);)[^"']*\2/gi, '');
  const root = /<svg\b[^>]*>/i.exec(s)?.[0];
  if (!root) throw new Error('kein <svg>');
  const attr = (n) => new RegExp(`\\s${n}\\s*=\\s*("|')([^"']*)\\1`, 'i').exec(root)?.[2];
  const num = (v) => parseFloat(String(v ?? '').replace(/px$/, ''));
  let vb = attr('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if (!vb || vb.length !== 4 || vb.some((x) => !Number.isFinite(x)))
    vb = [0, 0, num(attr('width')), num(attr('height'))];
  const [, , w, h] = vb;
  if (!(w > 0 && h > 0)) throw new Error('keine Größe');
  const newRoot = root
    .replace(/\s(width|height|viewBox)\s*=\s*("|')[^"']*\2/gi, '')
    .replace(/<svg\b/i, `<svg width="${w}" height="${h}" viewBox="${vb.join(' ')}"`);
  s = s.replace(root, newRoot).trim();
  if (/<script|\son\w+=|javascript:/i.test(s)) throw new Error('aktiver Inhalt nach Bereinigung');
  return { svg: `${s}\n`, width: w, height: h };
}

const stripHtml = (s = '') =>
  s
    .replace(/<[^>]*>/g, '')
    .replace(/\s+/g, ' ')
    .trim();

async function main() {
  const { ids } = JSON.parse(await readFile(new URL('selection.json', DIR), 'utf8'));
  const titles = [...(await listFiles('Zeichen ')), ...(await listFiles('Zusatzzeichen '))];
  const newest = pickNewest(titles);
  const missing = ids.filter((id) => !newest.has(id));
  if (missing.length) console.warn('Nicht gefunden:', missing.join(', '));

  const chosen = ids.filter((id) => newest.has(id)).map((id) => ({ id, ...newest.get(id) }));
  const info = new Map();
  for (let i = 0; i < chosen.length; i += 50) {
    const d = await api({
      action: 'query',
      prop: 'imageinfo',
      iiprop: 'url|extmetadata',
      titles: chosen
        .slice(i, i + 50)
        .map((c) => c.title)
        .join('|'),
    });
    for (const p of Object.values(d.query.pages)) info.set(p.title, p.imageinfo?.[0]);
    await sleep(1000);
  }

  await mkdir(new URL('signs/', DIR), { recursive: true });
  const entries = [];
  let stopped;
  for (const c of chosen) {
    const ii = info.get(c.title.replace(/_/g, ' '));
    if (!ii) throw new Error(`keine Metadaten: ${c.title}`);
    const meta = ii.extmetadata ?? {};
    const license = meta.LicenseShortName?.value;
    if (!license) throw new Error(`keine Lizenzangabe: ${c.title}`);
    const file = `${c.id}.svg`;
    const path = new URL(`signs/${file}`, DIR);
    const exists = await access(path).then(
      () => true,
      () => false,
    );
    let result;
    if (exists) {
      result = sanitize(await readFile(path, 'utf8')); // schon geladen: nur Maße lesen
    } else if (!stopped) {
      try {
        result = sanitize(await get(ii.url, 'text'));
        await writeFile(path, result.svg);
        await sleep(3000);
      } catch (e) {
        if (e.status !== 429) throw e;
        stopped = e;
        console.warn(
          `Gedrosselt (Retry-After ${e.retryAfter}s) – später erneut ausführen, bereits geladene werden übersprungen.`,
        );
      }
    }
    if (!result) continue;
    const { width, height } = result;
    entries.push({
      id: c.id,
      name: c.name,
      category: category(c.id),
      file,
      width,
      height,
      license,
      licenseUrl: meta.LicenseUrl?.value ?? null,
      author: stripHtml(meta.Artist?.value) || null,
      source: ii.descriptionurl,
      stvo: c.year,
    });
    console.log(exists ? '=' : '✓', c.id, c.name, `(${license})`);
  }

  await writeFile(
    new URL('catalog.json', DIR),
    `${JSON.stringify({ version: 1, signs: entries }, null, 1)}\n`,
  );
  const lines = entries.map(
    (e) =>
      `| ${e.id} | ${e.name} | ${e.license}${e.licenseUrl ? ` ([Text](${e.licenseUrl}))` : ''} | ${e.author ?? '–'} | [Commons](${e.source}) |`,
  );
  await writeFile(
    new URL('LICENSES.md', DIR),
    `# Lizenzen der Schildergrafiken\n\nQuelle: Wikimedia Commons, automatisch übernommen von \`catalog/scripts/import.mjs\`. Die Dateien wurden technisch bereinigt (aktive Inhalte entfernt, Maße vereinheitlicht), inhaltlich nicht verändert.\n\n| Nr. | Name | Lizenz | Urheber | Quelle |\n|---|---|---|---|---|\n${lines.join('\n')}\n`,
  );
  console.log(
    `${entries.length} von ${chosen.length} Schildern im Katalog.${stopped ? ' Unvollständig – später erneut ausführen.' : ''}`,
  );
  if (stopped) process.exitCode = 2;
}

if (import.meta.url === `file://${process.argv[1]}`) await main();

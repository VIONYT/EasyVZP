import { describe, expect, it } from 'vitest';
import { brokenLinks, slug, toWikiLinks } from './build-wiki.mjs';

describe('Wiki für GitHub aufbereiten', () => {
  it('entfernt .md aus relativen Links, Anker und externe Links bleiben', () => {
    expect(
      toWikiLinks(
        '[A](Export.md) [B](Betrieb.md#kachel-cache) [C](#oben) [D](https://x.de/a.md) [E](Home)',
      ),
    ).toBe('[A](Export) [B](Betrieb#kachel-cache) [C](#oben) [D](https://x.de/a.md) [E](Home)');
    // Beispiele in Code bleiben, wie sie sind
    expect(toWikiLinks('`[T](Seite.md)` und\n```\n[T](X.md)\n```\n[T](Y.md)')).toBe(
      '`[T](Seite.md)` und\n```\n[T](X.md)\n```\n[T](Y)',
    );
  });

  it('Sprungmarken wie GitHub (Umlaute bleiben, Satzzeichen fallen weg)', () => {
    expect(slug('Luftbild-Dienste prüfen')).toBe('luftbild-dienste-prüfen');
    expect(slug('DXF für CAD')).toBe('dxf-für-cad');
    expect(slug('3. Starten')).toBe('3-starten');
  });

  it('findet fehlende Seiten und Überschriften', () => {
    const pages = {
      'Home.md':
        '# Start\n[ok](Export.md#pdf) [weg](Fehlt.md) [anker](Export.md#nix) [hier](#start)',
      'Export.md': '# Export\n## PDF\n',
    };
    expect(brokenLinks(pages)).toEqual([
      'Home.md: Seite fehlt: Fehlt.md',
      'Home.md: Überschrift fehlt: Export.md#nix',
    ]);
    expect(brokenLinks({ 'Home.md': '# Start\n`[Text](Seite.md)`' })).toEqual([]);
  });
});

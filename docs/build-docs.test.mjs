import { describe, expect, it } from 'vitest';
import { brokenLinks, frontMatter, navOrder, slug } from './build-docs.mjs';

describe('Handbuch für GitHub Pages aufbereiten', () => {
  it('Reihenfolge aus der Seitenleiste, Titel aus der Überschrift, Home als Startseite', () => {
    const order = navOrder(
      '**[Start](Home.md)**\n- [Installation](Installation.md)\n- [Export](Export.md#pdf)',
    );
    expect(order).toEqual(['Home.md', 'Installation.md', 'Export.md']);
    expect(frontMatter('Home.md', '# EasyVZP-Handbuch\nText', order)).toBe(
      '---\ntitle: "EasyVZP-Handbuch"\nnav_order: 1\npermalink: /\n---\n',
    );
    expect(frontMatter('Export.md', 'Text\n# Export "PDF"', order)).toBe(
      '---\ntitle: "Export \\"PDF\\""\nnav_order: 3\n---\n',
    );
    expect(frontMatter('Neu.md', 'ohne Überschrift', order)).toBe(
      '---\ntitle: "Neu"\nnav_exclude: true\n---\n',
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

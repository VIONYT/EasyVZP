import { describe, expect, it } from 'vitest';
import { category, pickNewest, sanitize } from './import.mjs';

describe('pickNewest', () => {
  it('nimmt je Nummer die neueste StVO-Fassung und ignoriert Sonderformen', () => {
    const best = pickNewest([
      'File:Zeichen 206 - Halt! Vorfahrt gewähren! StVO 1970.svg',
      'File:Zeichen 206 - Halt! Vorfahrt gewähren! StVO 2017.svg',
      'File:Zeichen 101 - Gefahrstelle, StVO 1970, als Leuchttafel.svg',
      'File:Zeichen 101 - Gefahrstelle, StVO 1970.svg',
      'File:Zeichen 112 – Unebene Fahrbahn, StVO 1970.svg',
      'File:Zeichen 600-31 - Absperrschranke (100x1200), StVO 1992.svg',
      'File:Zeichen 605-10 - Leitbake (Aufstellung rechts), 1000x250; StVO 1992.svg',
      'File:Zeichen 250 mit Zusatzzeichen 1020-12.svg',
    ]);
    expect(best.get('206')).toMatchObject({ year: 2017, name: 'Halt! Vorfahrt gewähren!' });
    expect(best.get('101')).toMatchObject({
      title: 'File:Zeichen 101 - Gefahrstelle, StVO 1970.svg',
    });
    expect(best.get('112')?.name).toBe('Unebene Fahrbahn');
    expect(best.get('600-31')?.name).toBe('Absperrschranke');
    expect(best.get('605-10')?.name).toBe('Leitbake (Aufstellung rechts)');
    expect(best.has('250')).toBe(false);
  });
});

describe('category', () => {
  it('ordnet Nummernbereiche zu', () => {
    expect(
      ['123', '205', '306', '250', '314', '454-10', '501-10', '605-10', '1028-30'].map(category),
    ).toEqual([
      'gefahr',
      'vorfahrt',
      'vorfahrt',
      'vorschrift',
      'richt',
      'umleitung',
      'ueberleitung',
      'einrichtung',
      'zusatz',
    ]);
  });
});

describe('sanitize', () => {
  it('entfernt aktive Inhalte und setzt Maße aus der viewBox', () => {
    const r =
      sanitize(`<?xml version="1.0"?><!-- x --><svg xmlns="http://www.w3.org/2000/svg" width="10cm" viewBox="0 0 600 300" onload="alert(1)">
      <script>alert(2)</script><metadata>m</metadata><a href="javascript:alert(3)"><rect onclick="x()" width="1" height="1"/></a>
      <use href="#a"/><image href="https://evil.example/x.png"/></svg>`);
    expect([r.width, r.height]).toEqual([600, 300]);
    expect(r.svg).toMatch(/^<svg width="600" height="300" viewBox="0 0 600 300"/);
    expect(r.svg).not.toMatch(/script|onload|onclick|javascript:|evil\.example|metadata/);
    expect(r.svg).toContain('href="#a"');
  });

  it('nimmt width/height, wenn die viewBox fehlt', () => {
    expect(sanitize('<svg width="120px" height="40"><rect/></svg>')).toMatchObject({
      width: 120,
      height: 40,
    });
  });
});

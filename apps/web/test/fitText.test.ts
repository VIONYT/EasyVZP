import { describe, expect, it } from 'vitest';
import { jsPDF } from 'jspdf';
import { fitText } from '../src/export/fitText';

// Feld wie „Beschreibung“ im Schriftfeld: 60 × 5,8 mm, Start 6 pt
const W = 57.6;
const H = 5.8;
const pdf = new jsPDF({ unit: 'mm', format: 'a4' });
pdf.setFont('helvetica', 'normal');

describe('Text im Schriftfeld einpassen', () => {
  it('kurzer Text bleibt in Ausgangsgröße', () => {
    const f = fitText(pdf, 'Leitungsarbeiten', W, H, 6);
    expect(f.size).toBe(6);
    expect(f.lines).toEqual(['Leitungsarbeiten']);
  });

  it('längerer Text wird kleiner und umbrochen statt abgeschnitten', () => {
    const text =
      'Halbseitige Sperrung des rechten Fahrstreifens für Leitungsarbeiten; Verkehr wird links am Arbeitsbereich vorbeigeführt.';
    const f = fitText(pdf, text, W, H, 6);
    expect(f.size).toBeLessThan(6);
    expect(f.lines.join(' ').replace(/\s+/g, ' ')).toBe(text); // nichts fehlt
    expect(f.lines.length * f.lineH).toBeLessThanOrEqual(H);
  });

  it('zu langer Text endet mit „…“ und bleibt in Breite und Höhe', () => {
    const f = fitText(pdf, 'Sehr langer Text '.repeat(40), W, H, 6);
    expect(f.size).toBe(4.5);
    expect(f.lines.at(-1)!.endsWith('…')).toBe(true);
    expect(f.lines.length * f.lineH).toBeLessThanOrEqual(H);
    for (const l of f.lines) expect(pdf.getTextWidth(l)).toBeLessThanOrEqual(W);
  });
});

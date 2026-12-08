import type { jsPDF } from 'jspdf';

/** Millimeter je Punkt-Umrechnung: 1 pt = 25,4/72 mm */
const PT = 72 / 25.4;
/** kleinste Schriftgröße, die gedruckt noch lesbar ist */
const MIN_SIZE = 4.5;

/**
 * Text in ein Feld (Breite/Höhe in mm) einpassen: erst umbrechen, dann die Schrift in 0,5-pt-Schritten
 * verkleinern. Passt er auch in der kleinsten Größe nicht, wird die letzte Zeile mit „…“ gekürzt –
 * nie stillschweigend abgeschnitten. Die Schriftart muss vorher gesetzt sein.
 */
export function fitText(pdf: jsPDF, text: string, w: number, h: number, size: number) {
  for (let s = size; ; s = Math.max(MIN_SIZE, s - 0.5)) {
    pdf.setFontSize(s);
    const lineH = (s / PT) * 1.15;
    const max = Math.max(1, Math.floor(h / lineH));
    const lines = pdf.splitTextToSize(text, w) as string[];
    if (lines.length <= max) return { size: s, lineH, lines };
    if (s <= MIN_SIZE) {
      const kept = lines.slice(0, max);
      let last = `${kept[max - 1]!.trimEnd()}…`;
      while (last.length > 1 && pdf.getTextWidth(last) > w)
        last = `${last.slice(0, -2).trimEnd()}…`;
      kept[max - 1] = last;
      return { size: s, lineH, lines: kept };
    }
  }
}

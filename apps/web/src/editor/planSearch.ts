import type Feature from 'ol/Feature';
import i18n from '../i18n';
import { parseSub, signById } from '../catalog';

/** Lesbare Bezeichnung eines Elements (Zeichennummer und Name, Text, Art) für die Suche im Plan. */
export function describe(f: Feature): string {
  const p = f.getProperties();
  const sign = (id: string) => `${id} ${signById(id)?.name ?? ''}`.trim();
  const parts: string[] = [];
  switch (p.kind) {
    case 'sign':
      parts.push(sign(p.signId));
      if (p.text) parts.push(String(p.text));
      for (const s of (p.subSigns as string[] | undefined) ?? []) {
        const { id, text } = parseSub(s);
        parts.push(text ?? sign(id));
      }
      break;
    case 'signLine':
      parts.push(sign(p.signId));
      break;
    case 'text':
      parts.push(String(p.text ?? ''));
      break;
    case 'line':
      parts.push(i18n.t(`pdf.line.${p.style}`, { defaultValue: p.style }));
      break;
    case 'area':
      parts.push(i18n.t(`pdf.area.${p.style}`, { defaultValue: p.style }));
      break;
    case 'point':
      parts.push(i18n.t('pdf.point'));
      break;
  }
  if (p.label) parts.push(String(p.label));
  return parts.join(' · ').replace(/\s+/g, ' ');
}

/** Elemente, deren Bezeichnung alle Suchwörter enthält (ohne Groß-/Kleinschreibung), höchstens `max`. */
export function searchPlan(features: Feature[], query: string, max = 20) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const out: { feature: Feature; label: string }[] = [];
  for (const f of features) {
    const label = describe(f);
    const hay = label.toLowerCase();
    if (words.every((w) => hay.includes(w))) out.push({ feature: f, label });
    if (out.length >= max) break;
  }
  return out;
}

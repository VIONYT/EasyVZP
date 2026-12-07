import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import de from './de.json';
import en from './en.json';

export const LANGUAGES = ['de', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
const KEY = 'easyvzp.lang';

/** Gespeicherte Wahl, sonst Browsersprache (Deutsch für „de…“, sonst Englisch). */
function initial(): Language {
  const stored = globalThis.localStorage?.getItem(KEY);
  if (stored === 'de' || stored === 'en') return stored;
  return (globalThis.navigator?.language ?? 'de').toLowerCase().startsWith('de') ? 'de' : 'en';
}

const lng = initial();
void i18n.use(initReactI18next).init({
  resources: { de: { translation: de }, en: { translation: en } },
  lng,
  fallbackLng: 'de',
  interpolation: { escapeValue: false }, // React escaped bereits
});
if (typeof document !== 'undefined') document.documentElement.lang = lng;

/** Zahlen-/Datumsformat zur Oberflächensprache. */
export const locale = () => (i18n.language === 'en' ? 'en-GB' : 'de-DE');

/** Sprache speichern und neu laden (Karte, PDF-Texte usw. lesen die Sprache beim Start). */
export function setLanguage(l: Language) {
  localStorage.setItem(KEY, l);
  location.reload();
}

export default i18n;

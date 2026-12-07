import { SegmentedControl } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { LANGUAGES, setLanguage, type Language } from '../i18n';

/** Sprachwahl; die Seite wird danach neu geladen. */
export function LanguageSelect() {
  const { t, i18n } = useTranslation();
  return (
    <SegmentedControl
      aria-label={t('profile.language')}
      value={i18n.language}
      onChange={(v) => setLanguage(v as Language)}
      data={LANGUAGES.map((l) => ({ value: l, label: t(`lang.${l}`) }))}
    />
  );
}

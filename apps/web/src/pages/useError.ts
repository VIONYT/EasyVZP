import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ApiError } from '../api';

/** Fehlertext aus einem API-Fehlercode (i18n: errors.<code>). */
export function useError() {
  const { t } = useTranslation();
  const [error, setError] = useState<string | null>(null);
  const capture = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'network';
      setError(t(`errors.${code}`, { defaultValue: t('errors.internal') }));
      return false;
    }
  };
  return { error, capture };
}

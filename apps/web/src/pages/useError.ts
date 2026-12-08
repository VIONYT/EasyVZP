import { useState } from 'react';
import i18n from 'i18next';
import { ApiError } from '../api';

/** Fehlertext zu einem Fehler aus api() (i18n: errors.<code>; sonst Netzwerk). */
export const apiErrorText = (e: unknown) =>
  i18n.t(`errors.${e instanceof ApiError ? e.code : 'network'}`, {
    defaultValue: i18n.t('errors.internal'),
  });

/** Fehlertext aus einem API-Fehlercode (i18n: errors.<code>). */
export function useError() {
  const [error, setError] = useState<string | null>(null);
  const capture = async (fn: () => Promise<unknown>) => {
    setError(null);
    try {
      await fn();
      return true;
    } catch (e) {
      setError(apiErrorText(e));
      return false;
    }
  };
  return { error, capture };
}

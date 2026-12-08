import { useState } from 'react';
import { Alert, Button, PasswordInput, Stack } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { api } from '../api';
import { useError } from './useError';

export function PasswordForm({ onDone }: { onDone?: () => void }) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [saved, setSaved] = useState(false);
  const { error, capture } = useError();
  const mismatch = repeat.length > 0 && next !== repeat;

  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        if (mismatch) return;
        setSaved(false);
        if (await capture(() => api('/api/auth/password', 'POST', { current, next }))) {
          setCurrent('');
          setNext('');
          setRepeat('');
          setSaved(true);
          onDone?.();
        }
      }}
    >
      <Stack maw={400}>
        <PasswordInput
          label={t('auth.currentPassword')}
          autoComplete="current-password"
          required
          value={current}
          onChange={(e) => setCurrent(e.currentTarget.value)}
        />
        <PasswordInput
          label={t('auth.newPassword')}
          description={t('auth.passwordRule')}
          autoComplete="new-password"
          required
          minLength={12}
          value={next}
          onChange={(e) => setNext(e.currentTarget.value)}
        />
        <PasswordInput
          label={t('auth.repeatPassword')}
          autoComplete="new-password"
          required
          value={repeat}
          error={mismatch && t('auth.mismatch')}
          onChange={(e) => setRepeat(e.currentTarget.value)}
        />
        {error && (
          <Alert color="red" role="alert">
            {error}
          </Alert>
        )}
        {saved && (
          <Alert color="green" role="status">
            {t('auth.passwordChanged')}
          </Alert>
        )}
        <Button type="submit" disabled={mismatch}>
          {t('auth.changePassword')}
        </Button>
      </Stack>
    </form>
  );
}

import { useState } from 'react';
import {
  Alert,
  Button,
  Center,
  Paper,
  PasswordInput,
  Stack,
  TextInput,
  Title,
} from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { api, type User } from '../api';
import { LanguageSelect } from './LanguageSelect';
import { useError } from './useError';

export function LoginPage({ onLogin }: { onLogin: (u: User) => void }) {
  const { t } = useTranslation();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const { error, capture } = useError();

  return (
    <Center h="100vh">
      <Paper withBorder p="xl" w={380}>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            await capture(async () =>
              onLogin(
                (await api<{ user: User }>('/api/auth/login', 'POST', { email, password })).user,
              ),
            );
            setBusy(false);
          }}
        >
          <Stack>
            <Title order={2}>{t('app.title')}</Title>
            <LanguageSelect />
            <TextInput
              label={t('auth.email')}
              type="email"
              autoComplete="username"
              required
              value={email}
              onChange={(e) => setEmail(e.currentTarget.value)}
            />
            <PasswordInput
              label={t('auth.password')}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.currentTarget.value)}
            />
            {error && (
              <Alert color="red" role="alert">
                {error}
              </Alert>
            )}
            <Button type="submit" loading={busy}>
              {t('auth.login')}
            </Button>
          </Stack>
        </form>
      </Paper>
    </Center>
  );
}

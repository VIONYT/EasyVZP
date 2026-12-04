import { useEffect, useState } from 'react';
import { Button, Center, Group, Loader, Paper, Stack, Text, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';
import { api, type User } from './api';
import { LoginPage } from './pages/LoginPage';
import { PasswordForm } from './pages/PasswordForm';
import { ProfilePage } from './pages/ProfilePage';
import { SettingsPage } from './pages/SettingsPage';
import { UsersPage } from './pages/UsersPage';
import { MapPage } from './MapPage';

type View = 'map' | 'profile' | 'settings' | 'users';

export function App() {
  const { t } = useTranslation();
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [view, setView] = useState<View>('map');

  const loadMe = () =>
    api<{ user: User }>('/api/auth/me')
      .then((r) => setUser(r.user))
      .catch(() => setUser(null)); // 401 oder Server nicht erreichbar → Anmeldeseite
  useEffect(() => {
    void loadMe();
  }, []);

  if (user === undefined)
    return (
      <Center h="100vh">
        <Loader />
      </Center>
    );
  if (user === null) return <LoginPage onLogin={setUser} />;
  if (user.mustChangePassword) {
    return (
      <Center h="100vh">
        <Paper withBorder p="xl">
          <Stack>
            <Title order={3}>{t('auth.mustChangeTitle')}</Title>
            <Text size="sm" c="dimmed">
              {t('auth.mustChangeText')}
            </Text>
            <PasswordForm onDone={() => void loadMe()} />
          </Stack>
        </Paper>
      </Center>
    );
  }

  const nav: [View, string][] = [
    ['map', t('nav.map')],
    ['profile', t('nav.profile')],
    ...(user.role === 'admin'
      ? ([
          ['settings', t('nav.settings')],
          ['users', t('nav.users')],
        ] as [View, string][])
      : []),
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh' }}>
      <Group component="nav" px="md" py={6} gap="xs" style={{ borderBottom: '1px solid #dee2e6' }}>
        <Text fw={700} mr="md">
          {t('app.title')}
        </Text>
        {nav.map(([v, label]) => (
          <Button
            key={v}
            size="compact-sm"
            variant={view === v ? 'light' : 'subtle'}
            onClick={() => setView(v)}
            aria-current={view === v ? 'page' : undefined}
          >
            {label}
          </Button>
        ))}
        <Text size="sm" c="dimmed" ml="auto">
          {user.name}
        </Text>
        <Button
          size="compact-sm"
          variant="default"
          onClick={async () => {
            await api('/api/auth/logout', 'POST');
            setUser(null);
          }}
        >
          {t('auth.logout')}
        </Button>
      </Group>
      <div style={{ flex: 1, minHeight: 0, overflow: view === 'map' ? 'hidden' : 'auto' }}>
        {view === 'map' && <MapPage />}
        {view === 'profile' && <ProfilePage user={user} onChange={setUser} />}
        {view === 'settings' && <SettingsPage />}
        {view === 'users' && <UsersPage me={user} />}
      </div>
    </div>
  );
}

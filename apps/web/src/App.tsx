import { useEffect, useState } from 'react';
import { Alert, Container, Stack, Text, Title } from '@mantine/core';
import { useTranslation } from 'react-i18next';

type Health = 'checking' | 'ok' | 'error';

export function App() {
  const { t } = useTranslation();
  const [health, setHealth] = useState<Health>('checking');

  useEffect(() => {
    fetch('/healthz')
      .then((res) => setHealth(res.ok ? 'ok' : 'error'))
      .catch(() => setHealth('error'));
  }, []);

  return (
    <Container size="sm" py="xl">
      <Stack>
        <Title order={1}>{t('app.title')}</Title>
        <Text c="dimmed">{t('app.subtitle')}</Text>
        <Alert
          color={health === 'ok' ? 'green' : health === 'error' ? 'red' : 'gray'}
          role="status"
        >
          {t(`health.${health}`)}
        </Alert>
      </Stack>
    </Container>
  );
}

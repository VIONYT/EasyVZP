import { Component, type ReactNode } from 'react';
import { Button, Center, Code, Stack, Text, Title } from '@mantine/core';
import i18n from './i18n';

/** Fängt Abstürze der Oberfläche ab: Hinweis statt weißer Seite. Gespeichert ist bis zur letzten Änderung. */
export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    return (
      <Center h="100vh" p="lg">
        <Stack maw={520} role="alert">
          <Title order={2}>{i18n.t('errors.crashTitle')}</Title>
          <Text>{i18n.t('errors.crashText')}</Text>
          <Code block>{error.message}</Code>
          <Button w="fit-content" onClick={() => location.reload()}>
            {i18n.t('editor.reload')}
          </Button>
        </Stack>
      </Center>
    );
  }
}

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { MantineProvider } from '@mantine/core';
import '@mantine/core/styles.css';
import './touch.css';
import './i18n';
import { App } from './App';
import { ErrorBoundary } from './ErrorBoundary';
import { ShareView } from './pages/ShareView';

// Lese-Link (#share=<Token>): Ansicht ohne Anmeldung
const shareToken = /^#share=([A-Za-z0-9_-]{43})$/.exec(location.hash)?.[1];

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MantineProvider>
      <ErrorBoundary>{shareToken ? <ShareView token={shareToken} /> : <App />}</ErrorBoundary>
    </MantineProvider>
  </StrictMode>,
);

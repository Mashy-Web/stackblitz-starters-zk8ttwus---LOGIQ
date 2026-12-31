import { LEGACY_STORAGE_KEY, removeLegacyPasswords } from '@arkendon/core';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { createBackend } from './backend';
import './styles.css';

const legacy = localStorage.getItem(LEGACY_STORAGE_KEY);
if (legacy) localStorage.setItem(LEGACY_STORAGE_KEY, removeLegacyPasswords(legacy));

const backend = createBackend();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {backend ? (
      <App backend={backend} />
    ) : (
      <p className="container">This build has no Supabase settings. See apps/web/.env.example.</p>
    )}
  </StrictMode>,
);

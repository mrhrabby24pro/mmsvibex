import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import type { InitialPageState } from './types/video';

declare global {
  interface Window {
    __INITIAL_DATA__?: InitialPageState;
  }
}

const rootEl = document.getElementById('root')!;
const initialState = window.__INITIAL_DATA__;

if (rootEl.hasChildNodes()) {
  hydrateRoot(
    rootEl,
    <StrictMode>
      <App initialState={initialState} />
    </StrictMode>
  );
} else {
  createRoot(rootEl).render(
    <StrictMode>
      <App initialState={initialState} />
    </StrictMode>
  );
}

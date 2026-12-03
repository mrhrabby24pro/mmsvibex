import { StrictMode } from 'react';
import { renderToString } from 'react-dom/server';
import App from './App';
import type { InitialPageState } from './types/video';

export function render(initialState: InitialPageState): string {
  return renderToString(
    <StrictMode>
      <App initialState={initialState} />
    </StrictMode>
  );
}

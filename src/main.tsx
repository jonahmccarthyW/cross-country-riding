import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

// Two games, each at its own address: mancala.<anything> is mancala, the rest is the horse game.
// Only the one that's wanted is downloaded.
const mancala = location.hostname.startsWith('mancala.');
if (mancala) {
  document.title = 'Mancala';
  document.querySelector<HTMLLinkElement>('link[rel=icon]')!.href = '/mancala.svg';
}
const { App } = await (mancala ? import('./mancala/App') : import('./App'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

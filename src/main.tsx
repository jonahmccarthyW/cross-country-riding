import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

// Two games live here: mancala at /mancala, the horse game everywhere else. Only the one that's
// wanted is downloaded.
const mancala = /^\/mancala(\/|$)/i.test(location.pathname);
if (mancala) document.title = 'Mancala';
const { App } = await (mancala ? import('./mancala/App') : import('./App'));

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    {/* To the other game. A full page load, since each game is only downloaded when wanted. */}
    <a className="switch-game" href={mancala ? '/' : '/mancala'}>
      {mancala ? 'Horses' : 'Mancala'}
    </a>
  </StrictMode>,
);

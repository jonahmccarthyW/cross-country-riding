// Mancala, at /mancala: a menu, then a game on this phone or online.
import { useState } from 'react';
import { newGame, other, type Player } from '../../shared/mancala';
import { codeFromUrl } from '../net/roomCode';
import { JoinRow } from '../ui/JoinRow';
import { Board } from './Board';
import { Title } from './Title';
import { OnlineGame } from './OnlineGame';
import './mancala.css';

type Screen = { t: 'menu' } | { t: 'local' } | { t: 'online'; code: string | null };

export function App() {
  // A join link goes straight into that game.
  const [screen, setScreen] = useState<Screen>(() => {
    const code = codeFromUrl('/mancala');
    return code ? { t: 'online', code } : { t: 'menu' };
  });
  const [joinCode, setJoinCode] = useState('');
  const [message, setMessage] = useState('');

  const toMenu = (why = '') => {
    history.replaceState(null, '', '/mancala');
    setMessage(why);
    setScreen({ t: 'menu' });
  };

  if (screen.t === 'local') return <LocalGame onLeave={toMenu} />;
  if (screen.t === 'online') return <OnlineGame code={screen.code} onExit={toMenu} />;
  return (
    <div className="mancala menu">
      <Title />
      {message && <p className="notice">{message}</p>}
      <button className="big" onClick={() => setScreen({ t: 'local' })}>
        Play on this phone
      </button>
      <button className="secondary" onClick={() => setScreen({ t: 'online', code: null })}>
        New online game
      </button>
      <JoinRow joinCode={joinCode} onJoinCode={setJoinCode} onJoin={() => setScreen({ t: 'online', code: joinCode })} connecting={false} />
    </div>
  );
}

const NAMES: [string, string] = ['Player 1', 'Player 2'];

/** Two players sharing one phone. */
function LocalGame({ onLeave }: { onLeave: () => void }) {
  const [first, setFirst] = useState<Player>(0);
  const [game, setGame] = useState(() => newGame(0));
  const again = () => {
    setFirst(other(first));
    setGame(newGame(other(first)));
  };
  return (
    <Board
      game={game}
      names={NAMES}
      me={null}
      onPlay={(move) => setGame(move.after)}
      onLeave={onLeave}
      again={<button className="big" onClick={again}>Play again</button>}
    />
  );
}

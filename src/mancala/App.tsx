// Mancala, at /mancala: a menu, then a game on this phone or online.
import { useState } from 'react';
import { newGame, other, type Player } from '../../shared/mancala';
import { codeFromUrl } from '../net/roomCode';
import { JoinRow } from '../ui/JoinRow';
import { Board } from './Board';
import { Title } from './Title';
import { OnlineGame } from './OnlineGame';
import type { Level } from './solver';
import './mancala.css';

type Screen = { t: 'menu' } | { t: 'local' } | { t: 'levels' } | { t: 'computer'; level: Level } | { t: 'online'; code: string | null };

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

  if (screen.t === 'local') return <LocalGame names={NAMES} onLeave={toMenu} />;
  if (screen.t === 'computer') return <LocalGame names={['You', 'Computer']} computer={1} level={screen.level} onLeave={toMenu} />;
  if (screen.t === 'levels') {
    return (
      <div className="mancala menu">
        <Title />
        {LEVELS.map(([level, label]) => (
          <button key={level} className="big" onClick={() => setScreen({ t: 'computer', level })}>
            {label}
          </button>
        ))}
        <button className="secondary" onClick={() => toMenu()}>
          Back
        </button>
      </div>
    );
  }
  if (screen.t === 'online') return <OnlineGame code={screen.code} onExit={toMenu} />;
  return (
    <div className="mancala menu">
      <Title />
      {message && <p className="notice">{message}</p>}
      <button className="big" onClick={() => setScreen({ t: 'local' })}>
        Play on this phone
      </button>
      <button className="big" onClick={() => setScreen({ t: 'levels' })}>
        Play the computer
      </button>
      <button className="secondary" onClick={() => setScreen({ t: 'online', code: null })}>
        New online game
      </button>
      <JoinRow joinCode={joinCode} onJoinCode={setJoinCode} onJoin={() => setScreen({ t: 'online', code: joinCode })} connecting={false} />
    </div>
  );
}

const NAMES: [string, string] = ['Player 1', 'Player 2'];
const LEVELS: [Level, string][] = [
  ['worst', 'Worst moves'],
  ['good', 'Good'],
  ['perfect', 'Perfect'],
];

/** Two players sharing one phone, or one against the computer. Whoever went second goes first next time. */
function LocalGame({ names, computer, level, onLeave }: { names: [string, string]; computer?: Player; level?: Level; onLeave: () => void }) {
  const [first, setFirst] = useState<Player>(0);
  const [game, setGame] = useState(() => newGame(0));
  const again = () => {
    setFirst(other(first));
    setGame(newGame(other(first)));
  };
  return (
    <Board
      game={game}
      names={names}
      me={computer === undefined ? null : other(computer)}
      hints
      computer={computer}
      level={level}
      onPlay={(move) => setGame(move.after)}
      onLeave={onLeave}
      again={<button className="big" onClick={again}>Play again</button>}
    />
  );
}

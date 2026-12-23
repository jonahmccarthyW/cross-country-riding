// The board. Tap a pit to see where its last stone lands, tap it again to play. With a mouse, pointing
// shows it and a click plays.
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { isPitOf, storeOf, traceMove, winner, type Board as Stones, type Game, type Move, type Player } from '../../shared/mancala';

/** Time between stones (ms), and the most a whole move may take. */
const DROP_MS = 170;
const MOVE_MS = 1800;
/** Stones it takes to be sure of winning: more than half of the 48. */
const TO_WIN = 25;
const MARBLES = ['red', 'blue', 'green', 'gold', 'violet', 'teal'];

/** Where the k-th marble lies, from the middle of its pit or store (−1..1). It stays put as more arrive. */
function lie(k: number, spot: number, store: boolean): CSSProperties {
  const angle = k * 2.4 + spot * 1.3;
  const r = store ? Math.sqrt((k * 0.618 + 0.3) % 1) : Math.min(1, 0.27 * Math.sqrt(k + 0.4));
  return { '--x': (Math.cos(angle) * r).toFixed(3), '--y': (Math.sin(angle) * r).toFixed(3) } as CSSProperties;
}

interface Shown {
  /** The game these stones are from. */
  game: Game;
  board: Stones;
  /** Where a stone has just dropped. */
  drop: number | null;
}

/** Plays each move out stone by stone. Until that's done, `game` here is still the one before. */
function usePlayback(game: Game): Shown {
  const [shown, setShown] = useState<Shown>({ game, board: game.board, drop: null });
  const before = useRef(game);
  useEffect(() => {
    const from = before.current;
    before.current = game;
    if (from === game) return;
    const done = { game, board: game.board, drop: null };
    const move = game.last && game.moves === from.moves + 1 ? traceMove(from, game.last.pit) : null;
    if (!move) {
      setShown(done);
      return;
    }
    const gap = Math.min(DROP_MS, MOVE_MS / move.path.length);
    const board = [...from.board];
    board[game.last!.pit] = 0;
    setShown({ game: from, board: [...board], drop: null });
    let i = 0;
    let timer = setTimeout(function next() {
      if (i === move.path.length) {
        setShown(done);
        return;
      }
      board[move.path[i]] += 1;
      setShown({ game: from, board: [...board], drop: move.path[i] });
      i += 1;
      timer = setTimeout(next, i === move.path.length ? 350 : gap);
    }, gap);
    return () => clearTimeout(timer);
  }, [game]);
  return shown;
}

/** What a move would do, in a few words. */
function outcome(move: Move): string {
  if (move.result === 'again') return 'You go again';
  if (move.result === 'capture') return `You capture ${move.captured}`;
  return 'Turn ends here';
}

export function Board(props: {
  game: Game;
  names: [string, string];
  /** Online: which player I am. Null when both play here. */
  me: Player | null;
  onPlay: (move: Move, pit: number) => void;
  onLeave: () => void;
  /** What to offer once the game is over. */
  again: ReactNode;
  /** Something that matters more than whose turn it is (the other player has gone...). */
  alert?: string;
}) {
  const { game, names, me } = props;
  const shown = usePlayback(game);
  const [picked, setPicked] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const playing = shown.game !== game; // stones still dropping
  const canPlay = !playing && !game.over && !props.alert && (me === null || me === game.turn);
  const move = canPlay && picked !== null ? traceMove(game, picked) : null;

  const press = (pit: number) => {
    const chosen = canPlay ? traceMove(game, pit) : null;
    if (!chosen) return;
    if (picked !== pit) {
      setPicked(pit);
      return;
    }
    setPicked(null);
    props.onPlay(chosen, pit);
  };

  const mover = shown.game.turn;
  const over = game.over && !playing;
  const won = winner(game.board);
  const result = won === null ? "It's a tie!" : me === null ? `${names[won]} wins!` : me === won ? 'You win!' : 'They win';
  const turn = me === null ? `${names[mover]}'s turn` : me === mover ? 'Your turn' : 'Their turn';

  const spot = (i: number) => {
    const store = i === storeOf(0) || i === storeOf(1);
    const owner: Player = i <= storeOf(0) ? 0 : 1;
    const n = shown.board[i];
    // Online, your own side is always in the same place: the left, or the bottom.
    const place = me === 1 ? (i + 7) % 14 : i;
    const classes = ['spot', `p${owner}`, store && 'store', shown.drop === i && 'drop', move?.end === i && 'end', move && picked === i && 'picked', !playing && !move && game.last?.end === i && 'last'];
    const usable = canPlay && isPitOf(game.turn, i) && n > 0;
    if (usable) classes.push('usable');
    const label = `${names[owner]}: ${store ? 'store' : `pit ${owner === 0 ? i + 1 : i - 6}`}, ${n} stones`;
    const inside = (
      <>
        {Array.from({ length: n }, (_, k) => (
          <i key={k} className={MARBLES[(k + i) % MARBLES.length]} style={lie(k, i, store)} />
        ))}
        {store ? (
          <span className="score">
            {names[owner]}
            <b>
              {n}/{TO_WIN}
            </b>
          </span>
        ) : (
          <b className="badge">{n}</b>
        )}
        {move?.end === i && <span className="end-tag">{move.result === 'again' ? 'Go again' : move.result === 'capture' ? `Capture ${move.captured}` : 'Ends here'}</span>}
      </>
    );
    const common = { className: classes.filter(Boolean).join(' '), style: { gridArea: `s${place}` }, 'aria-label': label };
    if (store) return <div key={i} role="img" {...common}>{inside}</div>;
    return (
      <button
        key={i}
        {...common}
        disabled={!usable}
        onClick={() => press(i)}
        onPointerEnter={(e) => e.pointerType === 'mouse' && setPicked(i)}
        onPointerLeave={(e) => e.pointerType === 'mouse' && setPicked(null)}
      >
        {inside}
      </button>
    );
  };

  return (
    <div className="mancala">
      <header>
        <button className="round" onClick={() => setMenu(true)} aria-label="Menu">
          <span className="bars" />
        </button>
        <div className={`turn p${mover}`} aria-live="polite">
          {props.alert ?? (move ? outcome(move) : over ? result : turn)}
          {move && <small>Tap again to play</small>}
        </div>
        <span className="title">Mancala</span>
      </header>
      <div className="table">
        <div className="board">{shown.board.map((_, i) => spot(i))}</div>
      </div>
      {(menu || over) && (
        <div className="cover">
          <div className="card">
            <h2>{over ? result : 'Mancala'}</h2>
            {over && (
              <p>
                {names[0]} {game.board[storeOf(0)]} – {game.board[storeOf(1)]} {names[1]}
              </p>
            )}
            {over ? (
              props.again
            ) : (
              <button className="big" onClick={() => setMenu(false)}>
                Keep playing
              </button>
            )}
            <button className="secondary" onClick={props.onLeave}>
              Leave game
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

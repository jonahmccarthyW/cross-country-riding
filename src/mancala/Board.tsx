// The board. Touching a pit shows where its last stone lands, sliding to another shows that one, and
// letting go plays it (or nothing, away from the pits). With a mouse, pointing shows it and a click plays.
import { useEffect, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { isPitOf, storeOf, traceMove, winner, type Game, type Move, type Player } from '../../shared/mancala';
import { Bead, BeadRow, LOOK_NAMES, LOOKS, savedLook, savedWood, WOODS, type Look, type Wood } from './Bead';
import { Hand } from './Hand';
import { HAND } from './piles';
import { bestMove, type Best, type Level } from './solver';
import { usePlayback } from './usePlayback';

/** Stones it takes to be sure of winning: more than half of the 48. */
const TO_WIN = 25;
const TOUCH = matchMedia('(hover: none)').matches;
/** How long a hint, and the computer, think. */
const HINT_MS = 700;
const COMPUTER_MS = 1200;
/** Perfect thinks longer, so it's certain sooner. */
const PERFECT_MS = 3000;
/** While you think, Perfect thinks too, in bursts this long (your move waits for the burst to end). */
const PONDER_MS = 250;

/** Where the k-th bead lies, from the middle of its pit or store (−1..1). It stays put as more arrive. */
function lie(k: number, spot: number, store: boolean): CSSProperties {
  const angle = k * 2.4 + spot * 1.3;
  // Seven cover the bottom of a pit; after that they pile up.
  const r = store ? Math.sqrt((k * 0.618 + 0.3) % 1) : 0.4 * Math.sqrt((k % 7) + 0.15);
  return { '--x': (Math.cos(angle) * r).toFixed(3), '--y': (Math.sin(angle) * r).toFixed(3) } as CSSProperties;
}

/** Beads showering down behind the result when someone here has won. */
function Shower({ look }: { look: Look }) {
  return (
    <div className="shower" aria-hidden>
      {Array.from({ length: 30 }, (_, k) => (
        <Bead key={k} id={k} look={look} style={{ left: `${(k * 61.8 + 4) % 100}%`, animationDelay: `${400 + ((k * 137) % 1100)}ms` }} />
      ))}
    </div>
  );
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
  /** Online: a move has been sent, and the server hasn't answered yet. */
  busy?: boolean;
  /** Offer hints (not online). */
  hints?: boolean;
  /** The player the computer plays, if it does, and how well. */
  computer?: Player;
  level?: Level;
}) {
  const { game, names, me } = props;
  const { shown, board, hand, speedUp } = usePlayback(game);
  const [picked, setPicked] = useState<number | null>(null);
  const [menu, setMenu] = useState(false);
  const [look, setLook] = useState(savedLook.load);
  const [choosing, setChoosing] = useState(false);
  const chooseLook = (to: Look) => {
    savedLook.save(to);
    setLook(to);
  };
  const [wood, setWood] = useState(savedWood.load);
  const chooseWood = (to: Wood) => {
    savedWood.save(to);
    setWood(to);
  };
  const playing = shown.game !== game; // marbles still moving
  const canPlay = !playing && !game.over && !props.alert && !props.busy && (me === null || me === game.turn);
  const move = canPlay && picked !== null ? traceMove(game, picked) : null;

  // A hint is for one position: it goes once a move is played.
  const [hint, setHint] = useState<{ game: Game; best: Best | null } | null>(null);
  const shownHint = hint?.game === game ? hint : null;
  const askHint = () => {
    setHint({ game, best: null });
    void bestMove(game, HINT_MS).then((best) => setHint((h) => (h?.game === game ? { game, best } : h)));
  };
  const ringed = canPlay ? shownHint?.best?.pit : undefined;

  // The computer's turn: think, then play once the last move has played out.
  const computerTurn = props.computer === game.turn && !game.over && !playing;
  useEffect(() => {
    if (!computerTurn) return;
    let on = true;
    const thinking = Promise.all([bestMove(game, (props.level ?? 'perfect') === 'perfect' ? PERFECT_MS : COMPUTER_MS, props.level), new Promise((r) => setTimeout(r, 500))]);
    void thinking.then(([best]) => {
      const chosen = on && traceMove(game, best.pit);
      if (chosen) props.onPlay(chosen, best.pit);
    });
    return () => {
      on = false;
    };
  }, [computerTurn, game]);

  // Perfect also thinks on your turn: what it works out is kept for its own turn.
  const pondering = props.computer !== undefined && (props.level ?? 'perfect') === 'perfect' && game.turn !== props.computer && !game.over;
  useEffect(() => {
    if (!pondering) return;
    let on = true;
    const think = () => void bestMove(game, PONDER_MS).then((best) => on && !best.perfect && think());
    think();
    return () => {
      on = false;
    };
  }, [pondering, game]);

  const usable = (i: number) => canPlay && isPitOf(game.turn, i) && game.board[i] > 0;
  const play = (pit: number) => {
    setPicked(null);
    const chosen = traceMove(game, pit);
    if (chosen) props.onPlay(chosen, pit);
  };
  /** The playable pit under a finger or the mouse. A finger's events all go to where it first touched. */
  const pitAt = (e: PointerEvent): number | null => {
    const pit = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-pit]')?.dataset.pit;
    return pit !== undefined && usable(Number(pit)) ? Number(pit) : null;
  };
  const point = (e: PointerEvent) => setPicked(pitAt(e));
  const letGo = (e: PointerEvent) => {
    const pit = pitAt(e);
    if (e.button === 0 && pit !== null && pit === picked) play(pit);
    else setPicked(null);
  };

  const mover = shown.game.turn;
  const over = game.over && !playing;
  const won = winner(game.board);
  const result = won === null ? "It's a tie!" : me === null ? `${names[won]} wins!` : me === won ? 'You win!' : 'They win';
  /** The last bead landed in the player's own store, so it's still their go. */
  const goAgain = !playing && !game.over && game.last?.end === storeOf(mover);
  const turn = goAgain
    ? me === null
      ? `${names[mover]} goes again`
      : me === mover
        ? 'You go again'
        : 'They go again'
    : me === null
      ? `${names[mover]}'s turn`
      : me === mover
        ? 'Your turn'
        : 'Their turn';
  const headline = props.alert ?? (move ? outcome(move) : over ? result : turn);
  /** Who wins if both play their best from here, by how much. */
  const forecast = (best: Best) => {
    const w = best.margin === 0 ? null : best.margin > 0 ? game.turn : game.turn === 0 ? 1 : 0;
    const by = Math.abs(best.margin);
    if (w === null) return 'Best play: a tie';
    return w === me ? `Best play: you win by ${by}` : `Best play: ${names[w]} wins by ${by}`;
  };

  const beads = (i: number, store: boolean) => shown.piles[i].map((id, k) => <Bead key={id} id={id} look={look} style={lie(k, i, store)} />);

  const spot = (i: number) => {
    const store = i === storeOf(0) || i === storeOf(1);
    const owner: Player = i <= storeOf(0) ? 0 : 1;
    const n = shown.piles[i].length;
    // Online, your own side is always in the same place: the left, or the bottom.
    const place = me === 1 ? (i + 7) % 14 : i;
    const classes = ['spot', `p${owner}`, store && 'store', shown.drop === i && 'drop', shown.act !== null && shown.hand === i && shown.act, move?.end === i && 'end', move && picked === i && 'picked', ringed === i && 'hint', !playing && !move && game.last?.end === i && 'last'];
    if (usable(i)) classes.push('usable');
    // The pits a move passes over light up one after another.
    const along = move ? move.path.indexOf(i) : -1;
    if (along >= 0) classes.push('path');
    const label = `${names[owner]}: ${store ? 'store' : `pit ${owner === 0 ? i + 1 : i - 6}`}, ${n} stones`;
    const inside = (
      <>
        {beads(i, store)}
        {store ? (
          <span className="score">
            {names[owner]}
            {/* A new element for each number, so it pops when it changes */}
            <b key={n}>
              {n}/{TO_WIN}
            </b>
          </span>
        ) : (
          <b key={n} className="badge">
            {n}
          </b>
        )}
        {shown.act === 'snatch' && shown.hand === i && <span className="end-tag">Yoink!</span>}
        {/* Hidden, not removed, while a move is shown: put back, it would play again */}
        {goAgain && storeOf(mover) === i && (
          <span className="end-tag passing" style={{ visibility: move ? 'hidden' : undefined }}>
            Go again!
          </span>
        )}
        {move?.end === i && <span className="end-tag">{move.result === 'again' ? 'Go again' : move.result === 'capture' ? `Capture ${move.captured}` : 'Ends here'}</span>}
      </>
    );
    const common = { className: classes.filter(Boolean).join(' '), style: { gridArea: `s${place}`, '--n': along >= 0 ? along : i % 7 } as CSSProperties, 'aria-label': label };
    if (store) return <div key={i} role="img" {...common}>{inside}</div>;
    return (
      <button
        key={i}
        {...common}
        data-pit={i}
        // Not `disabled`: a finger must be able to start on any pit and slide to another.
        aria-disabled={!usable(i)}
        tabIndex={usable(i) ? 0 : -1}
        // The keyboard only (no pointer, so no click count): once to show, again to play.
        onClick={(e) => e.detail === 0 && usable(i) && (picked === i ? play(i) : setPicked(i))}
      >
        {inside}
      </button>
    );
  };

  return (
    // Two people facing each other over one phone: the words and numbers turn to whoever's go it is.
    <div className={`mancala ${wood}${me === null && mover === 1 && !over ? ' flip' : ''}`}>
      <header>
        <button className="round" onClick={() => setMenu(true)} aria-label="Menu">
          <span className="bars" />
        </button>
        <div className={`turn p${mover}`} aria-live="polite">
          <span key={headline} className="headline">
            {headline}
          </span>
          {move ? <small>{TOUCH ? 'Let go to play' : 'Click to play'}</small> : canPlay && shownHint && <small>{shownHint.best ? forecast(shownHint.best) : 'Thinking…'}</small>}
        </div>
        <span className="title">Mancala</span>
        {props.hints && (
          <button className="round" onClick={askHint} disabled={!canPlay || !!shownHint} aria-label="Hint: the best move">
            <svg className="bulb" viewBox="0 0 24 24">
              <path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
              <path d="M9 18h6" />
              <path d="M10 22h4" />
            </svg>
          </button>
        )}
        <button className="round" onClick={() => setChoosing(true)} aria-label="Change the beads and board">
          <BeadRow look={look} count={1} />
        </button>
      </header>
      <div className="table" onPointerDown={speedUp}>
        <div className="board" ref={board} onPointerDown={point} onPointerMove={point} onPointerUp={letGo} onPointerCancel={() => setPicked(null)} onPointerLeave={() => setPicked(null)}>
          {game.board.map((_, i) => spot(i))}
          <div className="hand" ref={hand}>
            {beads(HAND, false)}
            <Hand />
          </div>
        </div>
      </div>
      {choosing && !over && (
        <div className="cover" onClick={(e) => e.target === e.currentTarget && setChoosing(false)}>
          <div className="card">
            <h2>Beads</h2>
            <div className="looks">
              {LOOKS.map((l) => (
                <button key={l} aria-pressed={l === look} onClick={() => chooseLook(l)}>
                  <BeadRow look={l} count={3} />
                  {LOOK_NAMES[l]}
                </button>
              ))}
            </div>
            <div className="looks woods">
              {WOODS.map((w) => (
                <button key={w} aria-pressed={w === wood} onClick={() => chooseWood(w)}>
                  {w} wood
                </button>
              ))}
            </div>
            <button className="big" onClick={() => setChoosing(false)}>
              Done
            </button>
          </div>
        </div>
      )}
      {(menu || over) && (
        <div className={over ? 'cover result' : 'cover'}>
          {over && won !== null && (me === null || me === won) && <Shower look={look} />}
          <div className="card">
            <h2>{over ? result : 'Mancala'}</h2>
            {over && (
              <div className="final">
                {([0, 1] as const).map((p) => (
                  <div key={p} className={`p${p}${won === p ? ' won' : ''}`}>
                    {names[p]} <b>{game.board[storeOf(p)]}</b>
                  </div>
                ))}
              </div>
            )}
            {over ? (
              props.again
            ) : (
              <button className="big" onClick={() => setMenu(false)}>
                Keep playing
              </button>
            )}
            <button className="secondary" onClick={() => props.onLeave()}>
              Leave game
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

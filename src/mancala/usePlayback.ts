// Plays each move out on the board, with the marbles flying from pit to pit.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Game } from '../../shared/mancala';
import { deal, stepsBetween, type Step } from './piles';

/** Time between marbles (ms), the most a whole sowing may take, and how long each is in the air. */
const DROP_MS = 200;
const SOW_MS = 2200;
const FLIGHT_MS = 420;
/** Between marbles that set off together, as in a capture. */
const STAGGER_MS = 35;

interface Shown extends Step {
  /** The game these marbles are from: the one before, until the move has played out. */
  game: Game;
}

const marbles = (board: HTMLElement) => board.querySelectorAll<HTMLElement>('[data-marble]');

/** In an arc from `dx`, `dy` away to where it now lies. */
function fly(marble: HTMLElement, dx: number, dy: number, delay: number) {
  const lift = marble.offsetWidth + Math.hypot(dx, dy) * 0.15;
  const frames = Array.from({ length: 13 }, (_, k) => {
    const t = k / 12;
    const up = 4 * t * (1 - t);
    return { transform: `translate(${dx * (1 - t)}px, ${dy * (1 - t) - lift * up}px) scale(${1 + 0.35 * up})`, zIndex: 4 };
  });
  marble.animate(frames, { duration: FLIGHT_MS, delay, easing: 'ease-in-out', fill: 'backwards' });
}

/** `board` goes on the element that holds the pits and stores. */
export function usePlayback(game: Game) {
  const [shown, setShown] = useState<Shown>(() => ({ game, piles: deal(game.board), drop: null }));
  const board = useRef<HTMLDivElement>(null);
  const previous = useRef(game);
  const piles = useRef(shown.piles);
  /** Where each marble was just before the step now being drawn. */
  const were = useRef(new Map<string, { spot: Element | null; at: DOMRect }>());

  useEffect(() => {
    const from = previous.current;
    previous.current = game;
    if (from === game) return;
    const steps = stepsBetween(piles.current, from, game);
    const sown = steps.filter((s) => s.drop !== null).length;
    const gap = Math.min(DROP_MS, SOW_MS / Math.max(1, sown));
    let timer: ReturnType<typeof setTimeout>;
    const play = (i: number) => {
      if (i === steps.length) {
        setShown({ game, piles: piles.current, drop: null });
        return;
      }
      for (const m of board.current ? marbles(board.current) : []) were.current.set(m.dataset.marble!, { spot: m.parentElement, at: m.getBoundingClientRect() });
      const step = steps[i];
      const moving = step.piles.reduce((n, pile, spot) => n + pile.filter((id) => !piles.current[spot].includes(id)).length, 0);
      piles.current = step.piles;
      setShown({ game: from, ...step });
      // The next marble sets off while this one is in the air; anything else waits for it to land.
      const sowing = steps[i + 1] !== undefined && steps[i + 1].drop !== null;
      timer = setTimeout(() => play(i + 1), sowing ? gap : FLIGHT_MS + moving * STAGGER_MS);
    };
    play(0);
    return () => clearTimeout(timer);
  }, [game]);

  useLayoutEffect(() => {
    let delay = 0;
    for (const m of board.current && were.current.size ? marbles(board.current) : []) {
      const was = were.current.get(m.dataset.marble!);
      if (!was || was.spot === m.parentElement) continue;
      const at = m.getBoundingClientRect();
      fly(m, was.at.left - at.left, was.at.top - at.top, delay);
      delay += STAGGER_MS;
    }
    were.current.clear();
  }, [shown]);

  return { shown, board };
}

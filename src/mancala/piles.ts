// Which bead is where as a move is played out. The rules only count stones; the screen keeps each
// bead's own number, so it stays the same colour as it moves.
import { opposite, storeOf, traceMove, type Board, type Game } from '../../shared/mancala';

/** The beads in each pit and store, then in the hand. The last to arrive is at the end. */
export type Piles = number[][];
/** Where the hand's beads are in `Piles`. */
export const HAND = 14;

/** How long (ms) the hand takes to reach in, and to go from one pit to the next. */
const REACH_MS = 380;
const NEXT_MS = 300;
/** Stealing: creeping up, waiting over the beads, and running off with them. */
const SNEAK_MS = 750;
const WAIT_MS = 450;
const DASH_MS = 240;
/** The most a whole sowing may take. */
const SOW_MS = 3200;
/** How long a bead takes to fly and settle, and the wait between beads that set off together. */
export const FLIGHT_MS = 400;
export const STAGGER_MS = 20;

export interface Step {
  piles: Piles;
  /** The pit or store the hand is over, or on its way to. Null when it's away. */
  hand: number | null;
  /** Where a bead has just been dropped. */
  drop: number | null;
  /** Stealing: creeping up on the other player's beads, then grabbing them. */
  act: 'sneak' | 'snatch' | null;
  /** How long it takes. */
  ms: number;
}

/** Moves as few beads as possible so that every pile is as big as `board` says, and the hand is empty. */
export function settle(piles: Piles, board: Board): Piles {
  const size = (i: number) => board[i] ?? 0;
  const next = piles.map((pile, i) => pile.slice(0, size(i)));
  const spare = piles.flatMap((pile, i) => pile.slice(size(i)));
  for (const [i, pile] of next.entries()) pile.push(...spare.splice(0, size(i) - pile.length));
  return next;
}

export function deal(board: Board): Piles {
  let id = 0;
  return [...board, 0].map((n) => Array.from({ length: n }, () => id++));
}

/** `n` of the beads from the end of one pile, onto another. */
function shift(piles: Piles, from: number, to: number, n = piles[from].length): Piles {
  const next = piles.map((pile) => [...pile]);
  next[to].push(...next[from].splice(next[from].length - n, n));
  return next;
}

/** The steps from one game to the next: the hand sows the beads and takes any capture, then the board is swept if it's over. */
export function stepsBetween(piles: Piles, from: Game, to: Game): Step[] {
  const together = (n: number) => FLIGHT_MS + n * STAGGER_MS;
  const move = to.last && to.moves === from.moves + 1 ? traceMove(from, to.last.pit) : null;
  if (!move) return [{ piles: settle(piles, to.board), hand: null, drop: null, act: null, ms: together(48) }];

  const pit = to.last!.pit;
  const store = storeOf(from.turn);
  let now = settle(piles, from.board);
  const steps: Step[] = [];
  const step = (hand: number | null, ms: number, { drop = null, act = null }: Partial<Step> = {}) => steps.push({ piles: now, hand, drop, act, ms });

  step(pit, REACH_MS);
  now = shift(now, pit, HAND);
  step(pit, together(move.path.length));
  const next = Math.min(NEXT_MS, SOW_MS / move.path.length);
  step(move.path[0], next);
  move.path.forEach((spot, k) => {
    now = shift(now, HAND, spot, 1);
    const last = k === move.path.length - 1;
    // It lets go and moves straight on to the next.
    step(last ? spot : move.path[k + 1], last ? FLIGHT_MS : next, { drop: spot });
  });
  if (move.result === 'capture') {
    const across = opposite(move.end);
    now = shift(now, move.end, HAND);
    step(across, SNEAK_MS, { act: 'sneak' });
    step(across, WAIT_MS, { act: 'sneak' });
    now = shift(now, across, HAND);
    step(across, together(move.captured) + 150, { act: 'snatch' });
    step(store, DASH_MS);
    now = shift(now, HAND, store);
    step(store, together(move.captured));
  }
  if (now.some((pile, i) => pile.length !== (to.board[i] ?? 0))) {
    now = settle(now, to.board);
    step(null, together(12));
  }
  return steps;
}

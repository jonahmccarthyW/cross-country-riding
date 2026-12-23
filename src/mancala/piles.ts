// Which marble is where. The rules only count stones; the screen keeps each marble's own number, so
// it stays the same colour as it moves.
import { opposite, storeOf, traceMove, type Board, type Game } from '../../shared/mancala';

/** The marbles in each pit and store, the last to arrive at the end. */
export type Piles = number[][];

export interface Step {
  piles: Piles;
  /** Where a marble has just been dropped. */
  drop: number | null;
}

/** Moves as few marbles as possible so that every pile is as big as `board` says. */
export function settle(piles: Piles, board: Board): Piles {
  const next = piles.map((pile, i) => pile.slice(0, board[i]));
  const spare = piles.flatMap((pile, i) => pile.slice(board[i]));
  for (const [i, pile] of next.entries()) pile.push(...spare.splice(0, board[i] - pile.length));
  return next;
}

export function deal(board: Board): Piles {
  let id = 0;
  return board.map((n) => Array.from({ length: n }, () => id++));
}

/** The steps from one game to the next: each marble sown, then any capture, then the sweep at the end. */
export function stepsBetween(piles: Piles, from: Game, to: Game): Step[] {
  const move = to.last && to.moves === from.moves + 1 ? traceMove(from, to.last.pit) : null;
  if (!move) return [{ piles: settle(piles, to.board), drop: null }];

  const steps: Step[] = [];
  let now = settle(piles, from.board);
  const hand = now[to.last!.pit];
  now[to.last!.pit] = [];
  move.path.forEach((spot, k) => {
    now = now.map((pile) => [...pile]);
    now[spot].push(hand[hand.length - 1 - k]);
    // The marbles still to be sown wait in their pit.
    const waiting = hand.slice(0, hand.length - 1 - k);
    steps.push({ piles: now.map((pile, i) => (i === to.last!.pit ? [...waiting, ...pile] : pile)), drop: spot });
  });
  if (move.result === 'capture') {
    const across = opposite(move.end);
    now = now.map((pile, i) => (i === move.end || i === across ? [] : i === storeOf(from.turn) ? [...pile, ...now[move.end], ...now[across]] : pile));
    steps.push({ piles: now, drop: null });
  }
  if (now.some((pile, i) => pile.length !== to.board[i])) steps.push({ piles: settle(now, to.board), drop: null });
  return steps;
}

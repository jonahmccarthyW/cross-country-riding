// The rules of mancala (Kalah: 6 pits a side, 4 stones a pit) and the messages of the online game.
// Used by the page and the server. No imports, so Node can run it with native type stripping.

export type Player = 0 | 1;

/** Pits on each side. */
export const PITS = 6;
const STONES_PER_PIT = 4;

/**
 * The board is 14 counts in sowing order: 0-5 are player 0's pits, 6 their store, 7-12 player 1's
 * pits, 13 their store. Pit i is opposite pit 12 - i.
 */
export type Board = readonly number[];
const SPOTS = 2 * (PITS + 1);

export interface Game {
  board: Board;
  /** Whose turn it is (nobody's once the game is over). */
  turn: Player;
  over: boolean;
  /** Moves played so far. */
  moves: number;
  /** The move that led here, or null at the start. */
  last: { pit: number; end: number } | null;
}

/** What playing a pit does: used both to show a move beforehand and to play it. */
export interface Move {
  /** Where each stone drops, in order. */
  path: number[];
  /** Where the last one drops. */
  end: number;
  /** 'again': in the player's own store. 'capture': in their own empty pit with stones opposite. */
  result: 'again' | 'capture' | 'end';
  /** Stones taken from the other player. */
  captured: number;
  /** The game once the move is done. */
  after: Game;
}

export function other(p: Player): Player {
  return p === 0 ? 1 : 0;
}

export function storeOf(p: Player): number {
  return p === 0 ? PITS : SPOTS - 1;
}

export function opposite(pit: number): number {
  return 2 * PITS - pit;
}

/** True for player p's own pits (not their store). */
export function isPitOf(p: Player, spot: number): boolean {
  return spot >= storeOf(p) - PITS && spot < storeOf(p);
}

export function newGame(first: Player): Game {
  const board = Array.from({ length: SPOTS }, (_, i) => (i === storeOf(0) || i === storeOf(1) ? 0 : STONES_PER_PIT));
  return { board, turn: first, over: false, moves: 0, last: null };
}

/** Where a move by the player whose turn it is ends and what happens, or null if it isn't allowed. */
export function traceMove(game: Game, pit: number): Move | null {
  const me = game.turn;
  if (game.over || !Number.isInteger(pit) || !isPitOf(me, pit) || game.board[pit] === 0) return null;

  const board = [...game.board];
  const path: number[] = [];
  let end = pit;
  let stones = board[pit];
  board[pit] = 0;
  while (stones > 0) {
    end = (end + 1) % SPOTS;
    if (end === storeOf(other(me))) continue;
    board[end] += 1;
    stones -= 1;
    path.push(end);
  }

  let result: Move['result'] = 'end';
  let captured = 0;
  if (end === storeOf(me)) {
    result = 'again';
  } else if (isPitOf(me, end) && board[end] === 1 && board[opposite(end)] > 0) {
    result = 'capture';
    captured = board[opposite(end)];
    board[storeOf(me)] += captured + 1;
    board[end] = board[opposite(end)] = 0;
  }

  // One side empty: what's left goes to the store of the player whose side it's on.
  const left = (p: Player) => board.reduce((sum, n, i) => (isPitOf(p, i) ? sum + n : sum), 0);
  const rest = [left(0), left(1)];
  const over = rest[0] === 0 || rest[1] === 0;
  if (over) {
    for (let i = 0; i < SPOTS; i++) if (isPitOf(0, i) || isPitOf(1, i)) board[i] = 0;
    board[storeOf(0)] += rest[0];
    board[storeOf(1)] += rest[1];
  }

  const turn = result === 'again' ? me : other(me);
  return { path, end, result, captured, after: { board, turn, over, moves: game.moves + 1, last: { pit, end } } };
}

/** Who has most stones, or null for a tie. */
export function winner(board: Board): Player | null {
  const diff = board[storeOf(0)] - board[storeOf(1)];
  return diff === 0 ? null : diff > 0 ? 0 : 1;
}

// ---------- Online ----------

export const MANCALA_WS_PATH = '/ws/mancala';

/** How long a player who left can come back to the same game. */
export const REJOIN_MS = 2 * 60 * 1000;

export type MancalaClientMsg =
  | { t: 'create' }
  /** With a token from an earlier 'seat' message: back into that seat. */
  | { t: 'join'; code: string; token?: string }
  | { t: 'move'; pit: number }
  /** Game over: I'd like another. It starts once both have said so. */
  | { t: 'rematch' }
  /** Leaving on purpose (closing the connection does the same, but keeps an empty game open a while). */
  | { t: 'leave' };

export type MancalaServerMsg =
  /** I have a seat. The token gets me back into it if I drop out. */
  | { t: 'seat'; code: string; you: Player; token: string }
  | {
      t: 'game';
      game: Game;
      /** 'none': nobody has joined yet. 'away': left, may come back. 'left': didn't come back in time. */
      opponent: 'none' | 'here' | 'away' | 'left';
      /** Who wants a rematch, by player. */
      rematch: [boolean, boolean];
    }
  /** Turned away, or the game was closed; the connection closes next. */
  | { t: 'error'; message: string };

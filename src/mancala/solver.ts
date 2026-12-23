// The best move, for hints and the computer player. Searches ahead (alpha-beta, a table of positions
// already seen, deeper each time round) in a worker, until time is up or every line reaches the end
// of the game: then the answer is perfect. Same rules as shared/mancala.ts.
import { storeOf, type Game } from '../../shared/mancala';

/** How the computer plays: the best move, the best it sees a few moves ahead, or its worst move. */
export type Level = 'perfect' | 'good' | 'worst';
/** How far ahead 'good' looks. */
const GOOD_DEPTH = 4;

export interface Best {
  pit: number;
  /** The final score gap for the player to move (above 0: they win), if both play their best. */
  margin: number;
  /** Searched to the end of every line: margin and pit are certain. */
  perfect: boolean;
}

// ---------- In the page ----------

let worker: Worker | null = null;
let asked = 0;
const answers = new Map<number, (best: Best) => void>();

/** The best move for whoever's turn it is, thinking for up to `ms`. */
export function bestMove(game: Game, ms: number, level: Level = 'perfect'): Promise<Best> {
  if (!worker) {
    worker = new Worker(new URL('./solver.worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent<{ id: number; best: Best }>) => {
      answers.get(e.data.id)?.(e.data.best);
      answers.delete(e.data.id);
    };
  }
  const id = ++asked;
  worker.postMessage({ id, board: game.board, turn: game.turn, ms, level });
  return new Promise((resolve) => answers.set(id, resolve));
}

// ---------- In the worker ----------

/** Table size: 2^21 positions, about 18 MB. */
const BITS = 21;
const MASK = (1 << BITS) - 1;
/** Stored as the depth of a position searched to the end of every line. */
const FULL = 127;
const EXACT = 1;
const LOWER = 2;
const UPPER = 3;
const INF = 100;
const STOP = new Error('time up');

let table: { check: Int32Array; value: Int8Array; depth: Int8Array; flag: Int8Array; move: Int8Array } | null = null;
/** Random numbers per pit and count (Zobrist hashing), two sets: one picks the slot, one checks it. */
const keys = [0, 1].map(() => Int32Array.from({ length: 14 * 49 + 1 }, () => (Math.random() * 2 ** 32) | 0));

let deadline = 0;
let nodes = 0;
/** Some line was stopped short by the depth limit. */
let cut = false;
// What the last sow did (globals, so sowing makes no objects).
let again = false;
let ended = false;
/** The position being solved, and its best pit so far. */
let root: Int8Array | null = null;
let rootPit = -1;

/** Plays `pit` for player `me` on `b` (changed in place). Returns my stones gained minus theirs. */
function sow(b: Int8Array, me: number, pit: number): number {
  const mine = me === 0 ? 6 : 13;
  const theirs = me === 0 ? 13 : 6;
  let n = b[pit];
  b[pit] = 0;
  let i = pit;
  let gain = 0;
  while (n > 0) {
    i = i === 13 ? 0 : i + 1;
    if (i === theirs) continue;
    b[i]++;
    n--;
    if (i === mine) gain++;
  }
  again = i === mine;
  if (!again && i >= mine - 6 && i < mine && b[i] === 1 && b[12 - i] > 0) {
    gain += b[12 - i] + 1;
    b[12 - i] = 0;
    b[i] = 0;
  }
  let s0 = 0;
  let s1 = 0;
  for (let k = 0; k < 6; k++) {
    s0 += b[k];
    s1 += b[k + 7];
  }
  ended = s0 === 0 || s1 === 0;
  if (ended) gain += me === 0 ? s0 - s1 : s1 - s0;
  return gain;
}

/** The pits `me` can play, the most promising first: `first`, then go-agains, then nearest the store. */
function moves(b: Int8Array, me: number, first: number): number[] {
  const mine = me === 0 ? 6 : 13;
  const list: number[] = [];
  let agains = 0;
  for (let p = mine - 1; p >= mine - 6; p--) {
    if (b[p] === 0 || p === first) continue;
    if (b[p] === mine - p) list.splice(agains++, 0, p);
    else list.push(p);
  }
  if (first >= 0 && b[first] > 0) list.unshift(first);
  return list;
}

/** Stones `me` gains from here on minus the other player's, looking `depth` moves ahead. */
function search(b: Int8Array, me: number, depth: number, alpha: number, beta: number): number {
  if ((++nodes & 4095) === 0 && performance.now() > deadline) throw STOP;
  const t = table!;
  let h1 = me;
  let h2 = me;
  for (let p = 0; p < 13; p++) {
    if (p === 6) continue;
    h1 ^= keys[0][p * 49 + b[p]];
    h2 ^= keys[1][p * 49 + b[p]];
  }
  const slot = h1 & MASK;
  let first = -1;
  if (t.check[slot] === h2 && t.flag[slot] !== 0) {
    first = t.move[slot];
    if (t.depth[slot] >= depth) {
      const v = t.value[slot];
      const f = t.flag[slot];
      if (f === EXACT || (f === LOWER && v >= beta) || (f === UPPER && v <= alpha)) {
        if (t.depth[slot] !== FULL) cut = true;
        if (b === root) rootPit = first;
        return v;
      }
    }
  }
  if (depth === 0) {
    cut = true;
    return 0;
  }

  const outer = cut;
  cut = false;
  const start = alpha;
  let best = -INF;
  let bestPit = -1;
  for (const p of moves(b, me, first)) {
    const c = b.slice();
    const gain = sow(c, me, p);
    const v = ended ? gain : again ? gain + search(c, me, depth - 1, alpha - gain, beta - gain) : gain - search(c, 1 - me, depth - 1, gain - beta, gain - alpha);
    if (v > best) {
      best = v;
      bestPit = p;
    }
    if (v > alpha) alpha = v;
    if (alpha >= beta) break;
  }
  const short = cut;
  cut = outer || short;

  t.check[slot] = h2;
  t.value[slot] = best;
  t.depth[slot] = short ? depth : FULL;
  t.flag[slot] = best <= start ? UPPER : best >= beta ? LOWER : EXACT;
  t.move[slot] = bestPit;
  if (b === root) rootPit = bestPit;
  return best;
}

/** The search itself, run in the worker. */
export function solve(board: readonly number[], turn: number, ms: number, level: Level = 'perfect'): Best {
  return level === 'perfect' ? perfect(board, turn, ms) : weaker(board, turn, ms, level);
}

/**
 * Each move scored on its own (no move cut short by a better one), deeper until time is up. 'good':
 * the best it sees GOOD_DEPTH moves ahead. 'worst': the worst move, if you then play perfectly.
 */
function weaker(board: readonly number[], turn: number, ms: number, level: Level): Best {
  newTable();
  const b = Int8Array.from(board);
  deadline = performance.now() + ms;
  const pits = moves(b, turn, -1);
  let scores = pits.map(() => 0);
  const most = level === 'good' ? GOOD_DEPTH : FULL - 1;
  for (let depth = 1; depth <= most; depth++) {
    try {
      cut = false;
      scores = pits.map((p) => {
        const c = b.slice();
        const gain = sow(c, turn, p);
        return ended ? gain : again ? gain + search(c, turn, depth - 1, -INF, INF) : gain - search(c, 1 - turn, depth - 1, -INF, INF);
      });
      if (!cut) break;
    } catch (e) {
      if (e !== STOP) throw e;
      break;
    }
  }
  const pick = level === 'worst' ? Math.min(...scores) : Math.max(...scores);
  const i = scores.indexOf(pick);
  return { pit: pits[i], margin: b[storeOf(turn as 0 | 1)] - b[storeOf(turn === 0 ? 1 : 0)] + pick, perfect: false };
}

function newTable() {
  table ??= { check: new Int32Array(MASK + 1), value: new Int8Array(MASK + 1), depth: new Int8Array(MASK + 1), flag: new Int8Array(MASK + 1), move: new Int8Array(MASK + 1) };
}

function perfect(board: readonly number[], turn: number, ms: number): Best {
  newTable();
  const b = Int8Array.from(board);
  const now = b[storeOf(turn as 0 | 1)] - b[storeOf(turn === 0 ? 1 : 0)];
  deadline = performance.now() + ms;
  root = b;
  let found: Best = { pit: moves(b, turn, -1)[0], margin: now, perfect: false };
  for (let depth = 1; depth < FULL; depth++) {
    try {
      cut = false;
      const v = search(b, turn, depth, -INF, INF);
      found = { pit: rootPit, margin: now + v, perfect: !cut };
      if (!cut) break;
    } catch (e) {
      if (e !== STOP) throw e;
      break;
    }
  }
  return found;
}

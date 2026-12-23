// Runs the mancala search off the page's thread, so the beads keep moving while it thinks.
import { solve, type Level } from './solver';

self.onmessage = (e: MessageEvent<{ id: number; board: number[]; turn: number; ms: number; level: Level }>) => {
  const { id, board, turn, ms, level } = e.data;
  self.postMessage({ id, best: solve(board, turn, ms, level) });
};

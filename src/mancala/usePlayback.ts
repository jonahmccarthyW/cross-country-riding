// Plays each move out on the board: the hand goes from pit to pit, and beads fly in and out of it.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { Game, Player } from '../../shared/mancala';
import { deal, FLIGHT_MS, STAGGER_MS, stepsBetween, type Step } from './piles';

interface Shown extends Step {
  /** The game these beads are from: the one before, until the move has played out. */
  game: Game;
}

/** How long the hand takes to go away. */
const LEAVE_MS = 450;
/** How much faster the rest of a move goes once someone taps. */
const FAST = 4;

const beads = (board: HTMLElement) => board.querySelectorAll<HTMLElement>('[data-marble]');

/** In an arc from `dx`, `dy` away to where it now lies. */
function fly(bead: HTMLElement, dx: number, dy: number, delay: number, rate: number) {
  const lift = Math.hypot(dx, dy) * 0.2;
  const frames = Array.from({ length: 13 }, (_, k) => {
    const t = k / 12;
    const up = 4 * t * (1 - t);
    return { transform: `translate(${dx * (1 - t)}px, ${dy * (1 - t) - lift * up}px) scale(${1 + 0.25 * up})`, zIndex: 4 };
  });
  bead.animate(frames, { duration: FLIGHT_MS / rate, delay: delay / rate, easing: 'ease-in-out', fill: 'backwards' });
}

const middle = (el: HTMLElement) => ({ x: el.offsetLeft + el.offsetWidth / 2, y: el.offsetTop + el.offsetHeight / 2 });

/** Off the edge of the board on `player`'s side, and the way a hand reaching in from there points. */
function sideOf(board: HTMLElement, player: Player) {
  const w = board.offsetWidth;
  const h = board.offsetHeight;
  const own = middle(board.querySelector<HTMLElement>(`[data-pit="${player * 7}"]`)!);
  if (w > h) return own.y > h / 2 ? { x: w / 2, y: h * 1.5, turn: 0 } : { x: w / 2, y: -h * 0.5, turn: 180 };
  return own.x < w / 2 ? { x: -w * 0.5, y: h / 2, turn: 90 } : { x: w * 1.5, y: h / 2, turn: -90 };
}

/** `board` goes on the element that holds the pits and stores, `hand` on the hand inside it. */
export function usePlayback(game: Game) {
  const [shown, setShown] = useState<Shown>(() => ({ game, piles: deal(game.board), hand: null, drop: null, act: null, ms: 0 }));
  const board = useRef<HTMLDivElement>(null);
  const hand = useRef<HTMLDivElement>(null);
  const previous = useRef(game);
  const piles = useRef(shown.piles);
  /** Whose hand is over the board, if one is. */
  const reaching = useRef<Player | null>(null);
  /** 1, or FAST. */
  const rate = useRef(1);
  /** The step to come, and when. */
  const next = useRef<{ timer: ReturnType<typeof setTimeout>; due: number; go: () => void } | null>(null);
  /** Where each bead was just before the step now being drawn. */
  const were = useRef(new Map<string, { spot: Element | null; at: DOMRect }>());

  const wait = (go: () => void, ms: number) => {
    next.current = { timer: setTimeout(go, ms), due: performance.now() + ms, go };
  };

  /** Hurries what's moving now and the rest of the move. */
  const speedUp = () => {
    if (!next.current || rate.current === FAST) return;
    rate.current = FAST;
    clearTimeout(next.current.timer);
    wait(next.current.go, Math.max(0, next.current.due - performance.now()) / FAST);
    for (const a of board.current?.getAnimations({ subtree: true }) ?? []) a.playbackRate = FAST;
  };

  useEffect(() => {
    const from = previous.current;
    previous.current = game;
    if (from === game) return;
    const steps = stepsBetween(piles.current, from, game);
    rate.current = 1;
    const play = (i: number) => {
      next.current = null;
      if (i === steps.length) {
        setShown({ game, piles: piles.current, hand: null, drop: null, act: null, ms: LEAVE_MS });
        return;
      }
      for (const b of board.current ? beads(board.current) : []) were.current.set(b.dataset.marble!, { spot: b.parentElement, at: b.getBoundingClientRect() });
      piles.current = steps[i].piles;
      setShown({ game: from, ...steps[i] });
      wait(() => play(i + 1), steps[i].ms / rate.current);
    };
    play(0);
    return () => {
      if (next.current) clearTimeout(next.current.timer);
      next.current = null;
    };
  }, [game]);

  useLayoutEffect(() => {
    const b = board.current;
    const h = hand.current;
    if (!b || !h) return;

    h.dataset.act = shown.act ?? '';
    const player = shown.game.turn;
    if (shown.hand !== null) {
      if (reaching.current !== player) {
        // Starts from off the board, on that player's side.
        const side = sideOf(b, player);
        reaching.current = player;
        h.dataset.player = String(player);
        h.style.setProperty('--turn', `${side.turn}deg`);
        h.style.transition = 'none';
        h.style.transform = `translate(${side.x}px, ${side.y}px)`;
        h.getBoundingClientRect(); // so the browser takes that as the start
      }
      const to = middle(b.children[shown.hand] as HTMLElement);
      h.style.transition = `transform ${shown.ms / rate.current}ms ease-in-out, opacity 150ms`;
      h.style.transform = `translate(${to.x}px, ${to.y}px)`;
      h.style.opacity = '1';
    } else if (reaching.current !== null) {
      const side = sideOf(b, reaching.current);
      reaching.current = null;
      const ms = LEAVE_MS / rate.current;
      h.style.transition = `transform ${ms}ms ease-in, opacity ${ms / 3}ms ${(ms * 2) / 3}ms`;
      h.style.transform = `translate(${side.x}px, ${side.y}px)`;
      h.style.opacity = '0';
    }

    let delay = 0;
    for (const bead of were.current.size ? beads(b) : []) {
      const was = were.current.get(bead.dataset.marble!);
      if (!was || was.spot === bead.parentElement) continue;
      const at = bead.getBoundingClientRect();
      fly(bead, was.at.left - at.left, was.at.top - at.top, delay, rate.current);
      delay += STAGGER_MS;
    }
    were.current.clear();
  }, [shown]);

  return { shown, board, hand, speedUp };
}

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

/** For people who ask their device for less movement: beads still travel, but nothing bounces or ripples. */
const CALM = matchMedia('(prefers-reduced-motion: reduce)').matches;
/** How much of a flight is over when the bead first touches down. The rest is a small bounce. */
const TOUCHDOWN = 0.75;
/** Between beads as the board is first filled. */
const DEAL_MS = 14;

interface Flight {
  /** How far away it starts. */
  dx: number;
  dy: number;
  delay: number;
  rate: number;
  /** 'throw': in an arc. 'drop': straight down from above. 'deal': the same, but it isn't there until it falls. */
  how: 'throw' | 'drop' | 'deal';
  /** Whether it hits wood (and bounces), or is caught in the hand. */
  lands: boolean;
}

/** Flies a bead to where it now lies. */
function fly(bead: HTMLElement, { dx, dy, delay, rate, how, lands }: Flight) {
  const lift = Math.max(Math.hypot(dx, dy) * 0.2, bead.offsetWidth * 0.6);
  const air = lands ? TOUCHDOWN : 1;
  const count = 20;
  const frames = Array.from({ length: count + 1 }, (_, k) => {
    const t = k / count;
    const p = Math.min(1, t / air);
    const bounce = Math.max(0, (t - air) / (1 - air || 1));
    const go = p * p * (3 - 2 * p);
    const height = how === 'throw' ? 4 * p * (1 - p) : 1 - p * p;
    const up = p < 1 ? height : CALM ? 0 : 0.64 * bounce * (1 - bounce);
    return {
      transform: `translate(${dx * (1 - go)}px, ${dy * (1 - go) - lift * up}px) scale(${1 + 0.3 * up})`,
      opacity: how === 'deal' && k === 0 ? 0 : 1,
      zIndex: 4,
    };
  });
  bead.animate(frames, { duration: FLIGHT_MS / rate, delay: delay / rate, fill: 'backwards' });
}

/** A bead touches down in `spot`: a ring spreads from it, and the beads already there (`resting`) are knocked. */
function knock(spot: Element, resting: HTMLElement[], delay: number, rate: number) {
  if (CALM) return;
  const at = (delay + FLIGHT_MS * TOUCHDOWN) / rate;
  spot.animate([{ opacity: 0.9, scale: 1 }, { opacity: 0, scale: 1.25 }], { duration: 420 / rate, delay: at, easing: 'ease-out', pseudoElement: '::after' });
  resting.forEach((bead, k) => {
    const far = bead.offsetWidth * 0.12;
    const nudged = `translate(${Math.cos(k * 2.4) * far}px, ${Math.sin(k * 2.4) * far}px)`;
    bead.animate([{ transform: 'none' }, { transform: nudged }, { transform: 'none' }], { duration: 200 / rate, delay: at, easing: 'ease-out' });
  });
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

  // The board fills up when it first appears.
  useLayoutEffect(() => {
    if (CALM || !board.current) return;
    beads(board.current).forEach((bead, k) => fly(bead, { dx: 0, dy: 0, delay: k * DEAL_MS, rate: 1, how: 'deal', lands: true }));
  }, []);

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

    // The fingers dip as they let go.
    if (shown.drop !== null && !CALM) h.querySelector('svg')!.animate([{ scale: 1 }, { scale: 0.92 }, { scale: 1 }], { duration: 220 / rate.current, easing: 'ease-out' });

    let delay = 0;
    /** Where beads land, and when the first of them does. */
    const landings = new Map<Element, number>();
    const resting: HTMLElement[] = [];
    for (const bead of were.current.size ? beads(b) : []) {
      const was = were.current.get(bead.dataset.marble!);
      const spot = bead.parentElement!;
      if (!was || was.spot === spot) {
        resting.push(bead);
        continue;
      }
      const at = bead.getBoundingClientRect();
      const lands = spot !== h;
      fly(bead, { dx: was.at.left - at.left, dy: was.at.top - at.top, delay, rate: rate.current, how: was.spot === h ? 'drop' : 'throw', lands });
      if (lands && !landings.has(spot)) landings.set(spot, delay);
      delay += STAGGER_MS;
    }
    for (const [spot, when] of landings) knock(spot, resting.filter((bead) => bead.parentElement === spot), when, rate.current);
    were.current.clear();
  }, [shown]);

  return { shown, board, hand, speedUp };
}

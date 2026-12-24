// Jousting: how a blow is judged and a bout is won. Used by the page and, for a joust between two
// players, by the server. No imports, so Node can run it with native type stripping.

export const PASSES = 3;
export const TOP_SPEED = 13.5; // m/s
/** Distance between the knights at the start of a pass (m). */
export const START_GAP = 150;
/** The furthest a lance's point can be held from the middle of the target, and with its sway (m). */
export const AIM_REACH = 0.75;
export const MAX_AIM = AIM_REACH + 0.5;
/** How firm a seat a player has. */
export const PLAYER_SEAT = 0.06;

export type Zone = 'helm' | 'shield' | 'body' | 'miss';
export const ZONE_POINTS: Record<Zone, number> = { helm: 3, shield: 2, body: 1, miss: 0 };

/** The target, as the other knight sees it: metres right of and above the middle of the chest. The shield is on the right. */
export const TARGET = {
  helm: { x: 0, y: 0.45, r: 0.16 },
  shield: { x: 0.17, y: 0.05, w: 0.2, h: 0.25 },
  body: { w: 0.25, top: 0.34, bottom: -0.3 },
};

/** What a lance landing here strikes, and how squarely: 1 dead centre .. 0 at the edge. */
export function strike(x: number, y: number): { zone: Zone; square: number } {
  const h = Math.hypot(x - TARGET.helm.x, y - TARGET.helm.y) / TARGET.helm.r;
  if (h < 1) return { zone: 'helm', square: 1 - h };
  const s = Math.max(Math.abs(x - TARGET.shield.x) / TARGET.shield.w, Math.abs(y - TARGET.shield.y) / TARGET.shield.h);
  if (s < 1) return { zone: 'shield', square: 1 - s };
  if (Math.abs(x) < TARGET.body.w && y > TARGET.body.bottom && y < TARGET.body.top) return { zone: 'body', square: 0.5 };
  return { zone: 'miss', square: 0 };
}

export interface Blow {
  zone: Zone;
  /** The lance shattered: only then does it score. */
  broken: boolean;
  points: number;
  unhorsed: boolean;
}

/** One knight as the other player's game and the server need to know them. */
export interface Riding {
  /** Ridden this pass (m). */
  d: number;
  speed: number;
  /** Where the lance's point is on the target. */
  x: number;
  y: number;
  bracing: boolean;
}

const HARD: Record<Zone, number> = { helm: 1.08, shield: 1, body: 0.8, miss: 0 };

/** `by` strikes a knight with this seat. `chance`: 0..1, a little luck in who stays on. */
function land(by: Pick<Riding, 'x' | 'y' | 'speed'>, on: { seat: number; bracing: boolean }, chance: number): Blow {
  const { zone, square } = strike(by.x, by.y);
  const power = (by.speed / TOP_SPEED) * HARD[zone] * (0.72 + 0.28 * Math.min(1, square * 1.6));
  const broken = power > 0.42;
  const holds = 0.85 + on.seat + (on.bracing ? 0.22 : 0);
  return { zone, broken, points: broken ? ZONE_POINTS[zone] : 0, unhorsed: power * (0.92 + 0.16 * chance) > holds };
}

export interface Fighter {
  points: number;
  blow: Blow | null;
}

/** Both lances land: judge them and add up the points. `chance`: gives 0..1. */
export function exchange(a: { knight: Fighter; riding: Parameters<typeof land>[0]; seat: number; bracing: boolean }, b: typeof a, chance: () => number): void {
  for (const [by, on] of [[a, b], [b, a]]) {
    by.knight.blow = land(by.riding, on, chance());
    by.knight.points += by.knight.blow.points;
  }
}

/**
 * Did the first of these two win the bout after this pass? null: ride again. One down ends it. Both
 * down, or level after the last pass: they ride until it's settled.
 */
export function settle(pass: number, a: Fighter, b: Fighter): boolean | null {
  const aFell = !!b.blow?.unhorsed;
  const bFell = !!a.blow?.unhorsed;
  if (aFell !== bFell) return bFell;
  return pass >= PASSES && a.points !== b.points ? a.points > b.points : null;
}

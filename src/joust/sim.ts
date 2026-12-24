// The joust, with no graphics: two knights ride at each other down either side of a barrier and strike as
// they meet. Three passes to a bout; a fall ends it at once. Runs in fixed steps.
import { createRng, range, type Rng } from '../sim/rng';

export const STEP = 1 / 120;
/** Distance between the knights at the start of a pass, and as the lances land (m). */
export const START_GAP = 150;
export const CONTACT_GAP = 2.7;
export const PASSES = 3;

export const TOP_SPEED = 13.5; // m/s
const START_SPEED = 6; // without spurring
const SPUR_GOOD = 2.3;
const SPUR_POOR = 0.7;
/** One stride (s): spur as it comes round, give or take SPUR_WINDOW. */
export const BEAT = 0.62;
export const SPUR_WINDOW = 0.13;
/** The lance comes down between these gaps (m). */
const LOWER_FROM = 62;
const LOWER_TO = 30;
const AIM_SPEED = 0.75; // m/s across the target
const AIM_REACH = 0.75; // m from its middle
const BRACE_TIME = 0.95; // s it lasts; once a pass
const RIDE_ON = 4.2; // s after the blow before the next pass
const SALUTE = 3; // s before setting off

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

export interface Side {
  /** Ridden this pass (m). */
  d: number;
  speed: number;
  /** Where the lance is held, and where its point really is, swaying about that. */
  aimX: number;
  aimY: number;
  x: number;
  y: number;
  /** 0 upright .. 1 levelled. */
  lower: number;
  /** Unsteadiness from a badly timed spur; dies away. */
  jolt: number;
  /** Seconds of bracing left, and whether it's been used this pass. */
  brace: number;
  braced: boolean;
  /** How firm a seat this knight has (0 .. 0.15). */
  seat: number;
  sway: number;
  blow: Blow | null;
  points: number;
}

export type BoutPhase = 'salute' | 'charge' | 'past' | 'over';

export interface Bout {
  rng: Rng;
  /** The other knight's skill, 0..1. */
  skill: number;
  phase: BoutPhase;
  /** Seconds in this phase, and since this pass set off (the stride's beat). */
  t: number;
  pass: number;
  me: Side;
  foe: Side;
  /** Where the other knight means to strike, and how far out it'll be. */
  foeAim: { x: number; y: number };
  foeBeat: number;
  foeBraces: boolean;
  /** The last spur: good or poor, and when (s into the pass). */
  spur: { good: boolean; at: number } | null;
  /** Spurred already on this stride. */
  spurred: number;
  won: boolean | null;
}

export interface JoustInput {
  /** −1..1: right and up. */
  x: number;
  y: number;
  /** One press each; the sim clears them. */
  spur: boolean;
  brace: boolean;
}

export const createJoustInput = (): JoustInput => ({ x: 0, y: 0, spur: false, brace: false });

const createSide = (seat: number): Side => ({ d: 0, speed: 0, aimX: 0, aimY: 0, x: 0, y: 0, lower: 0, jolt: 0, brace: 0, braced: false, seat, sway: 0, blow: null, points: 0 });

export const gapOf = (b: Bout): number => START_GAP - b.me.d - b.foe.d;

/** Both back at their ends for the next pass. */
function lineUp(b: Bout): void {
  for (const s of [b.me, b.foe]) Object.assign(s, { ...createSide(s.seat), points: s.points, sway: b.rng() * 10 });
  // Your lance never starts where you want it.
  const a = range(b.rng, 0, Math.PI * 2);
  b.me.aimX = Math.cos(a) * 0.5;
  b.me.aimY = Math.sin(a) * 0.45;
  // The better they are, the likelier they go for the helm, and the nearer they get.
  const at = b.rng() < 0.15 + b.skill * 0.35 ? TARGET.helm : b.rng() < 0.75 ? TARGET.shield : { x: -0.08, y: 0 };
  const out = range(b.rng, 0, 0.42 - 0.36 * b.skill);
  const way = range(b.rng, 0, Math.PI * 2);
  b.foeAim = { x: at.x + Math.cos(way) * out, y: at.y + Math.sin(way) * out };
  b.foeBeat = 0;
  b.foeBraces = b.rng() < 0.15 + 0.65 * b.skill;
  b.spur = null;
  b.spurred = -1;
}

export function createBout(skill: number, seed: number): Bout {
  const b: Bout = {
    rng: createRng(seed),
    skill,
    phase: 'salute',
    t: 0,
    pass: 1,
    me: createSide(0.06),
    foe: createSide(0.12 * skill),
    foeAim: { x: 0, y: 0 },
    foeBeat: 0,
    foeBraces: false,
    spur: null,
    spurred: -1,
    won: null,
  };
  lineUp(b);
  return b;
}

/** Strides from the beat: 0 right on it. */
export const offBeat = (t: number): number => Math.abs(t / BEAT - Math.round(t / BEAT)) * BEAT;

function ride(s: Side, gap: number, dt: number): void {
  s.speed = s.speed < START_SPEED ? Math.min(START_SPEED, s.speed + 5 * dt) : Math.max(START_SPEED, s.speed - 0.45 * dt);
  s.d += s.speed * dt;
  s.lower = Math.min(1, Math.max(0, (LOWER_FROM - gap) / (LOWER_FROM - LOWER_TO)));
  s.brace = Math.max(0, s.brace - dt);
  s.jolt = Math.max(0, s.jolt - 0.9 * dt);
}

/** The point sways with the gait, more when jolted or braced. */
function swing(s: Side, steady: number, dt: number): void {
  s.sway += dt;
  const size = (0.035 + 0.05 * (s.speed / TOP_SPEED) + 0.14 * s.jolt) * (s.brace > 0 ? 1.7 : 1) * steady;
  s.x = s.aimX + size * (0.65 * Math.sin(s.sway * 2.3) + 0.35 * Math.sin(s.sway * 5.1));
  s.y = s.aimY + size * (0.6 * Math.sin(s.sway * 2.9 + 1) + 0.4 * Math.sin((s.sway / BEAT) * Math.PI * 2));
}

/** `again`: already spurred this stride, so it only shakes the lance. */
function kickOn(s: Side, good: boolean, again = false): void {
  if (!again) s.speed = Math.min(TOP_SPEED, s.speed + (good ? SPUR_GOOD : SPUR_POOR));
  if (!good) s.jolt = Math.min(1, s.jolt + 0.5);
}

const HARD: Record<Zone, number> = { helm: 1.08, shield: 1, body: 0.8, miss: 0 };

function land(rng: Rng, by: Side, on: Side): Blow {
  const { zone, square } = strike(by.x, by.y);
  const power = (by.speed / TOP_SPEED) * HARD[zone] * (0.72 + 0.28 * Math.min(1, square * 1.6));
  const broken = power > 0.42;
  const holds = 0.85 + on.seat + (on.brace > 0 ? 0.22 : 0);
  return { zone, broken, points: broken ? ZONE_POINTS[zone] : 0, unhorsed: power * range(rng, 0.92, 1.08) > holds };
}

export function step(b: Bout, input: JoustInput, dt: number): void {
  b.t += dt;
  const { me, foe } = b;
  if (b.phase === 'salute') {
    input.spur = input.brace = false;
    if (b.t < SALUTE) return;
    b.phase = 'charge';
    b.t = 0;
    return;
  }
  if (b.phase === 'charge') {
    const gap = gapOf(b);
    // You.
    if (input.spur) {
      const beat = Math.round(b.t / BEAT);
      const good = beat !== b.spurred && offBeat(b.t) < SPUR_WINDOW;
      kickOn(me, good, beat === b.spurred);
      b.spurred = beat;
      b.spur = { good, at: b.t };
    }
    if (input.brace && !me.braced) {
      me.braced = true;
      me.brace = BRACE_TIME;
    }
    input.spur = input.brace = false;
    const push = Math.max(1, Math.hypot(input.x, input.y));
    const hold = me.brace > 0 ? 0.35 : 1; // sat tight: the lance is slow to move
    me.aimX = Math.max(-AIM_REACH, Math.min(AIM_REACH, me.aimX + (input.x / push) * AIM_SPEED * hold * dt));
    me.aimY = Math.max(-AIM_REACH, Math.min(AIM_REACH, me.aimY + (input.y / push) * AIM_SPEED * hold * dt));
    ride(me, gap, dt);
    swing(me, 1, dt);
    // Them.
    if (Math.floor(b.t / BEAT) > b.foeBeat) {
      b.foeBeat = Math.floor(b.t / BEAT);
      const r = b.rng();
      if (r < 0.12 + 0.7 * b.skill) kickOn(foe, true);
      else if (r < 0.6) kickOn(foe, false);
    }
    if (b.foeBraces && !foe.braced && gap < (me.speed + foe.speed) * 0.5 + CONTACT_GAP) {
      foe.braced = true;
      foe.brace = BRACE_TIME;
    }
    foe.aimX = b.foeAim.x;
    foe.aimY = b.foeAim.y;
    ride(foe, gap, dt);
    swing(foe, 0.7 - 0.4 * b.skill, dt);
    if (gapOf(b) > CONTACT_GAP) return;
    me.blow = land(b.rng, me, foe);
    foe.blow = land(b.rng, foe, me);
    me.points += me.blow.points;
    foe.points += foe.blow.points;
    b.phase = 'past';
    b.t = 0;
    return;
  }
  // Pulling up, or done.
  for (const s of [me, foe]) {
    s.speed = Math.max(0, s.speed - 3.2 * dt);
    s.d += s.speed * dt;
    s.lower = Math.max(0, s.lower - 0.8 * dt);
    s.brace = 0;
  }
  if (b.phase === 'over' || b.t < RIDE_ON) return;
  const iFell = !!foe.blow?.unhorsed;
  const theyFell = !!me.blow?.unhorsed;
  // One down ends it. Both down, or level after the last pass: ride again until it's settled.
  if (iFell !== theyFell) b.won = theyFell;
  else if (b.pass >= PASSES && me.points !== foe.points) b.won = me.points > foe.points;
  if (b.won !== null) {
    b.phase = 'over';
    return;
  }
  b.pass++;
  lineUp(b);
  b.phase = 'salute';
  b.t = 1; // a shorter wait than the first
}

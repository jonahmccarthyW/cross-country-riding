// Per-race online data that changes every frame: opponent snapshots, my own
// distance history (for the live time gap) and the state send timer.
// Plain mutable objects, never React state.
import type { HorseChoice } from '../../shared/horses';
import { type Kit, weaponIn, type WeaponId } from '../../shared/kit';
import { lookOf, type RiderChoice } from '../../shared/riders';
import type { CourseKind } from '../../shared/settings';
import type { CoopView } from '../coop/view';
import type { HorseRig } from '../game/Horse';
import type { Strike } from '../game/Weapon';
import type { Vector3 } from 'three';
import type { ClientMsg, PlayerInfo, Snapshot } from '../../shared/protocol';
import { groundY, type Course } from '../sim/course';
import { startSpot } from '../sim/race';

export const SEND_INTERVAL = 1 / 15; // s of race time between state messages
/**
 * Other horses are drawn where they were this long ago (s), in real time: enough to always have a
 * sample either side (one comes every 1/15 s, give or take network jitter), so they move smoothly.
 */
const INTERP_DELAY = 0.12;
const MAX_EXTRAPOLATE = 0.3;
/** How fast the clock offset follows a rider whose race clock runs slow (their game lagged), per sample. */
const OFFSET_CREEP = 0.03;

/** Local clock (s) for drawing other horses in real time. */
export function clock(): number {
  return performance.now() / 1000;
}

export interface Opponent {
  id: number;
  name: string;
  color: string;
  horse: HorseChoice;
  rider: RiderChoice;
  /** What they wear, and carry. */
  kit: Kit;
  /** None in a steeplechase. */
  weapon: WeaponId | null;
  strike: Strike | null;
  snaps: Snapshot[];
  /**
   * Local clock minus their race time, for the least-delayed sample (NaN before the first). Their
   * race clock and mine can drift apart (start a moment later, a lagging game runs its race clock
   * slow), so they're drawn by when their samples arrive, not by race time.
   */
  offset: number;
  /** Furthest-distance history (only grows), for the live gap. Riders can turn back. */
  progress: { rt: number; z: number }[];
  /** Local clock when this horse last kicked, and was last kicked (for its animation). */
  kickAt: number;
  hitAt: number;
  /** Local clock when they were last thrown off (for the fall), and the mode drawn last frame. */
  thrownAt: number;
  lastMode: number;
}

export interface OnlineSession {
  myId: number;
  opponents: Map<number, Opponent>;
  /** Everyone in the race, me too, as the server names them. */
  racers: PlayerInfo[];
  /** My own furthest-distance history (only grows). */
  mine: { rt: number; z: number }[];
  lastSent: number;
  /** Name of whoever kicked (or struck) me last. */
  kickedBy: string;
  /** Who is riding double with whom: passenger id → carrier id (from the server's mount messages). */
  doubles: Map<number, number>;
  /** Each player's horse as drawn (mine under myId), so a passenger can be sat on its back. */
  rigs: Map<number, HorseRig>;
  /** Ride Together: the stage as the server tells it. */
  coop: CoopView | null;
  send: (msg: ClientMsg) => void;
}

const SILKS = ['#3b7bd3', '#2fae5a', '#e08a1e', '#9b4fd1', '#e04f9a', '#1fb5b5', '#c9c42c'];

export function silksFor(id: number): string {
  return SILKS[id % SILKS.length];
}

export function createSession(myId: number, kind: CourseKind, racers: PlayerInfo[], send: OnlineSession['send'], coop: CoopView | null = null): OnlineSession {
  const session: OnlineSession = { myId, opponents: new Map(), racers: [], mine: [], lastSent: -Infinity, kickedBy: '', doubles: new Map(), rigs: new Map(), coop, send };
  for (const r of racers) addRider(session, kind, r);
  return session;
}

/** One more in this ride (or one who left, back again). */
export function addRider(session: OnlineSession, kind: CourseKind, r: PlayerInfo): void {
  session.racers = [...session.racers.filter((o) => o.id !== r.id), r];
  if (r.id === session.myId) return;
  session.opponents.set(r.id, {
    id: r.id,
    name: r.name,
    color: silksFor(r.id),
    horse: r.horse,
    rider: lookOf(r.rider),
    kit: r.kit,
    weapon: weaponIn(kind, r.kit),
    strike: null,
    snaps: [],
    offset: NaN,
    progress: [],
    kickAt: -Infinity,
    hitAt: -Infinity,
    thrownAt: -Infinity,
    lastMode: 0,
  });
}

/** Put everyone in their place on the start line, to be seen from the countdown on. Returns mine. */
export function lineUp(session: OnlineSession, course: Course): { x: number; z: number } {
  for (const r of session.racers) stand(session, course, r.id);
  return spotOf(session, course, session.myId);
}

const spotOf = (session: OnlineSession, course: Course, id: number) => startSpot(course, Math.max(0, session.racers.findIndex((r) => r.id === id)), Math.max(1, session.racers.length));

/** Stand this opponent on the start line, till they're heard from. */
export function stand(session: OnlineSession, course: Course, id: number): void {
  const { x, z } = spotOf(session, course, id);
  // Before the race's first moment, so whatever they send first comes after it.
  session.opponents.get(id)?.snaps.push({ rt: -1, x, y: groundY(course, x, z), z, h: 0, s: 0, p: 0 });
}

/** Samples kept per horse: a few seconds is plenty to draw from (the gap uses `progress`). */
const MAX_SNAPS = 90;

export function addSnapshot(o: Opponent, s: Snapshot, now = clock()): void {
  const last = o.snaps[o.snaps.length - 1];
  if (last && s.rt <= last.rt) return; // out of order
  o.snaps.push(s);
  if (o.snaps.length > MAX_SNAPS * 2) o.snaps.splice(0, o.snaps.length - MAX_SNAPS);
  pushProgress(o.progress, s.rt, s.z);
  // The quickest a sample has ever come is the true offset; slower ones are network delay. Creep
  // toward later samples, though, in case their race clock runs slow.
  const sample = now - s.rt;
  if (!(sample >= o.offset)) o.offset = sample;
  else o.offset += (sample - o.offset) * OFFSET_CREEP;
}

/** Record a new furthest distance (ignores going backwards). */
export function pushProgress(hist: { rt: number; z: number }[], rt: number, z: number): void {
  const last = hist[hist.length - 1];
  if (!last || z > last.z) hist.push({ rt, z });
}

/** Race time at which a history first reached distance z, or null if it hasn't yet. */
export function timeAtZ(hist: readonly { rt: number; z: number }[], z: number): number | null {
  const n = hist.length;
  if (n === 0 || hist[n - 1].z < z) return null;
  if (hist[0].z >= z) return hist[0].rt;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (hist[mid].z >= z) hi = mid;
    else lo = mid;
  }
  const a = hist[lo];
  const b = hist[hi];
  const f = b.z === a.z ? 0 : (z - a.z) / (b.z - a.z);
  return a.rt + (b.rt - a.rt) * f;
}

export interface Gap {
  /** Seconds; positive = behind. */
  seconds: number;
  name: string;
}

/**
 * Live time gap including penalties, so it matches the final ranking.
 * If anyone is ahead, the gap to the leader; if I'm leading, my lead over the nearest rival.
 */
export function liveGap(session: OnlineSession, myTime: number, myPenalty: number): Gap | null {
  let best: Gap | null = null;
  const mine = session.mine;
  if (mine.length === 0) return null;
  const myZ = mine[mine.length - 1].z; // furthest I've got

  for (const o of session.opponents.values()) {
    const last = o.snaps[o.snaps.length - 1];
    const theirZ = o.progress[o.progress.length - 1]?.z;
    if (!last || theirZ === undefined) continue;
    let raw: number;
    if (theirZ > myZ) {
      // They're further on: how long ago were they where I am now?
      const t = timeAtZ(o.progress, myZ);
      if (t === null) continue;
      raw = myTime - t;
    } else {
      // I'm further on: how long ago was I where they've got to?
      const t = timeAtZ(mine, theirZ);
      if (t === null) continue;
      raw = t - last.rt;
    }
    const seconds = raw + myPenalty - last.p;
    if (!best || seconds > best.seconds) best = { seconds, name: o.name };
  }
  return best;
}

export interface GhostPose {
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  vy: number;
  /** Mode (0 riding, 1 on foot, 2 riding double, 3 thrown), from the newer sample. */
  m: number;
  /** Riding double: on whose horse (−1 = unknown). */
  c: number;
  /** Their horse is waiting somewhere without them, and where. */
  waits: boolean;
  hx: number;
  hy: number;
  hz: number;
  hh: number;
}

/** Interpolated pose of an opponent now (local clock), slightly in the past for smoothness. */
export function ghostPose(o: Opponent, now: number, out: GhostPose): boolean {
  const snaps = o.snaps;
  const n = snaps.length;
  if (n === 0) return false;
  const t = now - o.offset - INTERP_DELAY; // their race time to draw

  let a = snaps[0];
  let b = snaps[0];
  if (t >= snaps[n - 1].rt) {
    a = snaps[Math.max(0, n - 2)];
    b = snaps[n - 1];
  } else {
    let i = n - 1;
    while (i > 0 && snaps[i - 1].rt > t) i--;
    a = snaps[Math.max(0, i - 1)];
    b = snaps[i];
  }

  out.m = b.m ?? 0;
  out.c = b.c ?? -1;
  out.waits = b.hx !== undefined;
  out.hx = b.hx ?? b.x;
  out.hy = b.hy ?? b.y;
  out.hz = b.hz ?? b.z;
  out.hh = b.hh ?? b.h;
  // A jump between modes (got off, thrown, back on at a checkpoint): don't slide between the two.
  const span = (a.m ?? 0) === out.m ? b.rt - a.rt : 0;
  if (span <= 0) {
    out.x = b.x;
    out.y = b.y;
    out.z = b.z;
    out.heading = b.h;
    out.speed = b.s;
    out.vy = 0;
    return true;
  }
  // f > 1 means extrapolating past the newest sample (capped).
  const f = Math.min((t - a.rt) / span, 1 + MAX_EXTRAPOLATE / span);
  out.x = a.x + (b.x - a.x) * f;
  out.z = a.z + (b.z - a.z) * f;
  out.y = a.y + (b.y - a.y) * Math.min(f, 1);
  // Shortest way round, so a ghost turning through ±180° doesn't spin.
  let dh = b.h - a.h;
  dh -= Math.PI * 2 * Math.round(dh / (Math.PI * 2));
  out.heading = a.h + dh * Math.min(f, 1);
  out.speed = b.s;
  out.vy = (b.y - a.y) / span;
  return true;
}

export function createGhostPose(): GhostPose {
  return { x: 0, y: 0, z: 0, heading: 0, speed: 0, vy: 0, m: 0, c: -1, waits: false, hx: 0, hy: 0, hz: 0, hh: 0 };
}

/** This player's horse, as somewhere to aim: the rider on it. */
export const aimAt = (s: OnlineSession, id: number) => (out: Vector3) => {
  const root = s.rigs.get(id)?.root;
  if (root) out.set(root.position.x, root.position.y + 2, root.position.z);
};

/** Local clock when this opponent was thrown off (noted when their mode turns to "thrown"). */
export function noteMode(o: Opponent, m: number, now: number): void {
  if (m === 3 && o.lastMode !== 3) o.thrownAt = now;
  o.lastMode = m;
}

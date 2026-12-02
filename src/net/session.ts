// Per-race online data that changes every frame: opponent snapshots, my own
// distance history (for the live time gap) and the state send timer.
// Plain mutable objects, never React state.
import type { HorseChoice } from '../../shared/horses';
import type { ClientMsg, PlayerInfo, Snapshot } from '../../shared/protocol';

export const SEND_INTERVAL = 1 / 15; // s of race time between state messages
const INTERP_DELAY = 0.15; // s ghosts are drawn behind the latest sample
const MAX_EXTRAPOLATE = 0.3;

export interface Opponent {
  id: number;
  name: string;
  color: string;
  horse: HorseChoice;
  snaps: Snapshot[];
  /** Furthest-distance history (only grows), for the live gap. Riders can turn back. */
  progress: { rt: number; z: number }[];
  /** View time this horse last kicked, and was last kicked (for its animation). */
  kickAt: number;
  hitAt: number;
}

export interface OnlineSession {
  myId: number;
  opponents: Map<number, Opponent>;
  /** My own furthest-distance history (only grows). */
  mine: { rt: number; z: number }[];
  lastSent: number;
  /** Clock ghosts are drawn at: race time, and keeps running after I finish. */
  viewTime: number;
  /** Name of whoever kicked me last. */
  kickedBy: string;
  send: (msg: ClientMsg) => void;
}

const SILKS = ['#3b7bd3', '#2fae5a', '#e08a1e', '#9b4fd1', '#e04f9a', '#1fb5b5', '#c9c42c'];

export function silksFor(id: number): string {
  return SILKS[id % SILKS.length];
}

export function createSession(myId: number, racers: PlayerInfo[], send: OnlineSession['send']): OnlineSession {
  const opponents = new Map<number, Opponent>();
  for (const r of racers) {
    if (r.id !== myId) opponents.set(r.id, { id: r.id, name: r.name, color: silksFor(r.id), horse: r.horse, snaps: [], progress: [], kickAt: -Infinity, hitAt: -Infinity });
  }
  return { myId, opponents, mine: [], lastSent: -Infinity, viewTime: 0, kickedBy: '', send };
}

export function addSnapshot(o: Opponent, s: Snapshot): void {
  const last = o.snaps[o.snaps.length - 1];
  if (last && s.rt <= last.rt) return; // out of order
  o.snaps.push(s);
  pushProgress(o.progress, s.rt, s.z);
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
}

/** Interpolated pose of an opponent at time t (slightly in the past for smoothness). */
export function ghostPose(o: Opponent, viewTime: number, out: GhostPose): boolean {
  const snaps = o.snaps;
  const n = snaps.length;
  if (n === 0) return false;
  const t = viewTime - INTERP_DELAY;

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

  const span = b.rt - a.rt;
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

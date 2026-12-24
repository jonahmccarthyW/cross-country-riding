// Spectators along the cross-country run-in, and people with signs all round every course. They watch
// the horses and cheer, jump out of the way of one coming at them, and walk back to their place when it
// has gone. They never block or slow you.
import { centerX, type Course } from '../../course';
import { inFinishArea, nearFence, RUN_IN } from '../../props';
import { range, type Rng } from '../../rng';
import { distTo, distToBody, headingTo, move, nearestHorse, separate, speedToward, travel, turnToward } from './behaviour';
import type { Animal, AnimalDef, AnimalWorld, SeenHorse, SpawnSpot } from './types';

const SPECTATORS = 80;
/** They get clear of a horse that would reach them within this long (s), or is this close (m). */
const WARNING = 1.7;
const TOO_CLOSE = 3;
/** Room they leave each side of a horse's path (m). */
const CLEAR = 2.8;
/** Sign holders stand their ground so you can read the sign: they only move for a horse about to hit them. */
const SIGN_WARNING = 0.7;
const SIGN_CLEAR = 1.4;
const RUN = 5.5;
const WALK = 1.4;
const CHEER_RANGE = 45;
/** Sign holders turn to you from further off, so you can read their sign. */
const SIGN_RANGE = 90;
const SIGN_EVERY = 45; // m

/** The odd one doesn't see you coming: at speed you knock them down, and they stay down. */
const OBLIVIOUS = 0.08;
const KNOCK_SPEED = 6; // m/s
/** Time they take to fall (s). */
export const FALL_TIME = 0.35;

/** Is this one of those? The same people every time on a course. */
const oblivious = (a: Animal, course: Course) => (a.id * 0.618 + course.seed * 0.367) % 1 < OBLIVIOUS;

/** Which way out of this horse's path: −1 or 1 across it, or 0 if they aren't in it. */
function wayOut(a: Animal, h: SeenHorse): number {
  const [warning, clear] = a.sign === undefined ? [WARNING, CLEAR] : [SIGN_WARNING, SIGN_CLEAR];
  const fx = Math.sin(h.heading);
  const fz = Math.cos(h.heading);
  const dx = a.x - h.x;
  const dz = a.z - h.z;
  const ahead = dx * fx + dz * fz;
  const across = dx * fz - dz * fx;
  if (Math.abs(across) > clear || ahead < -TOO_CLOSE || ahead > Math.max(TOO_CLOSE, h.speed * warning * a.nerve)) return 0;
  // To the side they're on already; right in the middle, each picks its own.
  if (Math.abs(across) < 0.2) return a.id % 2 ? 1 : -1;
  return Math.sign(across);
}

/** However late they were, a horse never goes through them. */
function squeezeOut(a: Animal, h: SeenHorse): void {
  const near = 0.9 - distToBody(a, h);
  if (near <= 0 || h.air > 1.8) return;
  const side = (a.x - h.x) * Math.cos(h.heading) - (a.z - h.z) * Math.sin(h.heading) >= 0 ? 1 : -1;
  a.x += Math.cos(h.heading) * side * near;
  a.z -= Math.sin(h.heading) * side * near;
}

function update(a: Animal, w: AnimalWorld, dt: number): void {
  a.timer -= dt;
  if (a.mode === 'dead') {
    speedToward(a, 0, 9, dt); // sliding to a stop
    if (a.speed !== 0) move(a, w, dt);
    return;
  }
  // Steeplechase: they're safe behind the rails.
  if (w.course.kind === 'xc') for (const h of w.horses) {
    if (h.down) continue;
    if (h.speed > KNOCK_SPEED && oblivious(a, w.course)) {
      if (distToBody(a, h) > 0.9 || h.air > 1.2) continue;
      a.mode = 'dead';
      a.timer = FALL_TIME;
      a.heading = h.heading + Math.PI; // facing the horse, thrown backwards
      a.speed = -h.speed * 0.4;
      return;
    }
    const way = wayOut(a, h);
    if (way !== 0) {
      a.mode = 'dodge';
      a.timer = 1.2; // keeps clear a moment longer
      a.goalX = a.x + Math.cos(h.heading) * way * 10;
      a.goalZ = a.z - Math.sin(h.heading) * way * 10;
      travel(a, w, headingTo(a, a.goalX, a.goalZ), { speed: RUN, turn: 14, accel: 22 }, dt);
      squeezeOut(a, h);
      return;
    }
  }
  const home = { x: a.homeX, z: a.homeZ };
  if (a.timer <= 0 && distTo(a, home) > 0.4) {
    a.mode = 'back';
    travel(a, w, headingTo(a, home.x, home.z), { speed: WALK, turn: 4, accel: 4 }, dt);
    separate(a, w, 0.7);
    return;
  }
  // Standing, turned to the nearest horse, or to the lane.
  speedToward(a, 0, 12, dt);
  if (a.speed > 0) move(a, w, dt);
  const i = nearestHorse(a, w, a.sign === undefined ? CHEER_RANGE : SIGN_RANGE);
  a.mode = i >= 0 ? 'cheer' : 'idle';
  const see = i >= 0 ? w.horses[i] : { x: centerX(w.course, a.z), z: a.z };
  turnToward(a, headingTo(a, see.x, see.z), 2, dt);
}

function spawn(course: Course, rng: Rng): SpawnSpot[] {
  const out: SpawnSpot[] = [];
  for (let k = 0; k < SPECTATORS / 2; k++) {
    const z = course.length - range(rng, 2, RUN_IN);
    const side = rng() < 0.5 ? -1 : 1;
    const x = centerX(course, z) + side * range(rng, 6.5, 10);
    if (inFinishArea(course, x, z) || nearFence(course, x, z, 2)) continue;
    out.push({ x, z, heading: Math.atan2(-side, 0), group: 0 });
  }
  return out;
}

/** People holding up signs, one every so often along the whole course, on either side. */
export function signHolders(course: Course, rng: Rng): (SpawnSpot & { type: string })[] {
  const out: (SpawnSpot & { type: string })[] = [];
  for (let at = 30; at < course.length - 5; at += SIGN_EVERY) {
    // A few tries at a clear spot; none, and this stretch goes without.
    for (let k = 0; k < 6; k++) {
      const z = Math.min(course.length - 3, at + range(rng, 0, SIGN_EVERY * 0.7));
      const side = rng() < 0.5 ? -1 : 1;
      // Beside the lane or the rails; along the run-in, behind the crowd.
      const near = z > course.length - RUN_IN - 5 ? (course.kind === 'xc' ? 10.6 : 8.7) : 6.8;
      const x = centerX(course, z) + side * (near + range(rng, 0, 1.2));
      if (inFinishArea(course, x, z) || nearFence(course, x, z, 3) || course.props.some((p) => distTo(p, { x, z }) < p.r + 1.2)) continue;
      out.push({ type: rng() < 0.5 ? 'man' : 'woman', x, z, heading: Math.atan2(-side, 0), group: 0, sign: out.length });
      break;
    }
  }
  return out;
}

const spectator = (id: string): AnimalDef => ({ id, radius: 0.3, solid: false, spawn, update });
export const man = spectator('man');
export const woman = spectator('woman');

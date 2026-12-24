// Fences: touching, hitting and missing them, and refusing one and circling back.
import { OBSTACLES, type SolidPart } from '../content/obstacles';
import { acrossFence, alongFence, centerX, type Course, type Obstacle } from '../course';
import { BODY_POINTS, wrapAngle } from '../math';
import { type Circle, GAITS, GRAVITY, HIT_SPEED_FACTOR, HORSE_HALF_WIDTH, type RaceState, STUMBLE_TIME } from './state';

export const PENALTY_MISSED = 10; // seconds for running past a fence outside its flags
/** Slower than this at a fence and the horse refuses it (m/s; trot is 4.5, canter 11). */
export const REFUSE_SPEED = 7;
const REFUSE_TIME = 0.45; // s the horse stands after a refusal, before circling back
// After a refusal the horse circles back by itself: turns away, goes back CIRCLE_BACK metres from the
// fence, turns again and comes back at it straight, at a canter. Then the rider has it again,
// or as soon as they steer once it's within CIRCLE_YOURS of facing the fence.
const CIRCLE_TURN = 3; // rad/s
export const CIRCLE_SPEED = 8; // m/s: a steady canter, so the loop fits between steeplechase rails
const CIRCLE_BACK = 14;
const CIRCLE_YOURS = 1.6; // radians: about a quarter turn
export const CANTER = GAITS.indexOf('canter');
/** Chest distance in front of the horse's middle (m): where it meets a fence it doesn't jump. */
export const CHEST = 1;
/** The body reaches this far sideways (and along, less than the chest) when checking fence ends (m). */
const SIDE_REACH = 0.4;
const END_REACH = 0.15;

export function hit(s: RaceState, i: number, part: number): void {
  if (i < 0 || s.hits[i] & part) return;
  s.hits[i] |= part;
  s.lastHitTime = s.time;
  s.speed *= HIT_SPEED_FACTOR; // no time penalty for a knock: just the stumble
  s.stumble = STUMBLE_TIME;
  s.landing = null; // this is the stumble: no second one on landing
  s.boost = 0;
}

/** Is this place between a fence's flags (or level with them)? */
export const between = (o: Obstacle, x: number, z: number): boolean => Math.abs(acrossFence(o, x, z)) <= o.width / 2;

/** At a route choice: is the horse between the flags of another way through? */
function throughOther(s: RaceState, o: Obstacle): boolean {
  if (o.group === undefined) return false;
  return s.course.obstacles.some((f) => f !== o && f.group === o.group && between(f, s.x, s.z));
}

/** Height a horse must clear over the solid part of a fence, and that part's z range. */
export function solidPart(o: Obstacle): SolidPart | null {
  const def = OBSTACLES[o.type];
  return def.solid ? def.solid(o) : null;
}

/**
 * Index of the fence whose solid part a body part at (x, z) touches below its top, or -1. The part
 * reaches `rx` sideways and `rz` along the course.
 */
export function solidAt(course: Course, x: number, z: number, y: number, rx = 0, rz = 0): number {
  const obstacles = course.obstacles;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const solid = solidPart(o);
    if (!solid || y >= solid.top || Math.abs(acrossFence(o, x, z)) > o.width / 2 + rx) continue;
    const along = alongFence(o, x, z);
    if (along >= solid.z0 - rz && along <= solid.z1 + rz) return i;
  }
  return -1;
}

/** Fences touched by the horse at (x, z) facing h: by its chest, or by its body circles. */
function fencesTouched(s: RaceState, x: number, z: number, h: number): { chest: number; body: number[] } {
  const course = s.course;
  const fx = Math.sin(h);
  const fz = Math.cos(h);
  const body: number[] = [];
  for (const b of BODY_POINTS) {
    const i = solidAt(course, x + fx * b, z + fz * b, s.y, SIDE_REACH, END_REACH);
    if (i >= 0 && !body.includes(i)) body.push(i);
  }
  return { chest: solidAt(course, x + fx * CHEST, z + fz * CHEST, s.y), body };
}

/**
 * Has the horse moved into a fence it wasn't touching before? Checks its chest (the point that meets
 * a fence head-on) and its body circles, so its sides and quarters can't go into a fence end either.
 * A fence it's already in (say after knocking it) doesn't stop it. Returns that fence and whether it
 * was the chest, or null.
 */
export function fenceContact(s: RaceState, x: number, z: number, h: number, px: number, pz: number, ph: number): { i: number; chest: boolean } | null {
  const now = fencesTouched(s, x, z, h);
  if (now.chest < 0 && now.body.length === 0) return null;
  const before = fencesTouched(s, px, pz, ph);
  const was = (i: number) => before.chest === i || before.body.includes(i);
  if (now.chest >= 0 && !was(now.chest)) return { i: now.chest, chest: true };
  for (const i of now.body) if (!was(i)) return { i, chest: false };
  return null;
}

// Timing a jump: at its highest right over the fence is perfect. Off by this many seconds is still perfect / good.
const PERFECT_WITHIN = 0.06;
const GOOD_WITHIN = 0.14;
const CLEAR_BY = 0.05; // m

/** Where along the course (z) the top of a jump over this fence should be, or null for things you ride through. */
function jumpPeak(o: Obstacle): number | null {
  const def = OBSTACLES[o.type];
  if (def.flagged === false) return null;
  const solid = solidPart(o);
  if (solid) return (solid.z0 + solid.z1) / 2;
  return def.inside?.ditch ? o.z + o.depth / 2 : o.z;
}

/** The horse has just taken off (s.vy): how well was that timed for the fence it will come to in the air? */
export function judgeJump(s: RaceState): void {
  s.landing = null;
  const rise = s.vy / GRAVITY; // s to the top of the jump
  for (const o of s.course.obstacles) {
    const peak = jumpPeak(o);
    const forward = s.speed * Math.cos(s.heading - o.turn);
    if (peak === null || forward <= 0 || !between(o, s.x, s.z)) continue;
    const off = (peak - alongFence(o, s.x, s.z)) / forward - rise; // + took off too early, − too late
    if (off < -rise || off > rise) continue; // behind, or out of reach of this jump
    const by = Math.abs(off);
    s.jumpTiming = by <= PERFECT_WITHIN ? 'perfect' : by <= GOOD_WITHIN ? 'good' : off > 0 ? 'early' : 'late';
    s.lastJumpTime = s.time;
    s.landing = s.jumpTiming === 'perfect' ? 'smooth' : s.jumpTiming === 'good' ? null : 'rough';
    const solid = solidPart(o);
    if (s.jumpTiming === 'perfect' && solid) {
      // A perfect jump always clears its fence: a bit more lift if the ground or its height needs it.
      const edge = (solid.z1 - solid.z0) / 2 / forward + PERFECT_WITHIN; // s from the top of the jump to its furthest edge
      const need = solid.top + CLEAR_BY + (GRAVITY / 2) * edge ** 2 - s.y;
      s.vy = Math.max(s.vy, Math.sqrt(2 * GRAVITY * Math.max(0, need)));
    }
    return;
  }
}

/** Index of a fence whose solid part starts within `reach` metres in front of the horse, or -1. */
export function fenceAhead(s: RaceState, reach: number): number {
  const obstacles = s.course.obstacles;
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    const solid = solidPart(o);
    if (!solid || Math.cos(s.heading - o.turn) <= 0 || !between(o, s.x, s.z)) continue;
    const d = solid.z0 - alongFence(o, s.x, s.z) - CHEST;
    if (d >= 0 && d <= reach) return i;
  }
  return -1;
}

/**
 * The horse stops in front of fence i, stands a moment, then circles back to come at it again.
 * There's no penalty: turning round costs time enough. It loops toward the middle of the course, so it has room to turn.
 */
export function refuse(s: RaceState, i: number, atSpeed: boolean): void {
  s.speed = 0;
  s.refusal = REFUSE_TIME;
  s.jumpBuffer = 0;
  if (atSpeed) s.lastRefusalTime = s.time;
  const course = s.course;
  const o = course.obstacles[i];
  // All measured across the fence. Turning left (heading up) swings the horse toward +. Loop toward the middle.
  const mid = acrossFence(o, centerX(course, o.z), o.z);
  const x = acrossFence(o, s.x, s.z);
  const dir = x > mid ? -1 : 1;
  // Come back on the same line, moved in if needed so the whole loop fits inside the rails / field.
  const half = course.halfWidth * Math.cos(o.turn) - HORSE_HALF_WIDTH - 0.2;
  const loop = (2 * CIRCLE_SPEED) / CIRCLE_TURN;
  const lo = mid - half + (dir < 0 ? loop : 0);
  const hi = mid + half - (dir > 0 ? loop : 0);
  const line = Math.min(Math.max(x, Math.min(lo, hi)), Math.max(lo, hi));
  s.circle = { fence: o, dir, phase: 0, turnAt: o.z - CIRCLE_BACK, line };
}

/** Turn the horse toward `target` in direction `dir` (never the short way back). True once it's there. */
function turnTo(s: RaceState, target: number, dir: number, dt: number): boolean {
  let left = wrapAngle(target - s.heading) * dir; // how far to go in direction dir, −π..π
  if (left < -0.01) left += Math.PI * 2;
  const stepAngle = CIRCLE_TURN * dt;
  if (left <= stepAngle) {
    s.heading = target;
    return true;
  }
  s.heading = wrapAngle(s.heading + dir * stepAngle);
  return false;
}

/** Circling back after a refusal: steer the horse round; hand it back at a canter, straight at the fence. */
export function steerCircle(s: RaceState, c: Circle, steering: boolean, dt: number): void {
  if (s.refusal > 0) return; // still standing
  const o = c.fence;
  const away = wrapAngle(o.turn + Math.PI);
  if (c.phase === 0) {
    if (turnTo(s, away, c.dir, dt)) c.phase = 1;
  } else if (c.phase === 1) {
    // Going back: line up so the turn back (radius speed / turn rate) ends on the line.
    const target = c.line + (c.dir * 2 * s.speed) / CIRCLE_TURN;
    s.heading = wrapAngle(away - Math.max(-0.5, Math.min(0.5, 0.5 * (target - acrossFence(o, s.x, s.z)))));
    if (alongFence(o, s.x, s.z) <= c.turnAt) c.phase = 2;
  } else if (turnTo(s, o.turn, c.dir, dt) || (steering && Math.abs(wrapAngle(o.turn - s.heading)) < CIRCLE_YOURS)) {
    s.circle = null;
    s.pace = Math.max(s.pace, CANTER);
  }
}

/** Ran past fence i outside its flags (and outside every other way through, at a route choice)? */
export function missedFence(s: RaceState, i: number, prevX: number, prevZ: number): void {
  const obstacles = s.course.obstacles;
  const o = obstacles[i];
  if (OBSTACLES[o.type].flagged === false || s.missed[i] || alongFence(o, prevX, prevZ) >= o.z || alongFence(o, s.x, s.z) < o.z || between(o, s.x, s.z) || throughOther(s, o)) return;
  s.missed[i] = true;
  s.lastMissTime = s.time;
  s.penalty += PENALTY_MISSED;
  if (o.group !== undefined) obstacles.forEach((f, k) => f.group === o.group && (s.missed[k] = true)); // one penalty per choice
}

// Off the horse: walking, riding double behind another player, getting off and on.
import type { Spot } from '../../../shared/protocol';
import { OBSTACLES } from '../content/obstacles';
import { PROPS } from '../content/props';
import { alongFence, centerX, groundHit, groundY } from '../course';
import { propsAt } from '../props';
import { stepAnimals, throwOff } from './animals';
import { between, missedFence, solidAt } from './fences';
import { wrapAngle } from '../math';
import { CLIFF_WARN, DROP_OFF, FOOT_RADIUS, FOOT_SPEED, type Gait, GRAVITY, passMarkers, type RaceInput, type RaceState, restHorse, SHOVE_DECAY } from './state';

const FOOT_ACCEL = 8;
const FOOT_TURN = 3; // rad/s
const FOOT_JUMP_VY = 4.3; // up about 0.6 m: logs, not hedges or tables
const FOOT_WADE = 2; // fastest through water on foot (m/s)
/** Slowest-moving enough to get off (m/s): a walk. */
const DISMOUNT_SPEED = 2.5;
/** How close (m) to a horse you must be to get on it. */
export const MOUNT_REACH = 2.6;
/** A horse going faster than this (m/s) can't be got onto (a trot is 4.5). */
export const MOUNT_MAX_SPEED = 5;
const FOOT_GAITS: Gait[] = ['halt', 'walk', 'trot'];

/** On foot: walk or run, hop small fences; big fences are walls. Missed fences still count. */
export function stepFoot(s: RaceState, input: RaceInput, dt: number): void {
  const course = s.course;
  restHorse(s, dt);
  s.patch = null;
  s.circle = null;
  s.stumble = s.refusal = s.spook = 0;
  if (input.faster) s.pace = Math.min(FOOT_SPEED.length - 1, s.pace + 1);
  if (input.slower) s.pace = Math.max(0, s.pace - 1);
  input.faster = input.slower = false;
  s.pace = Math.min(s.pace, FOOT_SPEED.length - 1);
  s.gait = FOOT_GAITS[s.pace];

  let target = FOOT_SPEED[s.pace];
  if (s.inWater) target = Math.min(target, FOOT_WADE);
  target = Math.min(target, s.propCap);
  if (s.speed < target) s.speed = Math.min(target, s.speed + FOOT_ACCEL * dt);
  else s.speed = Math.max(target, s.speed - FOOT_ACCEL * dt);

  const steer = Math.max(-1, Math.min(1, input.steer + (input.right ? 1 : 0) - (input.left ? 1 : 0)));
  s.heading = wrapAngle(s.heading - FOOT_TURN * steer * dt);
  if (input.jump && s.grounded) {
    s.vy = FOOT_JUMP_VY;
    s.grounded = false;
  }
  input.jump = false;
  s.jumpBuffer = 0;

  const prevX = s.x;
  const prevZ = s.z;
  s.x += (s.speed * Math.sin(s.heading) + s.shoveX) * dt;
  s.z += (s.speed * Math.cos(s.heading) + s.shoveZ) * dt;
  const decay = Math.exp(-SHOVE_DECAY * dt);
  s.shoveX *= decay;
  s.shoveZ *= decay;

  // Fences you can't get over block you (one you're already in, say after landing on it, doesn't).
  const fence = solidAt(course, s.x, s.z, s.y, FOOT_RADIUS, FOOT_RADIUS);
  if (fence >= 0 && solidAt(course, prevX, prevZ, s.y, FOOT_RADIUS, FOOT_RADIUS) !== fence) {
    s.x = prevX;
    s.z = prevZ;
  }

  // Trees and rocks: step round them. Bushes slow you.
  s.propCap = Infinity;
  for (const i of propsAt(course, s.x, s.z)) {
    const p = course.props[i];
    const def = PROPS[p.type];
    if (s.y - s.ground > def.height * p.s) continue;
    const dx = s.x - p.x;
    const dz = s.z - p.z;
    const min = p.r + FOOT_RADIUS;
    const d = Math.hypot(dx, dz);
    if (d >= min) continue;
    if (!def.solid) {
      if (def.maxSpeed !== undefined) s.propCap = Math.min(s.propCap, FOOT_SPEED[1]);
      continue;
    }
    if (d < 1e-4) continue;
    s.x += (dx / d) * (min - d);
    s.z += (dz / d) * (min - d);
  }

  const limit = course.halfWidth - FOOT_RADIUS;
  const cx = centerX(course, s.z);
  const offset = s.x - cx;
  s.scraping = Math.abs(offset) > limit;
  if (s.scraping) s.x = cx + Math.sign(offset) * limit;
  s.nearCliff = course.cliffSide !== 0 && offset * course.cliffSide > limit - CLIFF_WARN;
  if (s.scraping && course.cliffSide !== 0 && Math.sign(offset) === course.cliffSide) {
    throwOff(s, 'OVER THE EDGE');
    return;
  }

  // Ground: you can climb banks and steps; you fall off drops.
  const g = groundY(course, s.x, s.z);
  if (s.grounded) {
    if (g < s.y - DROP_OFF) {
      s.grounded = false;
      s.vy = 0;
    } else s.y = g;
  }
  if (!s.grounded) {
    s.vy -= GRAVITY * dt;
    s.y += s.vy * dt;
    if (s.y <= g) {
      s.y = g;
      s.vy = 0;
      s.grounded = true;
    }
  }
  s.ground = g;
  s.feature = groundHit.index;
  s.slope = 0;

  s.inWater = false;
  s.inDitch = false;
  const obstacles = course.obstacles;
  const xc = course.kind === 'xc';
  for (let i = 0; i < obstacles.length; i++) {
    const o = obstacles[i];
    if (xc) missedFence(s, i, prevX, prevZ);
    const inside = OBSTACLES[o.type].inside;
    if (!inside?.water || !s.grounded || !between(o, s.x, s.z)) continue;
    const z = alongFence(o, s.x, s.z);
    if (z >= o.z + inside.from && z <= o.z + o.depth) s.inWater = true;
  }

  stepAnimals(s, dt);
  if (s.thrown <= 0) passMarkers(s, prevZ);
}

/**
 * Riding double: the game loop puts you where the other player's horse is each frame; here the clock
 * runs, the animals move, and checkpoints and the finish count. Missed fences don't: you're not steering.
 */
export function stepDouble(s: RaceState, input: RaceInput, dt: number): void {
  input.faster = input.slower = input.jump = false;
  restHorse(s, dt);
  s.circle = null;
  s.stumble = s.refusal = s.spook = 0;
  s.patch = null;
  s.scraping = s.inDitch = false;
  const prevZ = s.prevDoubleZ;
  s.prevDoubleZ = s.z;
  stepAnimals(s, dt);
  if (s.thrown <= 0) passMarkers(s, prevZ);
}

/** Slow enough, on the ground and in control: you can get off. */
export function canDismount(s: RaceState): boolean {
  return s.mode === 'ride' && s.grounded && s.thrown <= 0 && !s.circle && s.refusal <= 0 && s.spook <= 0 && !s.finished && s.speed <= DISMOUNT_SPEED;
}

/** Put the rider down beside the horse (its left), this far from it, inside the field. */
function stepAside(s: RaceState, x: number, z: number, heading: number, out = 1.1): void {
  const course = s.course;
  let nx = x + Math.cos(heading) * out;
  let nz = z - Math.sin(heading) * out;
  const cx = centerX(course, nz);
  const limit = course.halfWidth - FOOT_RADIUS;
  if (Math.abs(nx - cx) > limit) {
    nx = x - Math.cos(heading) * out; // no room on the left: the other side
    nz = z + Math.sin(heading) * out;
  }
  s.x = nx;
  s.z = nz;
  s.y = s.ground = groundY(course, nx, nz);
  s.vy = 0;
  s.grounded = true;
  s.speed = 0;
  s.pace = 0;
  s.gait = 'halt';
  s.heading = heading;
  s.shoveX = s.shoveZ = 0;
}

/** Get off: the horse stays where it is and you're on foot beside it. */
export function dismount(s: RaceState): void {
  if (canDismount(s)) comeOff(s);
}

/** On foot, `out` metres from the horse, which waits where it is. */
function comeOff(s: RaceState, out?: number): void {
  s.horseX = s.x;
  s.horseY = s.ground;
  s.horseZ = s.z;
  s.horseHeading = s.heading;
  s.mode = 'foot';
  s.jumpBuffer = 0;
  stepAside(s, s.x, s.z, s.heading, out);
}

/** Where a rider knocked off lands (m from the horse; drawn there by the game's fallSpot). */
export const FALL_OUT = 1.7;

/** Up again after being knocked off. */
export function getUp(s: RaceState): void {
  s.thrown = 0;
  s.pulledOff = false;
  if (s.mode === 'ride') comeOff(s, FALL_OUT);
}

/** Your horse is this one now, standing here. */
function newHorse(s: RaceState, at: Spot): void {
  s.horseX = at.x;
  s.horseY = at.y;
  s.horseZ = at.z;
  s.horseHeading = at.h;
}

/** You've taken another player's horse, and are on it. */
export function takeHorse(s: RaceState, at: Spot): void {
  if (s.finished) return;
  newHorse(s, at);
  if (s.mode === 'foot' && s.thrown <= 0) getOn(s);
}

/** Another player has taken yours: theirs, where they left it, is yours now. */
export function loseHorse(s: RaceState, at: Spot): void {
  if (s.finished) return;
  // Still falling off it, or just back on (they were quicker).
  if (s.mode === 'ride') comeOff(s, FALL_OUT);
  newHorse(s, at);
}

/** On foot, close enough to your own horse to get on. */
export function nearOwnHorse(s: RaceState): boolean {
  return s.mode === 'foot' && s.grounded && s.thrown <= 0 && Math.hypot(s.horseX - s.x, s.horseZ - s.z) <= MOUNT_REACH;
}

/** Back on your own horse, standing. */
export function mountOwn(s: RaceState): void {
  if (nearOwnHorse(s)) getOn(s);
}

function getOn(s: RaceState): void {
  s.mode = 'ride';
  s.x = s.horseX;
  s.z = s.horseZ;
  s.heading = s.horseHeading;
  s.y = s.ground = groundY(s.course, s.x, s.z);
  s.feature = groundHit.index;
  s.vy = 0;
  s.grounded = true;
  s.speed = 0;
  s.pace = 0;
}

/** Up behind another player (their game steers; see stepDouble). */
export function joinDouble(s: RaceState, carrier: number): void {
  if (s.mode !== 'foot' || s.thrown > 0 || s.finished) return;
  s.mode = 'double';
  s.carrier = carrier;
  s.pace = 0;
  s.prevDoubleZ = s.z;
}

/** Off the other player's horse, on foot beside it. */
export function leaveDouble(s: RaceState): void {
  if (s.mode !== 'double') return;
  s.mode = 'foot';
  s.carrier = -1;
  stepAside(s, s.x, s.z, s.heading);
}

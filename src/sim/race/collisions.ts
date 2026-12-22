// Bumping into things: trees and rocks, solid animals, other horses. Also kicking.
import { type Animal, ANIMALS } from '../content/animals';
import { PROPS } from '../content/props';
import { centerX } from '../course';
import { propsAt } from '../props';
import { animalWorld } from './animals';
import { BODY_POINTS } from '../math';
import { BODY_RADIUS, BUMP_HEIGHT, HIT_SPEED_FACTOR, HORSE_HALF_WIDTH, MODE_RIDE, MODE_THROWN, type OtherHorse, PROP_SLOW, type RaceState, STUMBLE_TIME } from './state';

const BUMP_SLOW = 0.92; // speed kept per frame while pushing into another horse
// Props (trees, rocks, people...): the horse slides round them; hitting one head-on at speed is a stumble.
const PROP_KNOCK_SPEED = 9; // m/s
const PROP_HEAD_ON = 0.6; // how square on (0..1) counts as running into it
// Kicks (online)
export const KICK_REACH = 3.2; // m between horses' middles
export const KICK_COOLDOWN = 1.2; // s between kicks
const KICK_SLOW = 0.5; // speed kept when kicked
const KICK_SHOVE = 5; // m/s sideways shove from a kick (dies away quickly)

/**
 * Trees, rocks, people and other props: push the horse out of solid ones (it slides round them; head
 * on at speed it stumbles), and note any soft one it's in (a bush slows it).
 */
export function collideProps(s: RaceState): void {
  const course = s.course;
  s.propCap = Infinity;
  if (course.props.length === 0) return;
  const air = s.y - s.ground;
  const fx = Math.sin(s.heading);
  const fz = Math.cos(s.heading);
  for (const b of BODY_POINTS) {
    const bx = s.x + fx * b;
    const bz = s.z + fz * b;
    for (const i of propsAt(course, bx, bz)) {
      const p = course.props[i];
      const def = PROPS[p.type];
      if (air > def.height * p.s) continue; // jumped over it
      let dx = s.x + fx * b - p.x;
      let dz = s.z + fz * b - p.z;
      const min = p.r + BODY_RADIUS;
      const d2 = dx * dx + dz * dz;
      if (d2 >= min * min) continue;
      if (!def.solid) {
        if (def.maxSpeed !== undefined) s.propCap = Math.min(s.propCap, def.maxSpeed);
        continue;
      }
      const d = Math.sqrt(d2);
      if (d < 1e-4) {
        dx = fz;
        dz = -fx;
      } else {
        dx /= d;
        dz /= d;
      }
      s.x += dx * (min - d);
      s.z += dz * (min - d);
      const into = -(fx * dx + fz * dz); // 1 = straight into it
      if (into <= 0) continue;
      if (into > PROP_HEAD_ON && s.speed > PROP_KNOCK_SPEED && s.time - s.lastPropHit > 1) {
        s.lastPropHit = s.time;
        s.lastHitTime = s.time;
        s.speed *= HIT_SPEED_FACTOR;
        s.stumble = STUMBLE_TIME;
      } else {
        s.speed *= 1 - PROP_SLOW * into * into;
      }
    }
  }
}

/** Solid animals (deer, bears): the horse can't ride through them, and bumping one may spook it. */
export function collideAnimals(s: RaceState): void {
  if (s.y - s.ground > BUMP_HEIGHT) return;
  const fx = Math.sin(s.heading);
  const fz = Math.cos(s.heading);
  for (const a of s.animals) {
    const def = ANIMALS[a.type];
    if (!def.solid || Math.abs(a.z - s.z) > 4 || Math.abs(a.x - s.x) > 4) continue;
    for (const b of BODY_POINTS) {
      let dx = s.x + fx * b - a.x;
      let dz = s.z + fz * b - a.z;
      const min = def.radius + BODY_RADIUS;
      const d = Math.hypot(dx, dz);
      if (d >= min) continue;
      if (d < 1e-4) {
        dx = fz;
        dz = -fx;
      } else {
        dx /= d;
        dz /= d;
      }
      s.x += dx * (min - d);
      s.z += dz * (min - d);
      const into = -(fx * dx + fz * dz);
      if (into > 0) s.speed *= 1 - PROP_SLOW * into * into;
      def.bumped?.(a, animalWorld(s));
    }
  }
}

/** Kick out at the nearest animal that can be kicked away, if one is in reach. True if one was. */
export function kickAnimal(s: RaceState): boolean {
  let best: Animal | null = null;
  let bestD = Infinity;
  for (const a of s.animals) {
    const def = ANIMALS[a.type];
    if (!def.kicked) continue;
    const d = Math.hypot(a.x - s.x, a.z - s.z) - def.radius;
    if (d <= KICK_REACH && d < bestD) {
      best = a;
      bestD = d;
    }
  }
  if (!best) return false;
  ANIMALS[best.type].kicked!(best, animalWorld(s));
  return true;
}

/** A horse there to bump into or kick: one being ridden (or standing after throwing its rider). */
function solidHorse(o: OtherHorse): boolean {
  return o.mode === MODE_RIDE || o.mode === MODE_THROWN;
}

/**
 * Horses are solid to each other: push this horse out of any it overlaps, and slow it while it
 * pushes into one. Each player's game moves only its own horse, so both sides move apart.
 */
export function bumpHorses(s: RaceState, others: readonly OtherHorse[]): void {
  if (s.finished || s.mode !== 'ride') return;
  const sx = Math.sin(s.heading);
  const sz = Math.cos(s.heading);
  for (const o of others) {
    if (!solidHorse(o) || Math.abs(o.y - s.y) > BUMP_HEIGHT) continue;
    if (Math.abs(o.x - s.x) > 4 || Math.abs(o.z - s.z) > 4) continue;
    const ox = Math.sin(o.heading);
    const oz = Math.cos(o.heading);
    // Deepest overlap between my body circles and theirs.
    let best = 0;
    let nx = 0;
    let nz = 0;
    for (const a of BODY_POINTS) {
      for (const b of BODY_POINTS) {
        const dx = s.x + sx * a - (o.x + ox * b);
        const dz = s.z + sz * a - (o.z + oz * b);
        const d = Math.hypot(dx, dz);
        const pen = BODY_RADIUS * 2 - d;
        if (pen > best) {
          best = pen;
          // Exactly on top of each other: push sideways.
          nx = d > 1e-4 ? dx / d : sz;
          nz = d > 1e-4 ? dz / d : -sx;
        }
      }
    }
    if (best <= 0) continue;
    s.x += nx * best * 0.6;
    s.z += nz * best * 0.6;
    if (sx * nx + sz * nz < 0) s.speed *= BUMP_SLOW; // pushing into them
  }
  const limit = s.course.halfWidth - HORSE_HALF_WIDTH;
  const cx = centerX(s.course, s.z);
  s.x = Math.min(cx + limit, Math.max(cx - limit, s.x));
}

/** Can this horse kick now? On the ground, riding, and not too soon after the last kick. */
export function canKick(s: RaceState): boolean {
  return s.mode !== 'foot' && s.grounded && !s.circle && !s.finished && s.thrown <= 0 && s.time - s.lastKickTime >= KICK_COOLDOWN;
}

/** The nearest other horse in kicking reach, or null. */
export function kickTarget(s: RaceState, others: readonly OtherHorse[]): OtherHorse | null {
  let best: OtherHorse | null = null;
  let bestD = KICK_REACH;
  for (const o of others) {
    if (o.mode !== MODE_RIDE || o.id === s.carrier) continue;
    const d = Math.hypot(o.x - s.x, o.z - s.z);
    if (d <= bestD && Math.abs(o.y - s.y) <= BUMP_HEIGHT) {
      best = o;
      bestD = d;
    }
  }
  return best;
}

/** Kicked by a horse at (fromX, fromZ): knocked away from it, slowed and stumbling (no time penalty). */
export function kicked(s: RaceState, fromX: number, fromZ: number): void {
  if (s.finished || s.mode === 'double') return;
  let dx = s.x - fromX;
  let dz = s.z - fromZ;
  const d = Math.hypot(dx, dz);
  if (d < 1e-4) {
    dx = Math.cos(s.heading);
    dz = -Math.sin(s.heading);
  } else {
    dx /= d;
    dz /= d;
  }
  s.shoveX = dx * KICK_SHOVE;
  s.shoveZ = dz * KICK_SHOVE;
  s.speed *= KICK_SLOW;
  s.stumble = STUMBLE_TIME;
  s.lastKickedTime = s.time;
}

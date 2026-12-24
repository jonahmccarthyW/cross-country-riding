// What animals share: moving (round trees and fences), living quietly in a herd, noticing horses,
// running away, and where they start.
import { acrossFence, alongFence, byFence, centerX, fencePoint, type Course } from '../../course';
import { clamp01, BODY_POINTS, wrapAngle } from '../../math';
import { nearFence, propsAt } from '../../props';
import { range, type Rng } from '../../rng';
import { OBSTACLES } from '../obstacles';
import { PROPS } from '../props';
import type { Animal, AnimalDef, AnimalWorld, SeenHorse, SpawnSpot, Water } from './types';

export const headingTo = (a: { x: number; z: number }, x: number, z: number) => Math.atan2(x - a.x, z - a.z);
export const distTo = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

// ---------- Moving ----------

/** Turn toward a heading at up to `rate` rad/s. */
export function turnToward(a: Animal, heading: number, rate: number, dt: number): void {
  const d = wrapAngle(heading - a.heading);
  const step = rate * dt;
  a.heading = wrapAngle(a.heading + Math.max(-step, Math.min(step, d)));
}

/** Speed up or slow down toward `target` m/s. */
export function speedToward(a: Animal, target: number, accel: number, dt: number): void {
  a.speed = a.speed < target ? Math.min(target, a.speed + accel * dt) : Math.max(target, a.speed - accel * 1.5 * dt);
}

/** Room round an animal when it picks its way past things (m). */
const ELBOW = 0.5;

/** Is there a tree, rock, fence or the edge of the field at this spot? */
function blocked(course: Course, x: number, z: number): boolean {
  if (Math.abs(x - centerX(course, z)) > course.halfWidth - 1) return true;
  for (const i of propsAt(course, x, z)) {
    const p = course.props[i];
    if (PROPS[p.type].solid && Math.hypot(p.x - x, p.z - z) < p.r + ELBOW) return true;
  }
  for (const o of course.obstacles) {
    if (o.width > course.halfWidth) continue; // a river: wade it
    if (byFence(o, x, z, ELBOW, ELBOW, (OBSTACLES[o.type].padSpread ?? 0) + ELBOW)) return true;
  }
  return false;
}

/** Turns to try, nearest first, to get round something in the way. */
const DODGES = [0, 0.4, -0.4, 0.8, -0.8, 1.3, -1.3, 1.9, -1.9];

/** The heading nearest to `want` with nothing in the way, for an animal going at `speed`. */
function clearHeading(a: Animal, course: Course, want: number, speed: number): number {
  const reach = 1.5 + speed * 0.4;
  // Each animal prefers its own side, so a herd parts round a tree.
  const side = a.id % 2 ? 1 : -1;
  for (const d of DODGES) {
    const h = want + d * side;
    const sx = Math.sin(h);
    const sz = Math.cos(h);
    if (!blocked(course, a.x + sx * reach, a.z + sz * reach) && !blocked(course, a.x + sx * reach * 0.5, a.z + sz * reach * 0.5)) return h;
  }
  return want;
}

/** Move along its heading, staying inside the field and out of trees and rocks. */
export function move(a: Animal, w: AnimalWorld, dt: number): void {
  a.x += Math.sin(a.heading) * a.speed * dt;
  a.z += Math.cos(a.heading) * a.speed * dt;
  const cx = centerX(w.course, a.z);
  const lim = w.course.halfWidth - 0.5;
  a.x = Math.min(cx + lim, Math.max(cx - lim, a.x));
  for (const i of propsAt(w.course, a.x, a.z)) {
    const p = w.course.props[i];
    const d = distTo(a, p);
    const min = p.r + ELBOW * 0.6;
    if (!PROPS[p.type].solid || d >= min || d < 1e-4) continue;
    a.x += ((a.x - p.x) / d) * (min - d);
    a.z += ((a.z - p.z) / d) * (min - d);
  }
}

/** Seconds an animal lies knocked out, and how long it then leaves you alone. */
export const OUT_FOR = 8;
const SORE = 15;

/** Knocked off its feet, facing `heading`, sliding backwards at this speed. */
export function knockDown(a: Animal, heading: number, speed: number): void {
  a.mode = 'dead';
  a.timer = 0; // counts down from here: how long since
  a.heading = heading;
  a.speed = -speed;
}

/** Lying there. Animals come round, and make off if they're the sort to. */
export function lie(a: Animal, def: AnimalDef, w: AnimalWorld, dt: number): void {
  a.timer -= dt;
  a.alt = Math.max(0, a.alt - 9 * dt); // shot out of the air
  speedToward(a, 0, 5, dt); // through the air, then sliding to a stop
  if (a.speed !== 0) {
    if (a.water) {
      a.x += Math.sin(a.heading) * a.speed * dt;
      a.z += Math.cos(a.heading) * a.speed * dt;
      keepInWater(a);
    } else move(a, w, dt);
  }
  if (def.staysDown || a.timer > -OUT_FOR) return;
  a.speed = 0;
  a.mode = 'idle';
  a.timer = 1;
  a.cooldown = SORE;
  def.kicked?.(a, w);
}

export interface Travel {
  speed: number;
  /** Turning, rad/s. */
  turn: number;
  accel: number;
}

/** Go that way: turn smoothly, pick a way round what's ahead, and slow for sharp turns. */
export function travel(a: Animal, w: AnimalWorld, heading: number, t: Travel, dt: number): void {
  const h = clearHeading(a, w.course, heading, t.speed);
  // Small changes of mind are eased in, so it runs a smooth line.
  const off = Math.abs(wrapAngle(h - a.heading));
  turnToward(a, h, t.turn * Math.min(1, 0.15 + off * 1.5), dt);
  const sharp = Math.abs(wrapAngle(h - a.heading));
  speedToward(a, t.speed * Math.max(0.35, 1 - sharp * 0.4), t.accel, dt);
  move(a, w, dt);
}

/** Keep animals of the same group from standing in each other. */
export function separate(a: Animal, w: AnimalWorld, gap: number): void {
  for (const o of w.animals) {
    if (o === a || o.group !== a.group) continue;
    const dx = a.x - o.x;
    const dz = a.z - o.z;
    const d = Math.hypot(dx, dz);
    if (d > 0 && d < gap) {
      a.x += (dx / d) * (gap - d) * 0.1;
      a.z += (dz / d) * (gap - d) * 0.1;
    }
  }
}

// ---------- Horses ----------

/** Nearest horse (index) within `reach` that isn't down, or -1. */
export function nearestHorse(a: Animal, w: AnimalWorld, reach: number): number {
  let best = -1;
  let bestD = reach;
  w.horses.forEach((h, i) => {
    if (h.down) return;
    const d = distTo(a, h);
    if (d < bestD) {
      best = i;
      bestD = d;
    }
  });
  return best;
}

/** Distance from the animal to the nearest of the horse's three body circles' centres. */
export function distToBody(a: Animal, h: SeenHorse): number {
  let best = Infinity;
  for (const b of BODY_POINTS) best = Math.min(best, Math.hypot(a.x - (h.x + Math.sin(h.heading) * b), a.z - (h.z + Math.cos(h.heading) * b)));
  return best;
}

// ---------- Quiet life ----------

export interface Roaming {
  /** Walking pace (m/s). */
  walk: number;
  /** How far from the middle of its herd it strays (m). */
  spread: number;
  /** Space it keeps from the others (m). */
  gap: number;
}

/** The middle of an animal's herd (alone: the place it lives). */
function herdMiddle(a: Animal, w: AnimalWorld): { x: number; z: number } {
  let x = 0;
  let z = 0;
  let n = 0;
  for (const o of w.animals) {
    if (o.group !== a.group || distTo(a, o) > 40) continue;
    x += o.x;
    z += o.z;
    n++;
  }
  return n > 1 ? { x: x / n, z: z / n } : { x: a.homeX, z: a.homeZ };
}

/** Stand doing `mode` for a while. */
export function settle(a: Animal, mode: string, seconds: number): void {
  a.mode = mode;
  a.timer = seconds;
}

/**
 * Living quietly: graze, look about, or stroll somewhere near the herd, each animal in its own time.
 * Modes: 'graze', 'look', 'walk' (and 'idle': choose the next one).
 */
export function roam(a: Animal, w: AnimalWorld, r: Roaming, dt: number): void {
  a.timer -= dt;
  if (a.mode === 'walk') {
    travel(a, w, headingTo(a, a.goalX, a.goalZ), { speed: r.walk, turn: 1.8, accel: 2 }, dt);
    separate(a, w, r.gap);
    if (a.timer <= 0 || Math.hypot(a.x - a.goalX, a.z - a.goalZ) < 0.8) settle(a, 'graze', range(w.rng, 3, 9));
    return;
  }
  speedToward(a, 0, 4, dt);
  move(a, w, dt);
  if (a.timer > 0 && (a.mode === 'graze' || a.mode === 'look')) return;
  const mid = herdMiddle(a, w);
  const strayed = distTo(a, mid) > r.spread;
  const k = w.rng();
  if (!strayed && k < 0.4) return settle(a, 'graze', range(w.rng, 4, 10));
  if (!strayed && k < 0.55) return settle(a, 'look', range(w.rng, 1.5, 3.5));
  // Stroll: somewhere round the herd, mostly the way it's facing.
  const h = a.heading + range(w.rng, -1.4, 1.4);
  const far = range(w.rng, 2, r.spread);
  const from = strayed ? mid : a;
  a.goalX = from.x + Math.sin(h) * far * (strayed ? 0.4 : 1);
  a.goalZ = from.z + Math.cos(h) * far * (strayed ? 0.4 : 1);
  settle(a, 'walk', 12);
}

// ---------- Running away ----------

export interface PreyOptions extends Roaming {
  id: string;
  radius: number;
  solid: boolean;
  /** Notices a cantering horse from about this far (m); a walking one from nearer. */
  notice: number;
  /** Running pace (m/s). */
  run: number;
  /** Chance that a frightened one bolts across in front of you instead of away. */
  cross: number;
  /** Herd size, and how far from the lane's middle herds start (m). */
  herd: [number, number];
  near: number;
  far: number;
}

interface Threat {
  x: number;
  z: number;
  d: number;
  speed: number;
}

/** What's frightening this animal most: the nearest horse, or hunter on the move. */
function threat(a: Animal, w: AnimalWorld): Threat | null {
  const all = [...w.horses.filter((h) => !h.down), ...w.animals.filter((o) => o.speed > 5 && w.hunts(o))];
  let best: Threat | null = null;
  for (const o of all) {
    const d = distTo(a, o);
    if (!best || d < best.d) best = { x: o.x, z: o.z, d, speed: o.speed };
  }
  return best;
}

/** An alarmed animal frightens the others within this distance (m). */
const SPREAD_ALARM = 13;

function startFlee(a: Animal, w: AnimalWorld, from: { x: number; z: number }, o: PreyOptions): void {
  a.mode = 'flee';
  a.timer = range(w.rng, 2.5, 5);
  a.alarm = 1;
  const away = headingTo(from, a.x, a.z);
  // Mostly away, each a little differently; now and then one bolts across the lane.
  const cross = w.rng() < o.cross;
  const h = cross ? headingTo(a, centerX(w.course, a.z + 14) * 2 - a.x, a.z + 22) : away + range(w.rng, -0.55, 0.55);
  a.goalX = a.x + Math.sin(h) * 60;
  a.goalZ = a.z + Math.cos(h) * 60;
}

/** Herd animals: live quietly, get nervous as a horse comes near, then run; the alarm spreads through the herd. */
export function prey(o: PreyOptions): AnimalDef {
  return {
    id: o.id,
    radius: o.radius,
    solid: o.solid,
    spawn: (course, rng, perKm) => spotsBesideLane(course, rng, perKm, o.herd, o.near, o.far, 70),
    update(a, w, dt) {
      const t = threat(a, w);
      if (a.mode === 'flee') {
        // Run with the herd, a little apart, and keep turning away from what's behind.
        let h = headingTo(a, a.goalX, a.goalZ);
        if (t && t.d < o.notice * 0.5 && a.timer < 2) h += wrapAngle(headingTo(t, a.x, a.z) - h) * 0.6;
        travel(a, w, h, { speed: o.run * (0.9 + (a.nerve - 0.75) * 0.3), turn: 3.5, accel: 9 }, dt);
        separate(a, w, o.gap);
        a.timer -= dt;
        if (a.timer <= 0 && (!t || t.d > o.notice * 0.8)) {
          a.homeX = a.x;
          a.homeZ = a.z;
          a.alarm = 0.4;
          settle(a, 'look', range(w.rng, 1.5, 4)); // looks back
        }
        return;
      }
      const danger = o.notice * a.nerve * (t ? Math.min(1.2, 0.5 + t.speed / 20) : 1);
      let rise = -0.15;
      if (t && t.d < danger) rise = 0.5 + 2 * (1 - t.d / danger);
      for (const m of w.animals) if (m !== a && m.group === a.group && m.mode === 'flee' && distTo(a, m) < SPREAD_ALARM) rise = Math.max(rise, 1.6 * a.nerve);
      a.alarm = clamp01(a.alarm + rise * dt);
      if (t && a.alarm >= 1) return startFlee(a, w, t, o);
      if (t && a.alarm > 0.3 && t.d < o.notice * 1.5) {
        // Head up, watching.
        a.mode = 'look';
        a.timer = 1;
        speedToward(a, 0, 5, dt);
        if (Math.abs(wrapAngle(headingTo(a, t.x, t.z) - a.heading)) > 1) turnToward(a, headingTo(a, t.x, t.z), 1.5, dt);
        move(a, w, dt);
        return;
      }
      roam(a, w, o, dt);
    },
    kicked: (a, w) => startFlee(a, w, w.horses[0], { ...o, cross: 0 }),
    bumped(a, w) {
      w.spook(a);
      if (a.mode !== 'flee') startFlee(a, w, w.horses[0], { ...o, cross: 0 });
    },
  };
}

// ---------- Where they start ----------

/**
 * Groups of animals beside the lane: `perKm` groups per km, each `size` animals, `near`..`far` m
 * from the lane's middle, from `start` m on, kept off the fences, trees and the finish crowd.
 */
export function spotsBesideLane(course: Course, rng: Rng, perKm: number, size: [number, number], near: number, far: number, start = 180): SpawnSpot[] {
  const out: SpawnSpot[] = [];
  const groups = Math.round((perKm * course.length) / 1000 + rng() * 0.6 - 0.3);
  for (let g = 0; g < groups; g++) {
    for (let tries = 0; tries < 20; tries++) {
      // Shared out along the course, so there's always something ahead.
      const slot = (course.length - 110 - start) / groups;
      const z = start + slot * (g + rng());
      const side = rng() < 0.5 ? -1 : 1;
      const x = centerX(course, z) + side * range(rng, near, Math.min(far, course.halfWidth - 2));
      if (nearFence(course, x, z, 8)) continue;
      const n = size[0] + Math.floor(rng() * (size[1] - size[0] + 1));
      const wide = 1.5 + Math.sqrt(n) * 1.6;
      for (let k = 0, miss = 0; k < n && miss < 40; ) {
        const px = x + range(rng, -wide, wide);
        const pz = z + range(rng, -wide, wide);
        if (blocked(course, px, pz)) {
          miss++;
          continue;
        }
        out.push({ x: px, z: pz, heading: range(rng, -Math.PI, Math.PI), group: g });
        k++;
      }
      break;
    }
  }
  return out;
}

/** Somewhere in this water. */
const spotIn = (w: Water, rng: Rng) => fencePoint(w.fence, range(rng, -w.half, w.half), range(rng, w.z0, w.z1));

/** Spots in the course's water: `perWater` animals in each pond or water jump, three times that in a river. */
export function spotsInWater(course: Course, rng: Rng, perWater: number): SpawnSpot[] {
  const out: SpawnSpot[] = [];
  course.obstacles.forEach((o, group) => {
    const inside = OBSTACLES[o.type].inside;
    if (!inside?.water) return;
    const wide = o.width > course.halfWidth;
    const want = perWater * (wide ? 3 : 1);
    const n = Math.floor(want) + (rng() < want - Math.floor(want) ? 1 : 0);
    const half = Math.min(o.width / 2, course.halfWidth) - 1;
    const water: Water = { fence: o, half, z0: o.z + inside.from + 0.7, z1: o.z + o.depth - 0.7, y: o.base + (inside.surface ?? 0) };
    for (let k = 0; k < n; k++) out.push({ ...spotIn(water, rng), heading: range(rng, -Math.PI, Math.PI), group, water });
  });
  return out;
}

/** Keep a swimmer in its water. True if it had reached the edge. */
export function keepInWater(a: Animal): boolean {
  const q = a.water;
  if (!q) return false;
  const across = acrossFence(q.fence, a.x, a.z);
  const along = alongFence(q.fence, a.x, a.z);
  const dx = Math.min(q.half, Math.max(-q.half, across));
  const z = Math.min(q.z1, Math.max(q.z0, along));
  if (dx === across && z === along) return false;
  Object.assign(a, fencePoint(q.fence, dx, z));
  return true;
}

/** Swim about slowly, from place to place in its water. */
export function paddle(a: Animal, w: AnimalWorld, speed: number, dt: number): void {
  const q = a.water;
  if (!q) return;
  a.timer -= dt;
  if (a.timer <= 0 || Math.hypot(a.x - a.goalX, a.z - a.goalZ) < 0.8) {
    const goal = spotIn(q, w.rng);
    a.goalX = goal.x;
    a.goalZ = goal.z;
    a.timer = range(w.rng, 4, 12);
  }
  turnToward(a, headingTo(a, a.goalX, a.goalZ), 1.2, dt);
  speedToward(a, speed, 1.5, dt);
  a.x += Math.sin(a.heading) * a.speed * dt;
  a.z += Math.cos(a.heading) * a.speed * dt;
  keepInWater(a);
}

// Shared moves and placement for animals.
import { centerX, type Course } from '../../course';
import { nearFence } from '../../props';
import { range, type Rng } from '../../rng';
import type { Animal, AnimalWorld, SeenHorse, SpawnSpot } from './types';

const wrap = (a: number) => a - Math.PI * 2 * Math.round(a / (Math.PI * 2));

/** Turn toward a heading at up to `rate` rad/s. */
export function turnToward(a: Animal, heading: number, rate: number, dt: number): void {
  const d = wrap(heading - a.heading);
  const step = rate * dt;
  a.heading = wrap(a.heading + Math.max(-step, Math.min(step, d)));
}

/** Speed up or slow down toward `target` m/s. */
export function speedToward(a: Animal, target: number, accel: number, dt: number): void {
  a.speed = a.speed < target ? Math.min(target, a.speed + accel * dt) : Math.max(target, a.speed - accel * 1.5 * dt);
}

/** Move along its heading, staying inside the field. */
export function move(a: Animal, w: AnimalWorld, dt: number): void {
  a.x += Math.sin(a.heading) * a.speed * dt;
  a.z += Math.cos(a.heading) * a.speed * dt;
  const cx = centerX(w.course, a.z);
  const lim = w.course.halfWidth - 0.5;
  a.x = Math.min(cx + lim, Math.max(cx - lim, a.x));
}

export const headingTo = (a: { x: number; z: number }, x: number, z: number) => Math.atan2(x - a.x, z - a.z);
export const distTo = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);

/** Nearest horse (index) within `range` that isn't down, or -1. */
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
  for (const b of [-0.8, 0, 0.8]) best = Math.min(best, Math.hypot(a.x - (h.x + Math.sin(h.heading) * b), a.z - (h.z + Math.cos(h.heading) * b)));
  return best;
}

/** Keep animals of the same group from standing in each other. */
export function separate(a: Animal, w: AnimalWorld, gap: number): void {
  for (const o of w.animals) {
    if (o === a || o.group !== a.group) continue;
    const dx = a.x - o.x;
    const dz = a.z - o.z;
    const d = Math.hypot(dx, dz);
    if (d > 0 && d < gap) {
      a.x += (dx / d) * (gap - d) * 0.5;
      a.z += (dz / d) * (gap - d) * 0.5;
    }
  }
}

/**
 * Groups of animals beside the lane: `perKm` groups per km, each `size` animals, `near`..`far` m
 * from the lane's middle, kept off the fences, the start and the finish crowd.
 */
export function spotsBesideLane(course: Course, rng: Rng, perKm: number, size: [number, number], near: number, far: number): SpawnSpot[] {
  const out: SpawnSpot[] = [];
  const groups = Math.round((perKm * course.length) / 1000 + rng() * 0.6 - 0.3);
  for (let g = 0; g < groups; g++) {
    for (let tries = 0; tries < 20; tries++) {
      const z = range(rng, 180, course.length - 110);
      const side = rng() < 0.5 ? -1 : 1;
      const x = centerX(course, z) + side * range(rng, near, Math.min(far, course.halfWidth - 2));
      if (nearFence(course, x, z, 14)) continue;
      const n = size[0] + Math.floor(rng() * (size[1] - size[0] + 1));
      const heading = Math.atan2(-side, 0);
      for (let k = 0; k < n; k++) out.push({ x: x + range(rng, -2.5, 2.5), z: z + range(rng, -2.5, 2.5), heading: heading + range(rng, -0.6, 0.6), group: g });
      break;
    }
  }
  return out;
}

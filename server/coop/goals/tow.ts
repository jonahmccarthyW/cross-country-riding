// A thing on wheels pulled along by a rider with a rope.
import { away, type Fight, type Rider } from '../fight.ts';

const ROPE_LONG = 6; // m
const SNAPS = 20; // m: too far off to be pulling it
const SPEED = 5; // m/s at most

/** Call each moment: moves it after this rider, and returns how far (m). */
export function tow(f: Fight, r: Rider, thing: { x: number; z: number; heading: number }, dt: number): number {
  const d = away(r, thing);
  if (d > SNAPS) f.letGo(r);
  if (d > SNAPS || d <= ROPE_LONG) return 0;
  const far = Math.min(d - ROPE_LONG, SPEED * dt);
  thing.x += ((r.x - thing.x) * far) / d;
  thing.z += ((r.z - thing.z) * far) / d;
  thing.heading = Math.atan2(r.x - thing.x, r.z - thing.z);
  return far;
}

// How someone falls when they're thrown or knocked down: up and over backwards, a bounce, then a slide to
// a stop with their limbs following. Used for riders, knights and the crowd.

import type { Object3D } from 'three';
import { clamp01 } from '../sim/math';

const FLY = 0.62; // s in the air
const BOUNCE = 0.3;
const SLIDE = 0.4;
/** Over backwards once, and on to flat on the back (radians). */
const SPIN = Math.PI * 2.5;

export interface Tumble {
  /** 0..1: how far along the ground, from where it started to where they come to rest. */
  along: number;
  /** Height above the straight way down (m). */
  lift: number;
  /** Turned over backwards (radians). */
  over: number;
  /** 1 limbs flying about .. 0 lying still. */
  flail: number;
  /** 0 as they were .. 1 on the ground. */
  down: number;
}

/** `since`: seconds since it began. */
export function tumble(since: number): Tumble {
  const fly = clamp01(since / FLY);
  const bounce = clamp01((since - FLY) / BOUNCE);
  const slide = clamp01(since / (FLY + BOUNCE + SLIDE));
  const landed = Math.max(0, since - FLY);
  return {
    along: 1 - (1 - slide) ** 2,
    lift: Math.sin(fly * Math.PI) * 0.95 + Math.sin(bounce * Math.PI) * 0.2,
    over: SPIN * (1 - (1 - fly) ** 1.4) + 0.28 * Math.sin(bounce * Math.PI),
    flail: fly < 1 ? Math.min(1, fly * 4) : Math.exp(-landed * 5),
    down: fly,
  };
}

/** The height someone turns over about (m). */
const MIDDLE = 0.95;

/** Someone standing at `o` facing `heading` goes over backwards about their middle, to end up flat on their back. Turn order YXZ. */
export function topple(o: Object3D, heading: number, since: number): Tumble {
  const t = tumble(since);
  o.rotation.x -= t.over;
  o.position.y += t.lift + MIDDLE * (1 - t.down) + 0.14 * t.down - MIDDLE * Math.cos(t.over);
  o.position.x += Math.sin(heading) * MIDDLE * Math.sin(t.over);
  o.position.z += Math.cos(heading) * MIDDLE * Math.sin(t.over);
  return t;
}

/** A limb thrown about: a different wave for each `limb`, dying away as `flail` does. */
export const flap = (since: number, limb: number, flail: number) => Math.sin(since * (15 + limb * 1.7) + limb * 2.1) * flail;

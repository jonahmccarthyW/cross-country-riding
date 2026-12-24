// How someone falls when they're thrown or knocked down: up and over backwards, a bounce, then a slide to
// a stop with their limbs following. Used for riders, knights and the crowd.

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

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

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

/** A limb thrown about: a different wave for each `limb`, dying away as `flail` does. */
export const flap = (since: number, limb: number, flail: number) => Math.sin(since * (15 + limb * 1.7) + limb * 2.1) * flail;

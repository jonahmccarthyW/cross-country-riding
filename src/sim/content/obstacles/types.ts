// What a fence (obstacle) is: its size, what's solid, how it shapes the ground, what it does to the
// horse. One file per fence type in this folder; index.ts lists them all.
import type { CourseKind } from '../../../../shared/settings';
import type { Obstacle } from '../../course';

/** The part of a fence the horse has to jump: from z0 to z1 along the course, up to `top`. */
export interface SolidPart {
  z0: number;
  z1: number;
  top: number;
}

export interface ObstacleDef {
  type: string;
  /** Depth along the course (m). */
  depth: number;
  /** Height to clear above the take-off ground (m). */
  height: number;
  /** Which courses it's built on. */
  kinds: readonly CourseKind[];
  /** Width between the flags on cross country (m), random in this range. Default 5–8. */
  xcWidth?: [number, number];
  /** Run-up before the fence that belongs to it (a drop's ramp), m. */
  runUp?: number;
  /** How far past the flags the field is levelled round it, each side (m). */
  padSpread?: number;
  /** How far past the flags its ground shape (`ground`) reaches, each side (m). */
  groundSpread?: number;
  /** The part to jump, or nothing (water, a ditch). */
  solid?: (o: Obstacle) => SolidPart;
  /** Ground height it makes at dx from its centre and distance z, or null for plain ground there. */
  ground?: (o: Obstacle, dx: number, z: number) => number | null;
  /** On the ground between its flags, from `from` m past its start to its end. */
  inside?: {
    from: number;
    /** Fastest the horse can go there (m/s). */
    maxSpeed: number;
    /** Wet: splashes, and crocodiles may live in it. */
    water?: boolean;
    /** Water: its surface, above the take-off ground (m). */
    surface?: number;
    /** A ditch: landing in it is a knock. */
    ditch?: boolean;
  };
  /** False for things you ride through without flags (a river): never a missed fence. Default true. */
  flagged?: boolean;
}

/** The usual solid part: the whole fence, up to its height. */
export const wholeFence = (o: Obstacle): SolidPart => ({ z0: o.z, z1: o.z + o.depth, top: o.base + o.height });

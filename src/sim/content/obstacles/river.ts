import type { ObstacleDef } from './types';

/** River bed is this far below the banks: shallow enough to ride in and out of without a step. */
export const RIVER_DEPTH = 0.28;
/** The water's surface, above the banks: the grass is drawn right across, so it has to lie over that. */
export const RIVER_SURFACE = 0.13;

/**
 * A wide shallow river right across the field (swamp). No flags and nothing to jump: you splash
 * through slowly, and crocodiles may be waiting. Never picked as an ordinary fence (no kinds);
 * the course adds rivers itself.
 */
export const river: ObstacleDef = {
  type: 'river',
  depth: 8,
  height: 0,
  kinds: [],
  flagged: false,
  ground: (o, _dx, z) => (z >= o.z ? o.base - RIVER_DEPTH : null),
  inside: { from: 0, maxSpeed: 6, water: true, surface: RIVER_SURFACE },
};

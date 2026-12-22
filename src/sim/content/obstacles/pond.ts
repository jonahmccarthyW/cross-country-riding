import type { ObstacleDef } from './types';

/** Pond bed is this far below the take-off ground; you jump in over a log and out up a step. */
export const POND_DEPTH = 0.6;
/** The water's surface, above the take-off ground. */
export const POND_SURFACE = 0.09;
export const POND_ENTRY = 0.5; // depth of the entry log

export const pond: ObstacleDef = {
  type: 'pond',
  depth: 12,
  height: 0.5,
  kinds: ['xc'],
  xcWidth: [8, 11],
  padSpread: 1,
  solid: (o) => ({ z0: o.z, z1: o.z + POND_ENTRY, top: o.base + o.height }),
  ground: (o, _dx, z) => (z >= o.z + POND_ENTRY ? o.base - POND_DEPTH : null),
  inside: { from: POND_ENTRY, maxSpeed: 6, water: true, surface: POND_SURFACE },
};

import type { ObstacleDef } from './types';

export const DITCH_DEPTH = 1.0;

/** Ditch: jump it, or land in it (a knock, and slow). */
export const ditch: ObstacleDef = {
  type: 'ditch',
  depth: 2.5,
  height: 0,
  kinds: ['xc'],
  ground: (o, _dx, z) => (z >= o.z ? o.base - DITCH_DEPTH * Math.sin((Math.PI * (z - o.z)) / o.depth) : null),
  inside: { from: 0, maxSpeed: 4, ditch: true },
};

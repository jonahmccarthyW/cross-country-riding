import type { ObstacleDef } from './types';

/** Step up onto a raised bank: jump up it, or you knock into its face. */
export const bank: ObstacleDef = {
  type: 'bank',
  depth: 4,
  height: 0.8,
  kinds: ['xc'],
  ground: (o, _dx, z) => (z >= o.z ? o.base + o.height : null),
};

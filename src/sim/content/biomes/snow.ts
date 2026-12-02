import type { BiomeDef } from './types';

/** Snowy hills with icy patches and snow-covered pines. Wolves. */
export const snow: BiomeDef = {
  id: 'snow',
  features: {
    halfWidth: 40,
    hillScale: 1.2,
    cliff: false,
    rivers: 0,
    noFences: ['pond'],
    props: [
      { types: ['snowpine'], perKm: 110, near: 10, far: 39, scale: [0.8, 1.6], copse: 0.45 },
      { types: ['rock'], perKm: 20, near: 8, far: 39, scale: [0.5, 1.4] },
    ],
    animals: [{ type: 'wolf', perKm: 1.1 }],
    patches: [{ type: 'ice', perKm: 8, radius: [6, 10], near: 0, far: 25 }],
  },
};

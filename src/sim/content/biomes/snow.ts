import type { BiomeDef } from './types';

/** Snowy hills with icy patches and snow-covered pines. Stags, foxes and wolves. */
export const snow: BiomeDef = {
  id: 'snow',
  features: {
    halfWidth: 40,
    hillScale: 1.2,
    cliff: false,
    rivers: 0,
    noFences: ['pond'],
    props: [
      { types: ['snowpine'], perKm: 190, near: 9, far: 39, scale: [0.8, 1.6], copse: 0.45 },
      { types: ['rock'], perKm: 35, near: 8, far: 39, scale: [0.5, 1.4] },
    ],
    animals: [
      { type: 'wolf', perKm: 1.1 },
      { type: 'stag', perKm: 1.4 },
      { type: 'fox', perKm: 1 },
      { type: 'husky', perKm: 1 },
      { type: 'wildhorse', perKm: 0.6 },
    ],
    patches: [{ type: 'ice', perKm: 8, radius: [6, 10], near: 0, far: 25 }],
  },
};

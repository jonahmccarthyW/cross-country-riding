import type { BiomeDef } from './types';

/** Open green fields: gentle, a few trees, deer. */
export const meadow: BiomeDef = {
  id: 'meadow',
  features: {
    halfWidth: 45,
    hillScale: 1,
    cliff: false,
    rivers: 0,
    props: [
      { types: ['oak', 'oak', 'pine', 'birch'], perKm: 45, near: 12, far: 44, scale: [0.8, 1.5], copse: 0.3 },
      { types: ['rock'], perKm: 30, near: 8, far: 44, scale: [0.5, 1.6] },
      { types: ['bush'], perKm: 25, near: 9, far: 44, scale: [0.7, 1.5] },
    ],
    animals: [{ type: 'deer', perKm: 0.8 }],
    patches: [],
  },
};

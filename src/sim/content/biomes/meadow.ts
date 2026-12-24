import type { BiomeDef } from './types';

/** Open green farmland: gentle, a few trees, farm animals, deer and the odd bull. */
export const meadow: BiomeDef = {
  id: 'meadow',
  features: {
    halfWidth: 45,
    hillScale: 1,
    cliff: false,
    rivers: 0,
    props: [
      { types: ['oak', 'oak', 'pine', 'birch'], perKm: 75, near: 11, far: 44, scale: [0.8, 1.5], copse: 0.3 },
      { types: ['rock'], perKm: 30, near: 8, far: 44, scale: [0.5, 1.6] },
      { types: ['bush'], perKm: 45, near: 9, far: 44, scale: [0.7, 1.5] },
    ],
    animals: [
      { type: 'deer', perKm: 1.2 },
      { type: 'sheep', perKm: 1.2 },
      { type: 'cow', perKm: 1 },
      { type: 'fox', perKm: 0.8 },
      { type: 'duck', perKm: 2 },
      { type: 'pig', perKm: 0.7 },
      { type: 'dog', perKm: 0.6 },
      { type: 'donkey', perKm: 0.6 },
      { type: 'wildhorse', perKm: 0.5 },
      { type: 'bull', perKm: 0.5 },
    ],
    patches: [],
  },
};

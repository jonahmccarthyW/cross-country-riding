import type { BiomeDef } from './types';

/** Sand, cacti and red rocks. Rattlesnakes on the lane and coyote packs. */
export const desert: BiomeDef = {
  id: 'desert',
  features: {
    halfWidth: 45,
    hillScale: 0.8,
    cliff: false,
    rivers: 0,
    noFences: ['pond', 'hedge'],
    props: [
      { types: ['cactus'], perKm: 95, near: 8, far: 44, scale: [0.7, 1.4], copse: 0.2 },
      { types: ['redrock'], perKm: 60, near: 8, far: 44, scale: [0.5, 1.8] },
      { types: ['drybush'], perKm: 70, near: 8, far: 44, scale: [0.6, 1.3] },
    ],
    animals: [
      { type: 'rattlesnake', perKm: 1.5 },
      { type: 'coyote', perKm: 0.8 },
      { type: 'fox', perKm: 0.8 },
      { type: 'stag', perKm: 0.6 },
      { type: 'wildhorse', perKm: 0.8 },
      { type: 'donkey', perKm: 0.7 },
      { type: 'zebra', perKm: 0.7 },
    ],
    patches: [],
  },
};

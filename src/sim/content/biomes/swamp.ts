import type { BiomeDef } from './types';

/** Flat and wet: rivers across the field, mud, reeds and dead trees. Crocodiles in the water. */
export const swamp: BiomeDef = {
  id: 'swamp',
  features: {
    halfWidth: 40,
    hillScale: 0.35,
    cliff: false,
    rivers: 2,
    noFences: ['drop', 'bank'],
    props: [
      { types: ['deadtree', 'deadtree', 'oak'], perKm: 100, near: 9, far: 39, scale: [0.8, 1.4], copse: 0.3 },
      { types: ['reeds'], perKm: 85, near: 7, far: 39, scale: [0.7, 1.3] },
      { types: ['bush'], perKm: 45, near: 9, far: 39, scale: [0.7, 1.4] },
    ],
    animals: [
      { type: 'crocodile', perKm: 0.7 },
      { type: 'duck', perKm: 1.5 },
      { type: 'frog', perKm: 2.5 },
      { type: 'deer', perKm: 0.8 },
      { type: 'boar', perKm: 0.9 },
      { type: 'stag', perKm: 0.5 },
    ],
    patches: [{ type: 'mud', perKm: 7, radius: [5, 9], near: 0, far: 30 }],
  },
};

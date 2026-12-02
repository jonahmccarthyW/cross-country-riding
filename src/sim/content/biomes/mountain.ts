import type { BiomeDef } from './types';

/** A narrow mountain track along a cliff edge: steep hills, big boulders, bears. */
export const mountain: BiomeDef = {
  id: 'mountain',
  features: {
    halfWidth: 18,
    hillScale: 1.6,
    cliff: true,
    rivers: 0,
    props: [
      { types: ['boulder'], perKm: 40, near: 7, far: 17, scale: [0.7, 1.3] },
      { types: ['rock'], perKm: 50, near: 6, far: 17, scale: [0.5, 1.4] },
      { types: ['pine'], perKm: 40, near: 8, far: 17, scale: [0.8, 1.3], copse: 0.3 },
    ],
    animals: [{ type: 'bear', perKm: 0.8 }],
    patches: [],
  },
};

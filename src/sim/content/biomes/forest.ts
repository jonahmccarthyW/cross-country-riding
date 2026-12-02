import type { BiomeDef } from './types';

/** Thick woods on both sides of the lane: wolves, deer and the odd bear. */
export const forest: BiomeDef = {
  id: 'forest',
  features: {
    halfWidth: 38,
    hillScale: 1,
    cliff: false,
    rivers: 0,
    props: [
      { types: ['oak', 'pine', 'pine', 'birch'], perKm: 230, near: 9, far: 37, scale: [0.9, 1.6], copse: 0.5 },
      { types: ['rock'], perKm: 20, near: 8, far: 37, scale: [0.5, 1.4] },
      { types: ['bush'], perKm: 60, near: 8, far: 37, scale: [0.7, 1.5] },
    ],
    animals: [
      { type: 'wolf', perKm: 0.8 },
      { type: 'deer', perKm: 0.6 },
      { type: 'bear', perKm: 0.4 },
    ],
    patches: [],
  },
};

import type { BiomeDef } from './types';

/** Thick woods on both sides of the lane: deer and foxes, wolves and the odd bear. */
export const forest: BiomeDef = {
  id: 'forest',
  features: {
    halfWidth: 38,
    hillScale: 1,
    cliff: false,
    rivers: 0,
    props: [
      { types: ['oak', 'pine', 'pine', 'birch'], perKm: 380, near: 8, far: 37, scale: [0.9, 1.6], copse: 0.5 },
      { types: ['rock'], perKm: 30, near: 8, far: 37, scale: [0.5, 1.4] },
      { types: ['bush'], perKm: 90, near: 8, far: 37, scale: [0.7, 1.5] },
    ],
    animals: [
      { type: 'wolf', perKm: 0.8 },
      { type: 'deer', perKm: 1.4 },
      { type: 'stag', perKm: 0.8 },
      { type: 'fox', perKm: 1 },
      { type: 'bear', perKm: 0.4 },
      { type: 'duck', perKm: 1.5 },
      { type: 'boar', perKm: 1.1 },
      { type: 'wildhorse', perKm: 0.5 },
    ],
    patches: [],
  },
};

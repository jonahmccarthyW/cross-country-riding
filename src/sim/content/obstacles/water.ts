import type { ObstacleDef } from './types';

/** Water jump: nothing solid, but landing in it slows you. */
export const water: ObstacleDef = { type: 'water', depth: 3, height: 0, kinds: ['steeplechase'], inside: { from: 0, maxSpeed: 7, water: true } };

import type { PropDef } from './types';

/** Bushes are soft: you can push through, but only at a trot. */
export const bush: PropDef = { id: 'bush', radius: 1.0, height: 0.9, solid: false, maxSpeed: 4.5 };
/** Dry desert scrub, the same. */
export const drybush: PropDef = { id: 'drybush', radius: 0.8, height: 0.7, solid: false, maxSpeed: 4.5 };
/** Swamp reeds: soft, slow going. */
export const reeds: PropDef = { id: 'reeds', radius: 1.6, height: 1.4, solid: false, maxSpeed: 4.5 };

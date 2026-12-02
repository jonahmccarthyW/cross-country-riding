import type { PropDef } from './types';

/** Low boulder: solid, but a big enough jump clears it. */
export const rock: PropDef = { id: 'rock', radius: 0.85, height: 0.55, solid: true };
/** Red desert rock, the same size. */
export const redrock: PropDef = { id: 'redrock', radius: 0.85, height: 0.55, solid: true };
/** Big mountain boulder: too high to jump. */
export const boulder: PropDef = { id: 'boulder', radius: 1.4, height: 1.6, solid: true };

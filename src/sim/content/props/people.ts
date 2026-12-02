import type { PropDef } from './types';

/** Spectators along the cross-country run-in. */
export const spectator: PropDef = { id: 'spectator', radius: 0.3, height: 1.8, solid: true };
/** The posts of the red and white flags at each end of a fence. Drawn with the fence. */
export const flagpost: PropDef = { id: 'flagpost', radius: 0.12, height: 3, solid: true };
/** Invisible blocks that make the grandstand and marquees solid (they're drawn by the scenery). */
export const building: PropDef = { id: 'building', radius: 1, height: 6, solid: true };

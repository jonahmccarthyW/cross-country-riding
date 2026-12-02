import { wholeFence, type ObstacleDef } from './types';

/** Sloping wedge, low in front and high at the back. */
export const ramp: ObstacleDef = { type: 'ramp', depth: 1.6, height: 0.85, kinds: ['xc'], solid: wholeFence };

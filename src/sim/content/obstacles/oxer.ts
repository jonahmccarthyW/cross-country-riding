import { wholeFence, type ObstacleDef } from './types';

/** Two rails a stride apart. */
export const oxer: ObstacleDef = { type: 'oxer', depth: 2, height: 0.8, kinds: ['steeplechase'], solid: wholeFence };

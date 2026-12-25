import { wholeFence, type ObstacleDef } from './types';

/** Only on missions (shared/coop.ts), so on no kind of race course. */
export const spikes: ObstacleDef = { type: 'spikes', depth: 0.9, height: 0.65, kinds: [], solid: wholeFence };

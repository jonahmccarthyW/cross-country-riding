import { wholeFence, type ObstacleDef } from './types';

/** Only on missions (shared/coop.ts), so on no kind of race course. */
export const battlement: ObstacleDef = { type: 'battlement', depth: 0.8, height: 0.7, kinds: [], solid: wholeFence };

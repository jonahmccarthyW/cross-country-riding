import { wholeFence, type ObstacleDef } from './types';

/** Only on missions (shared/coop.ts), so on no kind of race course. */
export const supplies: ObstacleDef = { type: 'supplies', depth: 1.4, height: 0.75, kinds: [], solid: wholeFence };

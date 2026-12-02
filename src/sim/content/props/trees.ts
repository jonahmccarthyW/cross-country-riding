import type { PropDef } from './types';

// Trunks are what the horse hits; the leaves are above its head.
export const oak: PropDef = { id: 'oak', radius: 0.45, height: 5, solid: true };
export const pine: PropDef = { id: 'pine', radius: 0.4, height: 5, solid: true };
export const birch: PropDef = { id: 'birch', radius: 0.3, height: 5, solid: true };
/** Pine with snow on it. */
export const snowpine: PropDef = { id: 'snowpine', radius: 0.4, height: 5, solid: true };
/** Bare dead tree (swamp). */
export const deadtree: PropDef = { id: 'deadtree', radius: 0.3, height: 4, solid: true };
/** Desert cactus: tall, solid. */
export const cactus: PropDef = { id: 'cactus', radius: 0.35, height: 2.5, solid: true };

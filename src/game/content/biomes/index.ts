// How each biome looks. To add a biome see src/sim/content/biomes/index.ts.
import type { BiomeId } from '../../../../shared/settings';
import { desert } from './desert';
import { forest } from './forest';
import { meadow } from './meadow';
import { mountain } from './mountain';
import { snow } from './snow';
import { swamp } from './swamp';
import type { BiomeLook } from './types';

export const BIOME_LOOKS: Record<BiomeId, BiomeLook> = { meadow, forest, swamp, mountain, snow, desert };
export type { BiomeLook } from './types';

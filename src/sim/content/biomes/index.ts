// Every biome. To add one: add its id to BIOME_IDS (shared/settings.ts), make a file here with its
// BiomeDef and one in src/game/content/biomes with its look, then add it to both lists.
import type { BiomeId } from '../../../../shared/settings';
import { desert } from './desert';
import { forest } from './forest';
import { meadow } from './meadow';
import { mountain } from './mountain';
import { snow } from './snow';
import { swamp } from './swamp';
import type { BiomeDef } from './types';

export const BIOMES: Record<BiomeId, BiomeDef> = { meadow, forest, swamp, mountain, snow, desert };
export type { BiomeDef } from './types';

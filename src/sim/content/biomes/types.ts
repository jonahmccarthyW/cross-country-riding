// What a biome is for the race: what's in its fields. One file per biome in this folder; index.ts
// lists them all. How it looks is in src/game/content/biomes.
import type { BiomeId } from '../../../../shared/settings';
import type { CourseFeatures } from '../../course';

export interface BiomeDef {
  id: BiomeId;
  features: CourseFeatures;
}

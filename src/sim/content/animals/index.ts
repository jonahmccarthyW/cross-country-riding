// Every animal. To add one: make a file with its AnimalDef (and a look in src/game/content/animals),
// then add it to this list. Which animals appear where is set by the biomes.
import type { AnimalDef } from './types';
import { wolf } from './wolf';

const ALL: AnimalDef[] = [wolf];

export const ANIMALS: Record<string, AnimalDef> = Object.fromEntries(ALL.map((d) => [d.id, d]));
export type { Animal, AnimalDef, AnimalWorld, SeenHorse, SpawnSpot } from './types';

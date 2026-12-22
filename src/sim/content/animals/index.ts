// Every animal. To add one: make a file with its AnimalDef (and a look in src/game/content/animals),
// then add it to this list. Which animals appear where is set by the biomes.
import { bear } from './bear';
import { coyote } from './coyote';
import { crocodile } from './crocodile';
import { cow, deer, fox, sheep, stag } from './herds';
import { man, woman } from './people';
import { duck, frog } from './pond';
import { rattlesnake } from './rattlesnake';
import type { AnimalDef } from './types';
import { wolf } from './wolf';

const ALL: AnimalDef[] = [wolf, coyote, bear, crocodile, rattlesnake, deer, stag, sheep, cow, fox, duck, frog, man, woman];

export const ANIMALS: Record<string, AnimalDef> = Object.fromEntries(ALL.map((d) => [d.id, d]));
export type { Animal, AnimalDef, AnimalWorld, SeenHorse, SpawnSpot } from './types';

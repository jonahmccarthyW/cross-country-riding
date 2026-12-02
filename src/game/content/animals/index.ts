// How each animal looks. To add one: make a file with its AnimalLook, then add it here.
import { bear } from './bear';
import { coyote } from './coyote';
import { crocodile } from './crocodile';
import { deer } from './deer';
import { rattlesnake } from './rattlesnake';
import type { AnimalLook } from './types';
import { wolf } from './wolf';

export const ANIMAL_LOOKS: Record<string, AnimalLook> = { wolf, coyote, bear, crocodile, rattlesnake, deer };
export type { AnimalLook } from './types';

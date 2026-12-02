// How each animal looks. To add one: make a file with its AnimalLook, then add it here.
import type { AnimalLook } from './types';
import { wolf } from './wolf';

export const ANIMAL_LOOKS: Record<string, AnimalLook> = { wolf };
export type { AnimalLook } from './types';

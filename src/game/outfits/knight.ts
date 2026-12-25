import { FINISHES, putOn } from '../../joust/armour';
import type { Outfit } from './sewing';

/** The jousting plate, with the shield on their back. */
export const knight: Outfit = (on, choice, armour) => [putOn(on, FINISHES[armour], choice, true).face];

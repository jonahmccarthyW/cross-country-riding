// The knights you meet in the tournament, in order, and what each one's armour is made of.
import type { HorseChoice } from '../../shared/horses';
import type { ArmourId } from '../../shared/kit';
import { DEFAULT_RIDER, type RiderChoice } from '../../shared/riders';

export interface Opponent {
  name: string;
  /** 0 .. 1 */
  skill: number;
  metal: ArmourId;
  horse: HorseChoice;
  rider: RiderChoice;
}

export const OPPONENTS: Opponent[] = [
  { name: 'Sir Rowan the Green', skill: 0.05, metal: 'steel', horse: { breed: 'quarter', coat: 'bay' }, rider: { ...DEFAULT_RIDER, silks: 'green', accent: 'yellow', pattern: 'stripes', skin: 's2' } },
  { name: 'Lady Isolde', skill: 0.3, metal: 'steel', horse: { breed: 'andalusian', coat: 'grey' }, rider: { ...DEFAULT_RIDER, silks: 'purple', accent: 'white', pattern: 'stars', skin: 's4', build: 'slim' } },
  { name: 'Sir Gideon the Gilded', skill: 0.55, metal: 'gilded', horse: { breed: 'warmblood', coat: 'chestnut' }, rider: { ...DEFAULT_RIDER, silks: 'white', accent: 'red', pattern: 'quartered', skin: 's1', build: 'broad' } },
  { name: 'The Black Knight', skill: 0.8, metal: 'black', horse: { breed: 'friesian', coat: 'black' }, rider: { ...DEFAULT_RIDER, silks: 'black', accent: 'red', pattern: 'diamond', skin: 's3', height: 'tall', build: 'broad' } },
];

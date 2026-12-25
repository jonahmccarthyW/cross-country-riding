// What a player carries and wears: a weapon and an outfit for races, and the colour of their armour. Shared by client and server
// (runtime code, only type imports, erasable TypeScript only).
import type { CourseKind } from './settings.ts';

export const ARMOURS = {
  steel: 'Steel',
  gilded: 'Gold',
  black: 'Black',
  red: 'Red',
  blue: 'Blue',
  green: 'Green',
  purple: 'Purple',
  pink: 'Pink',
  white: 'White',
} as const;
export type ArmourId = keyof typeof ARMOURS;

/** What a rider wears. Looks only: any of them goes with any weapon. */
export const OUTFITS = { rider: 'Rider', knight: 'Knight', wizard: 'Wizard', cowboy: 'Cowboy' } as const;
export type OutfitId = keyof typeof OUTFITS;

export interface Weapon {
  name: string;
  /** On the button. */
  verb: string;
  /** What it does, for the menu. */
  how: string;
  /** How far it reaches (m), and how straight ahead they must be: the cosine of the widest angle (−1 = all round). */
  reach: number;
  ahead: number;
  /** Seconds between uses. */
  cooldown: number;
  /** Seconds before it leaves your hand, and how fast it flies then (m/s). */
  delay: number;
  flies: number;
  /** Health it takes off a rider, out of 100: at none they come off. */
  damage: number;
  /** What the rider it hits is told. */
  done: string;
}

export const WEAPONS = {
  lasso: { name: 'Lasso', verb: 'LASSO', how: 'Ropes a rider ahead of you and pulls them off.', reach: 13, ahead: 0.7, cooldown: 7, delay: 0.4, flies: 24, damage: 100, done: 'LASSOED' },
  sword: { name: 'Sword', verb: 'SWORD', how: 'Hits a rider beside you. Two quick hits knock them off.', reach: 3.6, ahead: -1, cooldown: 1.5, delay: 0.2, flies: Infinity, damage: 50, done: 'HIT' },
  book: { name: 'Magic book', verb: 'FIREBALL', how: 'Throws a fireball a long way. Two quick hits knock them off.', reach: 32, ahead: 0.9, cooldown: 3.5, delay: 0.3, flies: 26, damage: 50, done: 'BURNED' },
  lance: { name: 'Lance', verb: 'LANCE', how: 'Knocks off a rider just in front of you.', reach: 5, ahead: 0.75, cooldown: 5, delay: 0.25, flies: Infinity, damage: 100, done: 'JOUSTED' },
  hammer: { name: 'War hammer', verb: 'HAMMER', how: 'Knocks off a rider beside you. Slow.', reach: 3.4, ahead: -1, cooldown: 6, delay: 0.32, flies: Infinity, damage: 100, done: 'HAMMERED' },
  bow: { name: 'Bow', verb: 'SHOOT', how: 'Shoots furthest, straight ahead. Two quick hits knock them off.', reach: 42, ahead: 0.96, cooldown: 3.5, delay: 0.3, flies: 55, damage: 50, done: 'SHOT' },
} as const satisfies Record<string, Weapon>;
export type WeaponId = keyof typeof WEAPONS;

/** Seconds from using a weapon to it reaching something `d` metres away. */
export const timeToHit = (id: WeaponId, d: number) => WEAPONS[id].delay + d / WEAPONS[id].flies;

export interface Kit {
  weapon: WeaponId;
  armour: ArmourId;
  outfit: OutfitId;
}

export const DEFAULT_KIT: Kit = { weapon: 'lasso', armour: 'steel', outfit: 'rider' };

/** The weapon carried in this kind of race: none in a steeplechase. */
export const weaponIn = (kind: CourseKind, kit: Kit): WeaponId | null => (kind === 'steeplechase' ? null : kit.weapon);

/** A kit there is, from anything. */
export function clampKit(raw: unknown): Kit {
  const { weapon, armour, outfit } = (raw && typeof raw === 'object' ? raw : {}) as { weapon?: unknown; armour?: unknown; outfit?: unknown };
  return {
    weapon: typeof weapon === 'string' && Object.hasOwn(WEAPONS, weapon) ? (weapon as WeaponId) : DEFAULT_KIT.weapon,
    armour: typeof armour === 'string' && Object.hasOwn(ARMOURS, armour) ? (armour as ArmourId) : DEFAULT_KIT.armour,
    outfit: typeof outfit === 'string' && Object.hasOwn(OUTFITS, outfit) ? (outfit as OutfitId) : DEFAULT_KIT.outfit,
  };
}

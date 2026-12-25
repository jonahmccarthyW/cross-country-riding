// How each kind of mob shows what it's doing: the names its animal's own looks and sounds use
// (src/game/content/animals), and how big it is for the marks round it.
import type { MobKind, MobMode } from '../../shared/coop';

export interface MobLook {
  /** What it's doing, by the animal's own name for it (others: idle). */
  modes: Partial<Record<MobMode, string>>;
  /** Times the size of its animal. */
  size: number;
  /** How high the marks over it are, and the mark on the ground round it (m). */
  tall: number;
  ring: number;
  /** Weapons reach this much further (m): its body does. */
  radius: number;
  /** Off the ground (m). */
  lift?: number;
}

const ON_FOOT: MobLook = { modes: { windup: 'windup', leap: 'strike', pin: 'strike', held: 'held' }, size: 1, tall: 2, ring: 0.9, radius: 0 };
const ON_HORSE = { windup: 'windup', leap: 'charge', recover: 'dazed', slam: 'slam' };

export const MOB_LOOKS: Record<MobKind, MobLook> = {
  wolf: { modes: { roam: 'stalk', windup: 'windup', leap: 'chase', pin: 'chase' }, size: 1, tall: 1.5, ring: 1, radius: 0 },
  // On dry land, not swimming low.
  crocodile: { modes: { windup: 'windup', leap: 'lunge' }, size: 1, tall: 1.5, ring: 1.7, radius: 0.5, lift: 0.3 },
  bull: { modes: { windup: 'paw', leap: 'charge' }, size: 1, tall: 2.3, ring: 1.7, radius: 0.5 },
  bear: { modes: { windup: 'rear', leap: 'charge' }, size: 2.1, tall: 3.6, ring: 2.6, radius: 2 },
  raider: ON_FOOT,
  soldier: ON_FOOT,
  shieldman: ON_FOOT,
  archer: ON_FOOT,
  champion: { modes: ON_HORSE, size: 1.08, tall: 3, ring: 2, radius: 0.8 },
  blackknight: { modes: ON_HORSE, size: 1.25, tall: 3.5, ring: 2.4, radius: 1 },
  // Drawn by Built.tsx.
  winch: { modes: {}, size: 1, tall: 3.4, ring: 1.7, radius: 0.6 },
  catapult: { modes: {}, size: 1, tall: 4.4, ring: 2.9, radius: 1.6 },
  banner: { modes: {}, size: 1, tall: 3, ring: 1.4, radius: 0.4 },
};

export const lookOfMob = (type: string): MobLook => MOB_LOOKS[type as MobKind];

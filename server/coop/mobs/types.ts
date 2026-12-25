// What a mob is to the fight. One file per kind in this folder; index.ts lists them all.
import type { Fight, Mob, Rider } from '../fight.ts';

export interface MobDef {
  /** With this many riders. */
  health(riders: number): number;
  /** How far its body reaches (m): weapons reach that much further. */
  radius: number;
  /** Room it keeps round itself (m). */
  room: number;
  /** How hard a hit knocks it back (m/s). 0: it stands its ground, unless it's caught winding up. */
  push: number;
  /** Seconds it's dazed after a hit, or a go at someone. */
  recover: number;
  /** A rope holds it still. */
  ropable?: boolean;
  /** This rider can't hurt it now. */
  guards?(m: Mob, by: Rider): boolean;
  /** One moment of its life, when it isn't dazed, held or dead. */
  act(f: Fight, m: Mob, dt: number): void;
}

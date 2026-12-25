// Ride Together: the missions, and what the server and the players' games tell each other about them.
// Shared by client and server (runtime code, only type imports, erasable TypeScript only).
// To add a mission: write its stages here; a new kind of goal also needs its rules in server/coop/goals, and a
// new kind of mob its ways in server/coop/mobs.
import type { WeaponId } from './kit.ts';
import type { BiomeId, SkyId } from './settings.ts';

export type MobKind = 'wolf' | 'crocodile' | 'bull' | 'bear';
export type GoalKind = 'pack' | 'gate' | 'wagon' | 'bulls' | 'boss';

export interface Stage {
  name: string;
  goal: GoalKind;
  biome: BiomeId;
  sky: SkyId;
  /** Half the field's width (m). */
  halfWidth: number;
  /** One line for the screen before it. */
  how: string;
  /** The most of each kind there can be at once. */
  pool: Partial<Record<MobKind, number>>;
}

export interface Mission {
  name: string;
  stages: Stage[];
}

export const WILD_RIDE: Mission = {
  name: 'The Wild Ride',
  stages: [
    { name: 'The Pack', goal: 'pack', biome: 'meadow', sky: 'day', halfWidth: 28, how: 'Beat the wolves. If one pins a friend, hit it off them.', pool: { wolf: 16 } },
    { name: 'The Gate', goal: 'gate', biome: 'forest', sky: 'fog', halfWidth: 26, how: 'One holds the rope, the rest guard them. Arms tire, so take turns.', pool: { wolf: 12 } },
    { name: 'The Wagon', goal: 'wagon', biome: 'swamp', sky: 'rain', halfWidth: 26, how: 'One pulls the wagon and can’t fight. The rest keep the crocodiles off it.', pool: { crocodile: 10 } },
    { name: 'The Cliff', goal: 'bulls', biome: 'mountain', sky: 'sunset', halfWidth: 18, how: 'One ropes a bull, another hits it while it’s held. Mind the edge.', pool: { bull: 5 } },
    { name: 'The Great Bear', goal: 'boss', biome: 'snow', sky: 'night', halfWidth: 28, how: 'Its front can’t be hurt. One draws it away, the others hit its back.', pool: { bear: 1, wolf: 10 } },
  ],
};

/** The kind in each place of a stage's pool: a mob's id is its place in this list. */
export const poolOf = (stage: Stage): MobKind[] => (Object.entries(stage.pool) as [MobKind, number][]).flatMap(([kind, n]) => Array<MobKind>(n).fill(kind));

// ---------- Where things are (m along the course, which is straight) ----------

export const COOP_LENGTH = 600;
/** The fight starts as the first rider gets here. */
export const FIGHT_FROM = 110;
/** Nobody gets past here until the job is done. */
export const BARRIER = 330;
/** Then there's a way through the middle, this far each side. */
export const GATE_HALF = 5;
export const GATE_POST = { x: 7, z: BARRIER - 8 };
export const WAGON_START = 140;
/** Everyone past here: on to the next stage. */
export const STAGE_END = 590;

// ---------- Fighting ----------

export interface CoopWeapon {
  /** How far a quick hit and a big one reach (m), and how straight ahead: the cosine of the widest angle. */
  reach: number;
  ahead: number;
  tap: number;
  big: number;
  /** A big hit gets everything this close to the target (sword: to you). */
  spread: number;
  how: string;
}

export const COOP_WEAPONS: Record<WeaponId, CoopWeapon> = {
  sword: { reach: 5, ahead: -1, tap: 1, big: 2, spread: 6, how: 'Tap to slash. Hold for a sweep all round you.' },
  lance: { reach: 7, ahead: 0.3, tap: 1, big: 4, spread: 0, how: 'Tap to jab. Hold for a charge: the hardest hit.' },
  book: { reach: 28, ahead: 0, tap: 1, big: 2, spread: 5, how: 'Tap for a firebolt from far off. Hold for one that explodes.' },
  lasso: { reach: 12, ahead: -0.3, tap: 1, big: 1, spread: 0, how: 'Tap to whip. Hold to rope: it slows, and holds a bull.' },
};

/** Seconds between hits. */
export const TAP_EVERY = 0.55;
export const BIG_EVERY = 0.9;
/** Held this long (s) it's a big hit; let go in the window and it's perfect. */
export const BIG_FROM = 0.5;
export const PERFECT: [number, number] = [0.6, 0.85];

/** How near you have to be (m) to take hold of a rope, and to help a friend up. */
export const GRAB_REACH = 9;
export const HELP_REACH = 5;
export const HELP_SPEED = 7;

// ---------- On the wire ----------

/** What a mob is doing. Its place in this list goes in the message. */
export const MOB_MODES = ['gone', 'roam', 'windup', 'leap', 'pin', 'recover', 'held', 'dead'] as const;
export type MobMode = (typeof MOB_MODES)[number];

/** id, x, z, heading, speed, mode (in MOB_MODES), share of its health left. */
export type MobWire = [number, number, number, number, number, number, number];

export const OK = 0;
export const PINNED = 1;
/** Holding the gate's rope, pulling the wagon, holding a bull. */
export const ROPE = 2;
export const PULL = 3;
export const HOLD = 4;
export const DOWN = 5;

/** id, health (0..100), state (OK...), the mob on them or that they hold (-1: none), how far they're helped up (0..1), seconds until they can take a rope. */
export type RiderWire = [number, number, number, number, number, number];

export interface GoalWire {
  /** Done: the way is open. */
  open: boolean;
  /** How far along the job is (0..1), or how well the wagon or bear is. */
  part: number;
  /** Wolf wave or bulls left, and out of how many. */
  n: number;
  of: number;
  /** What they look after (the wagon): x, z, heading. */
  ward?: [number, number, number];
}

export interface Award {
  name: string;
  what: string;
}

export type CoopServerMsg =
  /** Between stages: which is next, why, and how long until its 3-2-1. */
  | { t: 'coop-break'; why: 'intro' | 'clear' | 'retry'; stage: number; secs: number; note: string }
  /** Where everything is, `at` seconds into the fight. */
  | { t: 'coop'; at: number; mobs: MobWire[]; riders: RiderWire[]; goal: GoalWire }
  /** `by` hit this mob (or their horse kicked it, or it did nothing). */
  | { t: 'coop-hit'; by: number; mob: number; how: 'hit' | 'kill' | 'block' | 'kick'; team: boolean; counter: boolean; perfect: boolean }
  /** Rider `id` was hurt from (x, z). `shove`: hard enough to push their horse. */
  | { t: 'coop-hurt'; id: number; x: number; z: number; shove: boolean }
  /** `by` got `id` up, or off a mob. */
  | { t: 'coop-saved'; id: number; by: number }
  | { t: 'coop-end'; secs: number; tries: number; awards: Award[] };

export type CoopClientMsg =
  | { t: 'swing'; big: boolean; perfect: boolean; mob: number | null }
  /** Take the rope that's near, or let go of it. */
  | { t: 'grab' }
  /** Over the cliff. */
  | { t: 'fell' };

// Ride Together: the missions, and what the server and the players' games tell each other about them.
// Shared by client and server (runtime code, only type imports, erasable TypeScript only).
// To add a mission: write its stages here; a new kind of goal also needs its rules in server/coop/goals, and a
// new kind of mob its ways in server/coop/mobs.
import type { WeaponId } from './kit.ts';
import type { BiomeId, SkyId } from './settings.ts';

export type MobKind =
  | 'wolf' | 'crocodile' | 'bull' | 'bear'
  | 'raider' | 'soldier' | 'shieldman' | 'archer' | 'champion' | 'blackknight'
  /** Things to hit, that stay where they are. */
  | 'winch' | 'catapult' | 'banner';
export type GoalKind = 'pack' | 'gate' | 'wagon' | 'bulls' | 'boss' | 'raid' | 'catapults' | 'ram' | 'champions' | 'blackknight';

export interface Stage {
  name: string;
  goal: GoalKind;
  biome: BiomeId;
  sky: SkyId;
  /** Half the field's width (m). */
  halfWidth: number;
  /** What to do, in a few short steps: on the screen before it, and one by one on the ride in. */
  steps: string[];
  /** The most of each kind there can be at once. */
  pool: Partial<Record<MobKind, number>>;
  /** What's built there: a palisade across the way, a castle wall across it, or the castle's walls all round. */
  built: 'palisade' | 'wall' | 'castle';
  /** The fences to jump on the way in and out, by their type (src/sim/content/obstacles). */
  jumps: string[];
}

export interface Mission {
  name: string;
  stages: Stage[];
}

const FARM_JUMPS = ['log', 'hedge', 'table', 'oxer', 'ramp', 'hedge'];
const CASTLE_JUMPS = ['battlement', 'spikes', 'supplies', 'battlement', 'supplies', 'spikes'];

export const MISSIONS: Mission[] = [
  {
    name: 'The Wild Ride',
    stages: [
      { name: 'The Pack', goal: 'pack', biome: 'meadow', sky: 'day', halfWidth: 28, steps: ['Tap your weapon button to hit the wolves.', 'Wolf on a friend? Hit it off them.', 'Beat 3 waves of wolves.'], pool: { wolf: 16 }, built: 'palisade', jumps: FARM_JUMPS },
      { name: 'The Gate', goal: 'gate', biome: 'forest', sky: 'fog', halfWidth: 26, steps: ['There’s a winch on each side. Split up, one side each.', 'Keep hitting it to wind up the gate.', 'Wolves on a friend? Go and help.'], pool: { wolf: 12, winch: 2 }, built: 'palisade', jumps: FARM_JUMPS },
      { name: 'The Wagon', goal: 'wagon', biome: 'swamp', sky: 'rain', halfWidth: 26, steps: ['One of you: ride to the wagon and tap GRAB ROPE.', 'That rider pulls it to the gate.', 'Everyone else: hit the crocodiles.'], pool: { crocodile: 10 }, built: 'palisade', jumps: FARM_JUMPS },
      { name: 'The Cliff', goal: 'bulls', biome: 'mountain', sky: 'sunset', halfWidth: 18, steps: ['One of you: ride to a bull and tap GRAB ROPE.', 'Everyone else: hit that bull.', 'Stay away from the cliff edge.'], pool: { bull: 5 }, built: 'palisade', jumps: FARM_JUMPS },
      { name: 'The Great Bear', goal: 'boss', biome: 'snow', sky: 'night', halfWidth: 28, steps: ['One of you: stay in front, so it chases you.', 'Everyone else: hit its back.', 'Red mark? Get away from it.'], pool: { bear: 1, wolf: 10 }, built: 'palisade', jumps: FARM_JUMPS },
    ],
  },
  {
    name: 'The Siege',
    stages: [
      { name: 'The Raid', goal: 'raid', biome: 'meadow', sky: 'sunset', halfWidth: 28, steps: ['Men with torches want to burn the 3 houses.', 'Split up, and guard a house each.', 'Hit the torch men. Don’t lose 2 houses.'], pool: { raider: 14, soldier: 8 }, built: 'palisade', jumps: CASTLE_JUMPS },
      { name: 'The Catapults', goal: 'catapults', biome: 'meadow', sky: 'rain', halfWidth: 28, steps: ['Ride up to a catapult and tap GRAB ROPE.', 'Ride away and drag it till it falls apart.', 'Friends: guard the one pulling. Dodge the red circles.'], pool: { catapult: 3, shieldman: 6, archer: 6 }, built: 'wall', jumps: CASTLE_JUMPS },
      { name: 'The Ram', goal: 'ram', biome: 'forest', sky: 'fog', halfWidth: 24, steps: ['One of you: stay next to the ram, so it rolls.', 'Everyone else: hit anyone who comes near it.', 'Get it to the castle gate.'], pool: { raider: 8, shieldman: 5, archer: 6 }, built: 'wall', jumps: CASTLE_JUMPS },
      { name: 'The Two Champions', goal: 'champions', biome: 'meadow', sky: 'day', halfWidth: 26, steps: ['Two knights. Close together, nothing hurts them.', 'Hit one each, then ride away. He’ll follow you.', 'Once they’re far apart, hit them.'], pool: { champion: 2, soldier: 8 }, built: 'castle', jumps: CASTLE_JUMPS },
      { name: 'The Black Knight', goal: 'blackknight', biome: 'snow', sky: 'night', halfWidth: 28, steps: ['Red mark? He’s about to charge. Get out of his way.', 'Then hit him while he’s dizzy.', 'Glowing shield? Break both banners, one each side.'], pool: { blackknight: 1, banner: 2, soldier: 8 }, built: 'castle', jumps: CASTLE_JUMPS },
    ],
  },
];

/** A stage of a mission, by their places in the lists. */
export interface StageAt {
  mission: number;
  stage: number;
}
/** Is there such a stage? (`at` may be anything a client sent.) */
export const isStage = ({ mission, stage }: StageAt) => Number.isInteger(mission) && Number.isInteger(stage) && !!MISSIONS[mission]?.stages[stage];
export const stageAt = ({ mission, stage }: StageAt): Stage => MISSIONS[mission].stages[stage];

/** The kind in each place of a stage's pool: a mob's id is its place in this list. */
export const poolOf = (stage: Stage): MobKind[] => (Object.entries(stage.pool) as [MobKind, number][]).flatMap(([kind, n]) => Array<MobKind>(n).fill(kind));

// ---------- Where things are (m along the course, which is straight) ----------

export const COOP_LENGTH = 800;
/** The fight starts as the first rider gets here: till then it's a ride together. */
export const FIGHT_FROM = 260;
/** Nobody gets past here until the job is done. */
export const BARRIER = FIGHT_FROM + 220;
/** Then there's a way through the middle, this far each side. */
export const GATE_HALF = 5;
export const WAGON_START = FIGHT_FROM + 30;
/** Where the fences are: clear of the fight, which a horse won't jump in. */
export const JUMPS_AT = [45, 85, 125, 165, 205, 535, 585, 635, 685, 735];
/** Everyone past here: on to the next stage. */
export const STAGE_END = COOP_LENGTH - 10;

// ---------- Fighting ----------

export interface CoopWeapon {
  /** How far a quick hit and a big one reach (m), and how straight ahead: the cosine of the widest angle. */
  reach: number;
  ahead: number;
  tap: number;
  big: number;
  /** A big hit gets everything this close to the target... */
  spread: number;
  /** ...or to you... */
  round?: number;
  /** ...or this far along a straight line ahead of you (m). */
  line?: number;
  /** A big hit breaks shields. */
  breaks?: boolean;
  /** A big hit ropes it (bulls: `HOLD`): dragged in and held still, and everyone hits it twice as hard. */
  ropes?: boolean;
  /** Times as long between hits. */
  slow?: number;
  how: string;
}

export const COOP_WEAPONS: Record<WeaponId, CoopWeapon> = {
  sword: { reach: 5, ahead: -1, tap: 1, big: 2, spread: 0, round: 6, how: 'Fast, and all round you. Hold for a sweep.' },
  lance: { reach: 7, ahead: 0.3, tap: 1, big: 5, spread: 0, line: 14, breaks: true, how: 'Hold for a charge: runs through everything ahead and breaks shields.' },
  book: { reach: 28, ahead: 0, tap: 1, big: 2, spread: 5, how: 'Firebolts from far off. Hold for one that explodes.' },
  lasso: { reach: 16, ahead: -0.3, tap: 1, big: 1, spread: 0, ropes: true, how: 'Hold to rope one and drag it in. Friends hit it twice as hard.' },
  hammer: { reach: 5, ahead: -0.3, tap: 2, big: 3, spread: 0, round: 8, breaks: true, slow: 1.6, how: 'Slow but heavy. Hold to slam the ground: throws all of them back and breaks shields.' },
  bow: { reach: 42, ahead: 0.2, tap: 1, big: 3, spread: 0, how: 'Shoots the furthest. Hold for a strong shot: best for archers.' },
};

/** Seconds between hits. */
export const TAP_EVERY = 0.55;
export const BIG_EVERY = 0.9;
export const swingEvery = (weapon: WeaponId, big: boolean) => (big ? BIG_EVERY : TAP_EVERY) * (COOP_WEAPONS[weapon].slow ?? 1);
/** Held this long (s) it's a big hit; let go in the window and it's perfect. */
export const BIG_FROM = 0.5;
export const PERFECT: [number, number] = [0.6, 0.85];

/** How near you have to be (m) to take hold of a rope, and to help a friend up. */
export const GRAB_REACH = 9;
export const HELP_REACH = 5;
export const HELP_SPEED = 7;

// ---------- On the wire ----------

/** What a mob is doing. Its place in this list goes in the message. */
export const MOB_MODES = ['gone', 'roam', 'windup', 'leap', 'pin', 'recover', 'held', 'dead', 'slam'] as const;
export type MobMode = (typeof MOB_MODES)[number];

/** id, x, z, heading, speed, mode (in MOB_MODES), share of its health left, 1 if nothing can hurt it now. */
export type MobWire = [number, number, number, number, number, number, number, number];

export const OK = 0;
export const PINNED = 1;
/** Pulling the wagon, holding a bull. */
export const PULL = 2;
export const HOLD = 3;
export const DOWN = 4;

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
  /** What they look after (the wagon, houses...): x, z, heading, share of its health left. */
  wards?: [number, number, number, number][];
}

/** What comes down on a marked spot: a catapult's rock, arrows, burning arrows, a blow on the ground. */
export type DropKind = 'rock' | 'arrows' | 'fire' | 'slam';

export interface Award {
  name: string;
  what: string;
}

export type CoopServerMsg =
  /** Between stages: which is next, why, and how long until its 3-2-1. */
  | { t: 'coop-break'; why: 'intro' | 'clear' | 'retry'; mission: number; stage: number; secs: number; note: string }
  /** Where everything is, `at` seconds into the fight. */
  | { t: 'coop'; at: number; mobs: MobWire[]; riders: RiderWire[]; goal: GoalWire }
  /** `by` hit this mob (or their horse kicked it, or it did nothing). */
  | { t: 'coop-hit'; by: number; mob: number; how: 'hit' | 'kill' | 'block' | 'kick'; team: boolean; counter: boolean; perfect: boolean }
  /** Rider `id` was hurt from (x, z). `shove`: hard enough to push their horse. */
  | { t: 'coop-hurt'; id: number; x: number; z: number; shove: boolean }
  /** This comes down at (x, z), `r` round it, in `secs`, thrown from `from`. */
  | { t: 'coop-drop'; what: DropKind; x: number; z: number; r: number; secs: number; from: [number, number] }
  /** `by` got `id` up, or off a mob. */
  | { t: 'coop-saved'; id: number; by: number }
  | { t: 'coop-end'; mission: number; secs: number; tries: number; awards: Award[] };

export type CoopClientMsg =
  | { t: 'swing'; big: boolean; perfect: boolean; mob: number | null }
  /** Take the rope that's near, or let go of it. */
  | { t: 'grab' }
  /** A fence jumped well. */
  | { t: 'jumped' }
  /** Host only, in the lobby: which mission, and the stage to start at. */
  | ({ t: 'mission' } & StageAt)
  /** From the lobby into the mission that's on, or back into it. */
  | { t: 'jump-in' }
  /** Over the cliff. */
  | { t: 'fell' };

// What an animal is: where it starts and how it behaves. One file per animal in this folder;
// index.ts lists them all. Behaviour runs in the race sim (fixed steps), so it's the same on every
// phone for the same course and inputs.
import type { Course, Obstacle } from '../../course';
import type { Rng } from '../../rng';

/** One animal in a race. */
export interface Animal {
  type: string;
  id: number;
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** Where it started (it goes back there to rest). */
  homeX: number;
  homeZ: number;
  /** What it's doing; each animal has its own modes ('idle', 'chase', 'flee'...). */
  mode: string;
  /** Seconds left in this mode (meaning depends on the mode). */
  timer: number;
  /** The id of the horse it's after (see SeenHorse), or -1. */
  target: number;
  /** Seconds before it can do its thing (bite, charge...) again. */
  cooldown: number;
  /** Animals that start together (a pack, a herd) share a group. */
  group: number;
  /** How frightened it is: 0 calm, 1 runs. Rises near a horse, and spreads through a herd. */
  alarm: number;
  /** Its own character, 0.75 (bold) to 1.25 (nervous): no two react at the same moment. */
  nerve: number;
  /** Where it's walking to. */
  goalX: number;
  goalZ: number;
  /** Height above the ground or water (birds in flight). */
  alt: number;
  /** The water it lives in, if it does. */
  water?: Water;
  /** Kicked by a horse: it doesn't get up again. */
  killed?: boolean;
  /** A person holding up a sign: which one (0, 1...). */
  sign?: number;
  /** Ride Together: the server moves it. Not there now; share of its health left (below); about to spring; how big (1: as usual). */
  remote?: boolean;
  hidden?: boolean;
  health?: number;
  /** Nothing can hurt it now. */
  safe?: boolean;
  winding?: boolean;
  size?: number;
}

/** A stretch of water an animal stays in, measured across and along its fence (see acrossFence). */
export interface Water {
  fence: Obstacle;
  /** Half its width. */
  half: number;
  z0: number;
  z1: number;
  /** Height of its surface. */
  y: number;
}

/** A horse the animals can see. horses[0] is always this player's own horse. */
export interface SeenHorse {
  /** 0 for this player's own horse; the others keep the same number all race. */
  id: number;
  x: number;
  z: number;
  heading: number;
  speed: number;
  /** Height of its hooves above the ground. */
  air: number;
  /** Rider thrown off (animals leave it alone). */
  down: boolean;
}

/** What an animal knows about the race, and what it can do to this player's horse. */
export interface AnimalWorld {
  course: Course;
  horses: SeenHorse[];
  animals: Animal[];
  rng: Rng;
  time: number;
  /** Is my horse in water right now? */
  inWater: boolean;
  /** Is this a kind that hunts? */
  hunts(a: Animal): boolean;
  /** Bitten: a stumble, lost speed and this much health (out of 100). */
  bite(a: Animal, damage: number): void;
  /** The rider is thrown off (back to the last checkpoint). */
  throwOff(cause: string): void;
  /** The horse shies away from this animal. */
  spook(a: Animal): void;
  /** The horse rears up and stands a moment. */
  rear(cause: string): void;
  /** Show a warning on the HUD. */
  alert(text: string): void;
}

export interface SpawnSpot {
  x: number;
  z: number;
  heading: number;
  group: number;
  water?: Water;
  sign?: number;
  remote?: boolean;
  size?: number;
}

export interface AnimalDef {
  id: string;
  /** Body radius (m) for contact with the horse. */
  radius: number;
  /** The horse bumps into it (it can't ride through). */
  solid: boolean;
  /** Where they start on this course; `perKm` is how many groups per km (set by the biome). */
  spawn(course: Course, rng: Rng, perKm: number): SpawnSpot[];
  /** Hunts: other animals run from it when it's on the move. */
  hunts?: boolean;
  /** HUD note with one coming up, for those to keep well clear of. */
  ahead?: string;
  /** One sim step. */
  update(a: Animal, w: AnimalWorld, dt: number): void;
  /** You're back on after being thrown: settle down (default: back to its spot, idle). */
  calm?(a: Animal): void;
  /** Once knocked down it doesn't get up again. */
  staysDown?: boolean;
  /** Up again after being knocked down by a weapon. */
  comesRound?(a: Animal, w: AnimalWorld): void;
  /** Too dangerous for the horse to kick: you have to keep clear of it. */
  tough?: boolean;
  /** My horse bumped into it (solid animals). */
  bumped?(a: Animal, w: AnimalWorld): void;
}

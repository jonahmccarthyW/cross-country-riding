// What an animal is: where it starts and how it behaves. One file per animal in this folder;
// index.ts lists them all. Behaviour runs in the race sim (fixed steps), so it's the same on every
// phone for the same course and inputs.
import type { Course } from '../../course';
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
  /** Index into AnimalWorld.horses of the horse it's after, or -1. */
  target: number;
  /** Seconds before it can do its thing (bite, charge...) again. */
  cooldown: number;
  /** Animals that start together (a pack, a herd) share a group. */
  group: number;
}

/** A horse the animals can see. horses[0] is always this player's own horse. */
export interface SeenHorse {
  x: number;
  z: number;
  heading: number;
  speed: number;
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
  /** Bitten: a stumble and lost speed; `throws`: a second bite soon after throws the rider. */
  bite(a: Animal, throws: boolean): void;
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
}

export interface AnimalDef {
  id: string;
  /** Body radius (m) for contact with the horse. */
  radius: number;
  /** The horse bumps into it (it can't ride through). */
  solid: boolean;
  /** Where they start on this course; `perKm` is how many groups per km (set by the biome). */
  spawn(course: Course, rng: Rng, perKm: number): SpawnSpot[];
  /** One sim step. */
  update(a: Animal, w: AnimalWorld, dt: number): void;
  /** You're back on after being thrown: settle down (default: back to its spot, idle). */
  calm?(a: Animal): void;
  /** My horse kicked it (if it can be kicked away). */
  kicked?(a: Animal, w: AnimalWorld): void;
  /** My horse bumped into it (solid animals). */
  bumped?(a: Animal, w: AnimalWorld): void;
}

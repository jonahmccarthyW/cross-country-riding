import type * as THREE from 'three';
import type { Animal } from '../../../sim/content/animals';
import type { Racer } from './signs';

/** Clips the animal models have (each has some of them). */
export type Clip = 'idle' | 'eat' | 'walk' | 'run' | 'attack' | 'jump' | 'cheer';

/** How an animal looks: its model (public/models/animals), its size, and which clip to play when. */
export interface AnimalLook {
  model: string;
  /** Size in metres: standing height, or nose to tail if `long`. */
  size: number;
  long?: boolean;
  /** Speeds (m/s) its walk and run look right at. */
  walkAt?: number;
  runAt?: number;
  /** A clip for what it's doing, in place of the usual ones (standing, eating, walking, running by speed). */
  clip?(a: Animal): Clip | null;
  /** Extra pose each frame (floating low, rearing up...); the model is already in place. `t`: seconds since the race began. */
  pose?(model: THREE.Object3D, a: Animal, t: number): void;
  /** The same, once its clip has moved its bones. */
  after?(model: THREE.Object3D, a: Animal, t: number, dt: number): void;
  /** What's done to the model's hard edges: shaded smoothly, rounded out too (for those seen up close: four times
   *  as much to draw), or nothing. Left out: rounded if the model's simple enough. */
  finish?: 'smooth' | 'round' | 'none';
  /** Changes the model itself, once, while it's standing. */
  rebuild?(model: THREE.Object3D): void;
  /** Colour of a part of its skin: change `c` for a vertex at (x, y, z), in metres. */
  recolour?(c: THREE.Color, x: number, y: number, z: number, variant: number): void;
  /** How many different colourings there are (`variant` 0, 1...). Default 1. */
  variants?: number;
  /** Finish one animal's own copy of the model, once (a sign to hold). */
  dress?(model: THREE.Object3D, a: Animal, racers: Racer[]): void;
  /** Extra parts, added to the model (wings, a wake); `pose` can find them by name. */
  extras?(): THREE.Object3D[];
}

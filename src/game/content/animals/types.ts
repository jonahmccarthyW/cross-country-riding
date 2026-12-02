import type * as THREE from 'three';
import type { Animal } from '../../../sim/content/animals';

/**
 * How an animal looks: a model template built once (facing +z, feet at y = 0) that's cloned for each
 * animal. Legs are objects named leg0..leg3 (front left, front right, back left, back right) pivoting
 * at the hip; they swing with its speed.
 */
export interface AnimalLook {
  build(): THREE.Group;
  /** Metres covered per stride (legs swing once). */
  stride: number;
  /** Extra pose each frame (lying down, rearing, opening jaws...); `t` is seconds since the race began. */
  pose?(model: THREE.Group, a: Animal, t: number): void;
  /** Height above the ground (e.g. a crocodile floats low in the water). Default 0. */
  lift?: number;
}

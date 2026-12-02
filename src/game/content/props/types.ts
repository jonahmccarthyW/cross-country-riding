import type * as THREE from 'three';
import type { Prop } from '../../../sim/content/props';

/** How a kind of prop looks: one or more instanced meshes. */
export interface PropLook {
  parts: {
    geometry: THREE.BufferGeometry;
    /** Colour per prop (multiplies the vertex colours). Default: a little lighter or darker by `shade`. */
    colour?: (p: Prop, index: number) => THREE.Color;
    castShadow?: boolean;
    doubleSide?: boolean;
  }[];
}

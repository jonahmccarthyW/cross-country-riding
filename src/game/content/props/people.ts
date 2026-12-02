import * as THREE from 'three';
import { box, build, ico } from '../../lowpoly';
import type { PropLook } from './types';

export const SHIRT_COLOURS = ['#d33b3b', '#2f6fd1', '#f2c230', '#2e9e5b', '#ffffff', '#ef7d2d', '#7b4fc9', '#1f2a44', '#e85d9a', '#9bd3e8'].map((c) => new THREE.Color(c));
export const SKIN = ['#f1c9a5', '#e0ac85', '#c68b62', '#8d5a3b', '#f5d6bd'].map((c) => new THREE.Color(c));

/** Spectator, facing +z: legs and head take the skin colour, the shirt its own. */
export function personGeometry(): THREE.BufferGeometry {
  return build(
    [
      { geo: box(0.32, 0.8, 0.22), color: '#2d3440', at: [0, 0.4, 0] },
      { geo: ico(0.14), color: '#e0b08a', at: [0, 1.56, 0] },
    ],
    0.04,
  );
}
export function shirtGeometry(): THREE.BufferGeometry {
  return build(
    [
      { geo: box(0.44, 0.62, 0.26), color: '#ffffff', at: [0, 1.12, 0] },
      { geo: box(0.12, 0.5, 0.12), color: '#ffffff', at: [0.28, 1.12, 0] },
      { geo: box(0.12, 0.5, 0.12), color: '#ffffff', at: [-0.28, 1.12, 0] },
    ],
    0.03,
  );
}

const pick = (list: THREE.Color[], n: number) => list[((n % list.length) + list.length) % list.length];

export const spectator: PropLook = {
  parts: [
    { geometry: personGeometry(), colour: (_, i) => pick(SKIN, i * 7) },
    { geometry: shirtGeometry(), colour: (_, i) => pick(SHIRT_COLOURS, i * 3 + 1) },
  ],
};

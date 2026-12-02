// Props from the other biomes: snowy pines, dead trees, cacti, red rocks, boulders, scrub, reeds.
import * as THREE from 'three';
import { build, cone, cyl, ico } from '../../lowpoly';
import type { PropLook } from './types';

const TRUNK = '#5b4028';

export const snowpine: PropLook = {
  parts: [
    {
      geometry: build([
        { geo: cyl(0.22, 0.16, 1.6), color: TRUNK, at: [0, 0.8, 0] },
        { geo: cone(1.7, 2.6), color: '#2c5a30', at: [0, 2.4, 0] },
        { geo: cone(1.45, 0.9), color: '#f2f6fa', at: [0, 3.25, 0] },
        { geo: cone(1.35, 2.2), color: '#2f6034', at: [0, 3.6, 0], rotY: 0.4 },
        { geo: cone(1.1, 0.8), color: '#f2f6fa', at: [0, 4.35, 0], rotY: 0.4 },
        { geo: cone(0.95, 1.8), color: '#336838', at: [0, 4.8, 0], rotY: 0.8 },
        { geo: cone(0.6, 0.9), color: '#f7fafc', at: [0, 5.4, 0], rotY: 0.8 },
      ]),
    },
  ],
};

export const deadtree: PropLook = {
  parts: [
    {
      geometry: build([
        { geo: cyl(0.25, 0.12, 3.6), color: '#4a3d30', at: [0, 1.8, 0] },
        { geo: cyl(0.1, 0.05, 1.6), color: '#4a3d30', at: [0.5, 2.9, 0], rotZ: -0.8 },
        { geo: cyl(0.09, 0.04, 1.3), color: '#4a3d30', at: [-0.45, 3.2, 0.1], rotZ: 0.9 },
        { geo: cyl(0.07, 0.03, 1.0), color: '#4a3d30', at: [0.1, 3.4, -0.4], rotX: 0.8 },
      ]),
    },
  ],
};

export const cactus: PropLook = {
  parts: [
    {
      geometry: build([
        { geo: cyl(0.3, 0.26, 2.4, 8), color: '#4f7f3a', at: [0, 1.2, 0] },
        { geo: ico(0.27, 1), color: '#4f7f3a', at: [0, 2.4, 0] },
        { geo: cyl(0.16, 0.14, 0.7, 7), color: '#4b7a37', at: [0.42, 1.1, 0], rotZ: Math.PI / 2 },
        { geo: cyl(0.15, 0.13, 0.8, 7), color: '#4b7a37', at: [0.72, 1.45, 0] },
        { geo: cyl(0.14, 0.12, 0.5, 7), color: '#4b7a37', at: [-0.35, 1.5, 0], rotZ: Math.PI / 2 },
        { geo: cyl(0.13, 0.11, 0.6, 7), color: '#4b7a37', at: [-0.58, 1.78, 0] },
      ]),
    },
  ],
};

export const redrock: PropLook = {
  parts: [
    {
      geometry: build(
        [
          { geo: new THREE.DodecahedronGeometry(0.7), color: '#b0643d', at: [0, 0.2, 0], scale: [1.2, 0.7, 0.9] },
          { geo: new THREE.DodecahedronGeometry(0.35), color: '#9b5534', at: [0.7, 0.1, 0.3] },
        ],
        0.12,
      ),
    },
  ],
};

export const boulder: PropLook = {
  parts: [
    {
      geometry: build(
        [
          { geo: new THREE.DodecahedronGeometry(1.4), color: '#85837c', at: [0, 0.7, 0], scale: [1, 0.85, 0.95] },
          { geo: new THREE.DodecahedronGeometry(0.6), color: '#76746e', at: [1.1, 0.3, 0.4] },
        ],
        0.14,
      ),
    },
  ],
};

export const drybush: PropLook = {
  parts: [
    {
      geometry: build([
        { geo: ico(0.6), color: '#8a8a4e', at: [0, 0.4, 0] },
        { geo: ico(0.45), color: '#9a8f55', at: [0.5, 0.3, 0.15] },
        { geo: ico(0.4), color: '#7c7a44', at: [-0.45, 0.28, -0.1] },
      ]),
    },
  ],
};

/** A clump of reeds (soft). */
export const reeds: PropLook = {
  parts: [
    {
      geometry: build(
        Array.from({ length: 14 }, (_, i) => {
          const a = i * 2.4;
          const r = 0.3 + (i % 4) * 0.3;
          return { geo: cone(0.05, 1.1 + (i % 3) * 0.35, 3), color: i % 2 ? '#6f8f3a' : '#7d9a45', at: [Math.cos(a) * r, 0.6, Math.sin(a) * r] as [number, number, number] };
        }),
      ),
    },
  ],
};

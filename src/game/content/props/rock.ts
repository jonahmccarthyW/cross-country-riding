import * as THREE from 'three';
import { build } from '../../lowpoly';
import type { PropLook } from './types';

export const rock: PropLook = {
  parts: [
    {
      geometry: build(
        [
          { geo: new THREE.DodecahedronGeometry(0.7), color: '#8b8a82', at: [0, 0.2, 0], scale: [1.2, 0.65, 0.9] },
          { geo: new THREE.DodecahedronGeometry(0.35), color: '#7d7c75', at: [0.7, 0.1, 0.3] },
        ],
        0.12,
      ),
    },
  ],
};

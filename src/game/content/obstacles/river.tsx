import { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RIVER_DEPTH, RIVER_SURFACE } from '../../../sim/content/obstacles/river';
import { createRng, range } from '../../../sim/rng';
import { tex } from '../../textures';
import { Water } from '../../Water';
import type { FenceStyle, ObstacleLook } from './types';

/** Reeds in clumps along both banks, leaving the lane clear. */
function bankReeds(w: number, d: number, seed: number): THREE.BufferGeometry {
  const rng = createRng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (let i = 0; i < 260; i++) {
    const x = range(rng, -w / 2, w / 2);
    if (Math.abs(x) < 7) continue;
    const bank = rng() < 0.5 ? -1 : 1;
    const z = bank * (d / 2 + range(rng, -0.6, 0.8));
    const h = range(rng, 0.6, 1.5);
    const g = new THREE.ConeGeometry(0.035, h, 3);
    g.deleteAttribute('uv');
    m.compose(new THREE.Vector3(x, h / 2 - 0.15, z), q.setFromEuler(e.set(range(rng, -0.2, 0.2), 0, range(rng, -0.2, 0.2))), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    parts.push(g.toNonIndexed());
  }
  const geo = mergeGeometries(parts)!;
  geo.computeVertexNormals();
  return geo;
}

const crossing: FenceStyle = {
  name: 'The River',
  made: 'water',
  Mesh: ({ o, w, look }) => {
    const d = o.depth;
    const reedMesh = useMemo(() => bankReeds(w, d, Math.floor(o.z * 5)), [o, w, d]);
    return (
      <group>
        <mesh rotation-x={-Math.PI / 2} position={[0, -RIVER_DEPTH + 0.02, 0]}>
          <planeGeometry args={[w, d + 1]} />
          <meshLambertMaterial map={tex('earth', Math.round(w / 3), 3)} color="#6b5a40" />
        </mesh>
        <Water simple={look.simple} w={w} d={d + 0.6} y={RIVER_SURFACE} />
        <mesh geometry={reedMesh}>
          <meshLambertMaterial color="#6f8f3a" flatShading />
        </mesh>
      </group>
    );
  },
};

export const river: ObstacleLook = { styles: [crossing], top: () => 0 };

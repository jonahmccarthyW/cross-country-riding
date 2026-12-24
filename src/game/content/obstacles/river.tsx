import { useMemo } from 'react';
import { RIVER_SURFACE } from '../../../sim/content/obstacles/river';
import { range } from '../../../sim/rng';
import { tex } from '../../textures';
import { BED } from '../../Track';
import { Water } from '../../Water';
import { reeds } from './parts';
import type { FenceStyle, ObstacleLook } from './types';

const crossing: FenceStyle = {
  name: 'The River',
  made: 'water',
  Mesh: ({ o, w, look }) => {
    const d = o.depth;
    // Along both banks, leaving the lane clear.
    const reedMesh = useMemo(
      () =>
        reeds(Math.floor(o.z * 5), 260, (rng) => {
          const x = range(rng, -w / 2, w / 2);
          return Math.abs(x) < 7 ? null : [x, (rng() < 0.5 ? -1 : 1) * (d / 2 + range(rng, -0.6, 0.8))];
        }),
      [o, w, d],
    );
    return (
      <group>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.07, 0]}>
          <planeGeometry args={[w, d + 1.8]} />
          <meshLambertMaterial map={tex('earth', Math.round(w / 3), 3)} color="#6b5a40" {...BED} />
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

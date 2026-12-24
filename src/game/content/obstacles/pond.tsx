import { useMemo } from 'react';
import { POND_ENTRY, POND_SURFACE } from '../../../sim/content/obstacles/pond';
import { range } from '../../../sim/rng';
import { tex } from '../../textures';
import { barStyles } from './bars';
import { Box, reeds } from './parts';
import { BED } from '../../Track';
import { Water } from '../../Water';
import type { ObstacleLook } from './types';

export const pond: ObstacleLook = {
  styles: barStyles({ boxes: 'The Lake', bark: 'Duck Pond', woodpile: 'Beaver Dam', straw: 'Harvest Splash' }, ({ o, w, look, Bar }) => {
    const d = o.depth;
    const waterDepth = d - POND_ENTRY;
    // Along both sides only, so the way in and out stays clear.
    const reedMesh = useMemo(
      () => reeds(Math.floor(o.z * 7), 60, (rng) => [(rng() < 0.5 ? -1 : 1) * (w / 2 + range(rng, 0.2, 1)), range(rng, 0.6 - waterDepth / 2, waterDepth / 2 - 0.4)]),
      [o, w, waterDepth],
    );
    return (
      <group>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.06, POND_ENTRY / 2]} receiveShadow={look.shadows}>
          <planeGeometry args={[w + 2, waterDepth + 1.5]} />
          <meshLambertMaterial map={tex('earth', Math.round(w / 2), 4)} color="#8a7a5e" {...BED} />
        </mesh>
        <Water simple={look.simple} w={w} d={waterDepth} y={POND_SURFACE} z={POND_ENTRY / 2} />
        <mesh geometry={reedMesh} position-z={POND_ENTRY / 2}>
          <meshLambertMaterial color="#6f8f3a" flatShading />
        </mesh>
        <group position-z={-d / 2 + POND_ENTRY / 2}>
          <Bar w={w} d={POND_ENTRY} h={o.height} look={look} />
        </group>
        <Box size={[w, 0.18, 0.3]} at={[0, 0.09, d / 2]} map={tex('planks', Math.round(w / 2), 0.5)} look={look} />
      </group>
    );
  }),
};

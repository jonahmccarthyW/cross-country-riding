import { useMemo } from 'react';
import { POND_ENTRY, POND_SURFACE } from '../../../sim/content/obstacles/pond';
import { tex } from '../../textures';
import { Box, Log, reeds, Water } from './parts';
import type { ObstacleLook } from './types';

export const pond: ObstacleLook = {
  Mesh: ({ o, w, look }) => {
    const d = o.depth;
    const h = o.height;
    const waterDepth = d - POND_ENTRY;
    const reedMesh = useMemo(() => reeds(w, waterDepth, Math.floor(o.z * 7)), [o, w, waterDepth]);
    return (
      <group>
        <mesh rotation-x={-Math.PI / 2} position={[0, 0.06, POND_ENTRY / 2]} receiveShadow={look.shadows}>
          <planeGeometry args={[w + 2, waterDepth + 1.5]} />
          <meshLambertMaterial map={tex('earth', Math.round(w / 2), 4)} color="#8a7a5e" />
        </mesh>
        <Water w={w} d={waterDepth} y={POND_SURFACE} z={POND_ENTRY / 2} opacity={0.85} />
        <mesh geometry={reedMesh} position-z={POND_ENTRY / 2}>
          <meshLambertMaterial color="#6f8f3a" flatShading />
        </mesh>
        <Log w={w} r={h / 2} y={h / 2} z={-d / 2 + POND_ENTRY / 2} look={look} />
        <Box size={[w, 0.18, 0.3]} at={[0, 0.09, d / 2]} map={tex('planks', Math.round(w / 2), 0.5)} look={look} />
      </group>
    );
  },
};

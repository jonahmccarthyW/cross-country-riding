import { useMemo } from 'react';
import { tex } from '../../textures';
import { Box, brushTop } from './parts';
import type { ObstacleLook } from './types';

export const hedge: ObstacleLook = {
  Mesh: ({ o, w, look }) => {
    const d = o.depth;
    const h = o.height;
    const top = useMemo(() => brushTop(w, d, h, Math.floor(o.z * 13)), [o, w, d, h]);
    return (
      <group>
        <Box size={[w, h - 0.15, d]} at={[0, (h - 0.15) / 2, 0]} map={tex('brush', Math.round(w / 1.2), 1)} look={look} />
        <mesh geometry={top} castShadow={look.shadows} receiveShadow={look.shadows}>
          <meshLambertMaterial color="#3f7d34" flatShading />
        </mesh>
        {/* Timber frame at the foot */}
        <Box size={[w + 0.1, 0.2, 0.12]} at={[0, 0.1, -d / 2 - 0.02]} map={tex('planks', Math.round(w / 2), 0.25)} look={look} />
      </group>
    );
  },
};

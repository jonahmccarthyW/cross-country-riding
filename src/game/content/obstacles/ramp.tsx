import { useMemo } from 'react';
import * as THREE from 'three';
import { tex } from '../../textures';
import { Box, wedge } from './parts';
import type { ObstacleLook } from './types';

export const ramp: ObstacleLook = {
  Mesh: ({ o, w, look }) => {
    const d = o.depth;
    const h = o.height;
    const shape = useMemo(() => wedge(w, -d / 2, d / 2, 0.35, h, -0.3), [w, d, h]);
    return (
      <group>
        <mesh geometry={shape} castShadow={look.shadows} receiveShadow={look.shadows}>
          <meshLambertMaterial map={tex('planks')} side={THREE.DoubleSide} />
        </mesh>
        <Box size={[w, 0.18, 0.35]} at={[0, h + 0.05, d / 2 - 0.18]} map={tex('brush', Math.round(w / 1.2), 0.3)} look={look} />
      </group>
    );
  },
};

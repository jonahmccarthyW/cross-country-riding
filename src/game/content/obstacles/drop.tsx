import { useMemo } from 'react';
import * as THREE from 'three';
import { DROP_HEIGHT } from '../../../sim/content/obstacles/drop';
import { tex } from '../../textures';
import { dropMound, Log } from './parts';
import type { ObstacleLook } from './types';

export const drop: ObstacleLook = {
  Mesh: ({ o, w, look }) => {
    const shape = useMemo(() => dropMound(o), [o]);
    return (
      <group>
        <mesh geometry={shape} castShadow={look.shadows} receiveShadow={look.shadows}>
          <meshLambertMaterial map={tex('grass')} side={THREE.DoubleSide} />
        </mesh>
        <Log w={w} r={o.height / 2} y={DROP_HEIGHT + o.height / 2} look={look} />
      </group>
    );
  },
  top: (o) => DROP_HEIGHT + o.height,
};

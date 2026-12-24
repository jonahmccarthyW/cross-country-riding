import { useMemo } from 'react';
import * as THREE from 'three';
import { DROP_HEIGHT } from '../../../sim/content/obstacles/drop';
import { tex } from '../../textures';
import { barStyles } from './bars';
import { dropMound } from './parts';
import type { ObstacleLook } from './types';

export const drop: ObstacleLook = {
  styles: barStyles({ bark: 'The Big Drop', woodpile: "Logger's Leap", straw: "Haymaker's Drop", boxes: 'Lookout Drop' }, ({ o, w, look, Bar }) => {
    const shape = useMemo(() => dropMound(o), [o]);
    return (
      <group>
        <mesh geometry={shape} castShadow={look.shadows} receiveShadow={look.shadows}>
          <meshLambertMaterial map={tex('grass')} side={THREE.DoubleSide} />
        </mesh>
        <group position-y={DROP_HEIGHT}>
          <Bar w={w} d={o.depth} h={o.height} look={look} />
        </group>
      </group>
    );
  }),
  top: (o) => DROP_HEIGHT + o.height,
};

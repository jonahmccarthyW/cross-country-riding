import { tex } from '../../textures';
import { Water } from './parts';
import type { ObstacleLook } from './types';

export const water: ObstacleLook = {
  Mesh: ({ o, w, look }) => (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 0]} receiveShadow={look.shadows}>
        <planeGeometry args={[w + 0.6, o.depth + 0.6]} />
        <meshLambertMaterial map={tex('earth', Math.round(w / 2), 2)} />
      </mesh>
      <Water w={w} d={o.depth} y={0.05} />
    </group>
  ),
};

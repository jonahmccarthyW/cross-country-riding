import { tex } from '../../textures';
import { Box } from './parts';
import type { ObstacleLook } from './types';

export const ditch: ObstacleLook = {
  Mesh: ({ o, w, look }) => (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.07, 0]} receiveShadow={look.shadows}>
        <planeGeometry args={[w, o.depth]} />
        <meshLambertMaterial map={tex('earth', Math.round(w / 2), 1)} color="#7a6650" />
      </mesh>
      <Box size={[w, 0.12, 0.15]} at={[0, 0.06, -o.depth / 2]} map={tex('planks', Math.round(w / 2), 0.25)} look={look} />
      <Box size={[w, 0.12, 0.15]} at={[0, 0.06, o.depth / 2]} map={tex('planks', Math.round(w / 2), 0.25)} look={look} />
    </group>
  ),
};

import { tex } from '../../textures';
import { Box } from './parts';
import type { ObstacleLook } from './types';

export const table: ObstacleLook = {
  Mesh: ({ o, w, look }) => {
    const d = o.depth;
    const h = o.height;
    return (
      <group>
        <Box size={[w, 0.12, d]} at={[0, h - 0.06, 0]} map={tex('planks', Math.round(w / 2), 1)} look={look} />
        <Box size={[w, h - 0.12, 0.1]} at={[0, (h - 0.12) / 2, -d / 2 + 0.05]} map={tex('planks', Math.round(w / 2), 1)} color="#c9b8a0" look={look} />
        <Box size={[w, h - 0.12, 0.1]} at={[0, (h - 0.12) / 2, d / 2 - 0.05]} map={tex('planks', Math.round(w / 2), 1)} color="#c9b8a0" look={look} />
      </group>
    );
  },
};

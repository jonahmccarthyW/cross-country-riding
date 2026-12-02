import { tex } from '../../textures';
import { Box } from './parts';
import type { ObstacleLook } from './types';

export const bank: ObstacleLook = {
  Mesh: ({ o, w, look }) => {
    const d = o.depth;
    const h = o.height;
    return (
      <group>
        <Box size={[w, h + 1, d]} at={[0, (h - 1) / 2, 0]} map={tex('earth', Math.round(w / 2), 1)} look={look} />
        <Box size={[w, 0.05, d]} at={[0, h + 0.02, 0]} map={tex('grass', w / 6, d / 6)} look={look} />
        <Box size={[w + 0.05, 0.16, 0.14]} at={[0, h - 0.08, -d / 2 - 0.02]} map={tex('planks', Math.round(w / 2), 0.25)} look={look} />
      </group>
    );
  },
};

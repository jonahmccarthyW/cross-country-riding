import { Box, Pole } from './parts';
import type { ObstacleLook } from './types';

export const oxer: ObstacleLook = {
  Mesh: ({ o, w, look }) => {
    const d = o.depth;
    const h = o.height;
    const wingX = w / 2 + 0.2;
    return (
      <group>
        {[-1, 1].map((side) => (
          <group key={side} position={[0, 0, (side * d) / 2]}>
            <Pole w={w} y={h} z={0} look={look} />
            <Pole w={w} y={h * 0.55} z={0} look={look} />
            {[-1, 1].map((s) => (
              <group key={s}>
                <Box size={[0.15, 1.3, 0.15]} at={[s * wingX, 0.65, 0]} color="#f4f4f0" look={look} />
                <Box size={[0.2, 0.08, 0.2]} at={[s * wingX, 1.34, 0]} color="#d62f2f" look={look} />
              </group>
            ))}
          </group>
        ))}
      </group>
    );
  },
};

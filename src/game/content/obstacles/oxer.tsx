import { Box, Log, Pole, type Look } from './parts';
import type { FenceStyle, ObstacleLook } from './types';

const Rustic = ({ w, y, look }: { w: number; y: number; look: Look }) => <Log w={w} r={0.06} y={y} look={look} />;

const style = (name: string, made: string, Rail: typeof Rustic, post: string, cap: string): FenceStyle => ({
  name,
  made,
  Mesh: ({ o, w, look }) => {
    const d = o.depth;
    const h = o.height;
    const wingX = w / 2 + 0.2;
    return (
      <group>
        {[-1, 1].map((side) => (
          <group key={side} position={[0, 0, (side * d) / 2]}>
            <Rail w={w} y={h} look={look} />
            <Rail w={w} y={h * 0.55} look={look} />
            {[-1, 1].map((s) => (
              <group key={s}>
                <Box size={[0.15, 1.3, 0.15]} at={[s * wingX, 0.65, 0]} color={post} look={look} />
                <Box size={[0.2, 0.08, 0.2]} at={[s * wingX, 1.34, 0]} color={cap} look={look} />
              </group>
            ))}
          </group>
        ))}
      </group>
    );
  },
});

export const oxer: ObstacleLook = {
  styles: [style('Racing Rails', 'stripes', Pole, '#f4f4f0', '#d62f2f'), style('Rustic Rails', 'bark', Rustic, '#7a5a3c', '#2f6b4a')],
};

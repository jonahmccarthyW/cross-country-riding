import { tex } from '../../textures';
import { Box, Edge, type EdgeKind } from './parts';
import type { FenceStyle, ObstacleLook } from './types';

/** `face`: how much of its front the edging covers, from the top down (m); all of it if left out. */
const style = (name: string, made: EdgeKind, face?: number): FenceStyle => ({
  name,
  made,
  Mesh: ({ o, w, look }) => {
    const d = o.depth;
    const h = o.height;
    const edge = face ?? h;
    return (
      <group>
        <Box size={[w, h + 1, d]} at={[0, (h - 1) / 2, 0]} map={tex('earth', Math.round(w / 2), 1)} look={look} />
        <Box size={[w, 0.05, d]} at={[0, h + 0.02, 0]} map={tex('grass', w / 6, d / 6)} look={look} />
        <Edge kind={made} w={w + 0.05} h={edge} d={0.14} y={h - edge} z={-d / 2 + 0.02} look={look} />
      </group>
    );
  },
});

export const bank: ObstacleLook = {
  styles: [style('Grass Bank', 'timber', 0.16), style('Stone Step', 'stone'), style('Log Step', 'bark')],
};

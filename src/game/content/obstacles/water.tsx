import { tex } from '../../textures';
import { Edge, type EdgeKind } from './parts';
import { BED } from '../../Track';
import { Water } from '../../Water';
import type { FenceStyle, ObstacleLook } from './types';

const style = (name: string, made: string, edge?: EdgeKind): FenceStyle => ({
  name,
  made,
  Mesh: ({ o, w, look }) => (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 0]} receiveShadow={look.shadows}>
        <planeGeometry args={[w + 0.6, o.depth + 0.6]} />
        <meshLambertMaterial map={tex('earth', Math.round(w / 2), 2)} {...BED} />
      </mesh>
      <Water simple={look.simple} w={w} d={o.depth} y={0.05} />
      {edge && [-1, 1].map((s) => <Edge key={s} kind={edge} w={w} h={0.1} d={0.25} z={s * (o.depth / 2 + 0.12)} look={look} />)}
    </group>
  ),
});

export const water: ObstacleLook = {
  styles: [style('Water Jump', 'water'), style('Stone Pool', 'stone', 'stone')],
};

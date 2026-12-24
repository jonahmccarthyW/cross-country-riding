import { tex } from '../../textures';
import { Edge, type EdgeKind } from './parts';
import type { FenceStyle, ObstacleLook } from './types';

const style = (name: string, made: EdgeKind): FenceStyle => ({
  name,
  made,
  Mesh: ({ o, w, look }) => (
    <group>
      <mesh rotation-x={-Math.PI / 2} position={[0, 0.07, 0]} receiveShadow={look.shadows}>
        <planeGeometry args={[w, o.depth]} />
        <meshLambertMaterial map={tex('earth', Math.round(w / 2), 1)} color="#7a6650" />
      </mesh>
      {[-1, 1].map((s) => (
        <Edge key={s} kind={made} w={w} h={0.12} d={0.15} z={(s * o.depth) / 2} look={look} />
      ))}
    </group>
  ),
});

export const ditch: ObstacleLook = {
  styles: [style('Open Ditch', 'timber'), style('Stone Ditch', 'stone'), style('Woodland Ditch', 'bark')],
};

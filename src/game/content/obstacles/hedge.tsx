import { useMemo } from 'react';
import * as THREE from 'three';
import { createRng, range } from '../../../sim/rng';
import { build, ico, type Part } from '../../lowpoly';
import { tex } from '../../textures';
import { Box, brushTop, Built } from './parts';
import type { FenceStyle, ObstacleLook } from './types';

interface BrushLook {
  /** Colours: the brush's sides (multiplying the brush texture) and its loose top. */
  side: string;
  top: string;
  /** Board along its foot: how high, and painted this colour (or bare planks). */
  board: number;
  paint?: string;
  flowers?: boolean;
}

/** Flower heads along the top. */
function flowerHeads(w: number, d: number, h: number, seed: number): THREE.BufferGeometry {
  const rng = createRng(seed);
  const colours = ['#e8453c', '#f7d23e', '#ffffff', '#e86aa6'];
  const parts: Part[] = [];
  for (let x = -w / 2 + 0.15; x < w / 2 - 0.1; x += 0.16) {
    parts.push({ geo: ico(range(rng, 0.06, 0.1)), color: colours[Math.floor(rng() * colours.length)], at: [x, h + range(rng, -0.06, 0.06), range(rng, -d * 0.45, d * 0.45)] });
  }
  return build(parts);
}

const brush = (name: string, made: string, b: BrushLook): FenceStyle => ({
  name,
  made,
  Mesh: ({ o, w, look }) => {
    const d = o.depth;
    const h = o.height;
    const seed = Math.floor(o.z * 13);
    const top = useMemo(() => brushTop(w, d, h, seed), [w, d, h, seed]);
    const flowers = useMemo(() => (b.flowers ? flowerHeads(w, d, h, seed) : null), [w, d, h, seed]);
    return (
      <group>
        <Box size={[w, h - 0.15, d]} at={[0, (h - 0.15) / 2, 0]} color={b.side} map={tex('brush', Math.round(w / 1.2), 1)} look={look} />
        <mesh geometry={top} castShadow={look.shadows} receiveShadow={look.shadows}>
          <meshLambertMaterial color={b.top} flatShading />
        </mesh>
        {flowers && <Built geo={flowers} look={look} />}
        <Box size={[w + 0.1, b.board, 0.12]} at={[0, b.board / 2, -d / 2 - 0.02]} color={b.paint} map={b.paint ? undefined : tex('planks', Math.round(w / 2), b.board * 1.25)} look={look} />
      </group>
    );
  },
});

/** A long rounded roll of brush, held by white bands. */
const roll: FenceStyle = {
  name: 'Brush Roll',
  made: 'roll',
  Mesh: ({ o, w, look }) => {
    const bands = Math.max(2, Math.round(w / 2));
    return (
      <group position-y={o.height / 2} scale={[1, o.height / 2, o.depth / 2]}>
        <mesh rotation-z={Math.PI / 2} castShadow={look.shadows} receiveShadow={look.shadows}>
          <cylinderGeometry args={[0.98, 0.98, w, 16]} />
          <meshLambertMaterial map={tex('brush', 3, Math.round(w / 1.2))} color="#c8ff9a" />
        </mesh>
        {Array.from({ length: bands }, (_, i) => (
          <mesh key={i} rotation-z={Math.PI / 2} position-x={((i + 0.5) / bands - 0.5) * w}>
            <cylinderGeometry args={[1, 1, 0.1, 16]} />
            <meshLambertMaterial color="#f3f1ea" />
          </mesh>
        ))}
      </group>
    );
  },
};

export const hedge: ObstacleLook = {
  styles: [
    brush('The Hedge', 'brush', { side: '#ffffff', top: '#3f7d34', board: 0.2 }),
    brush('Birch Brush', 'birch', { side: '#ffb487', top: '#8a6741', board: 0.4, paint: '#f3f1ea' }),
    brush('Flower Box', 'flowers', { side: '#ffffff', top: '#4f8f3e', board: 0.5, flowers: true }),
    roll,
  ],
};

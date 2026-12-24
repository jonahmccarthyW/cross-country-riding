import { useMemo } from 'react';
import * as THREE from 'three';
import { tex, type TextureName } from '../../textures';
import { Box, Logs, wedge, type Look } from './parts';
import type { FenceStyle, ObstacleLook } from './types';

const FRONT = 0.35; // height of its front edge

function Slope({ w, d, h, map, look, sink = 0 }: { w: number; d: number; h: number; map: TextureName; look: Look; sink?: number }) {
  const shape = useMemo(() => wedge(w, -d / 2, d / 2, FRONT - sink, h - sink, -0.3), [w, d, h, sink]);
  return (
    <mesh geometry={shape} castShadow={look.shadows} receiveShadow={look.shadows}>
      <meshLambertMaterial map={tex(map)} side={THREE.DoubleSide} />
    </mesh>
  );
}

/** A plain wedge with a brush lip along the top. */
const wedgeStyle = (name: string, made: string, map: TextureName): FenceStyle => ({
  name,
  made,
  Mesh: ({ o, w, look }) => (
    <group>
      <Slope w={w} d={o.depth} h={o.height} map={map} look={look} />
      <Box size={[w, 0.18, 0.35]} at={[0, o.height + 0.05, o.depth / 2 - 0.18]} map={tex('brush', Math.round(w / 1.2), 0.3)} look={look} />
    </group>
  ),
});

/** Logs side by side, sloping up over an earth core. */
const slide: FenceStyle = {
  name: 'Timber Slide',
  made: 'bark',
  Mesh: ({ o, w, look }) => {
    const d = o.depth;
    const h = o.height;
    const logs = useMemo(() => {
      const n = Math.round(w / 0.28);
      const r = w / n / 2 / 1.05;
      const rise = h - FRONT;
      return Array.from({ length: n }, (_, i) => ({
        at: [((i + 0.5) / n - 0.5) * w, (FRONT + h) / 2 - r * 1.1, 0] as const,
        r,
        len: Math.hypot(d, rise),
        tilt: Math.atan2(d, rise),
      }));
    }, [w, d, h]);
    return (
      <group>
        <Slope w={w} d={d} h={h} map="earth" sink={0.15} look={look} />
        <Logs logs={logs} look={look} />
      </group>
    );
  },
};

export const ramp: ObstacleLook = {
  styles: [wedgeStyle('The Ramp', 'timber', 'planks'), slide, wedgeStyle('Candy Stripe', 'stripes', 'stripes'), wedgeStyle('Thatched Roof', 'straw', 'straw')],
};

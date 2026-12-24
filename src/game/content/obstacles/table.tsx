import { useMemo } from 'react';
import * as THREE from 'three';
import { box, build, type Part } from '../../lowpoly';
import { tex } from '../../textures';
import { StrawBales, WhiteBoxes } from './bars';
import { Box, Built, wedge } from './parts';
import type { ObstacleLook } from './types';

/** A little house as wide as the fence: low walls, a red roof, a door and windows in front. */
function cottage(w: number, d: number, h: number): THREE.BufferGeometry {
  const eaves = h - 0.2;
  const parts: Part[] = [
    { geo: box(w - 0.1, eaves, d - 0.12), color: '#efe4c8', at: [0, eaves / 2, 0] },
    { geo: wedge(w, -d / 2, 0, eaves, h, eaves - 0.05), color: '#a8402f', at: [0, 0, 0] },
    { geo: wedge(w, 0, d / 2, h, eaves, eaves - 0.05), color: '#a8402f', at: [0, 0, 0] },
    { geo: box(0.4, eaves - 0.06, 0.06), color: '#2f5d8a', at: [0, (eaves - 0.06) / 2, -d / 2 + 0.05] },
  ];
  for (let x = 0.85; x < w / 2 - 0.25; x += 0.85) {
    for (const s of [-1, 1]) {
      parts.push({ geo: box(0.42, 0.3, 0.05), color: '#ffffff', at: [s * x, eaves * 0.55, -d / 2 + 0.05] });
      parts.push({ geo: box(0.34, 0.22, 0.06), color: '#2b3540', at: [s * x, eaves * 0.55, -d / 2 + 0.045] });
    }
  }
  return build(parts);
}

export const table: ObstacleLook = {
  styles: [
    {
      name: 'Picnic Table',
      made: 'timber',
      Mesh: ({ o, w, look }) => {
        const d = o.depth;
        const h = o.height;
        return (
          <group>
            <Box size={[w, 0.12, d]} at={[0, h - 0.06, 0]} map={tex('planks', Math.round(w / 2), 1)} look={look} />
            {[-1, 1].map((s) => (
              <Box key={s} size={[w, h - 0.12, 0.1]} at={[0, (h - 0.12) / 2, s * (d / 2 - 0.05)]} map={tex('planks', Math.round(w / 2), 1)} color="#c9b8a0" look={look} />
            ))}
          </group>
        );
      },
    },
    {
      name: 'The Cottage',
      made: 'house',
      Mesh: ({ o, w, look }) => {
        const geo = useMemo(() => cottage(w, o.depth, o.height), [w, o.depth, o.height]);
        return <Built geo={geo} look={look} />;
      },
    },
    { name: 'Straw Stack', made: 'straw', Mesh: ({ o, w, look }) => <StrawBales w={w} d={o.depth} h={o.height} look={look} /> },
    { name: 'Market Stalls', made: 'boxes', Mesh: ({ o, w, look }) => <WhiteBoxes w={w} d={o.depth} h={o.height} look={look} /> },
  ],
};

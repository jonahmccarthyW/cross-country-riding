// The Siege's fences: low battlements, sharpened stakes, and an army's supplies.
import { useMemo } from 'react';
import * as THREE from 'three';
import { box, build, cone, cyl, type Part } from '../../lowpoly';
import { tex } from '../../textures';
import { Box, Built, Edge, Logs } from './parts';
import type { ObstacleLook } from './types';

/** Teeth along the top of a low wall, up to its height. */
function teeth(w: number, d: number, h: number): Part[] {
  const n = Math.max(3, Math.round(w / 1.5) | 1);
  const wide = w / n;
  return Array.from({ length: Math.ceil(n / 2) }, (_, i) => ({ geo: box(wide, 0.24, d), color: '#a9a498', at: [-w / 2 + (i * 2 + 0.5) * wide, h - 0.12, 0] as [number, number, number] }));
}

export const battlement: ObstacleLook = {
  styles: [
    {
      name: 'The Battlements',
      made: 'stone',
      Mesh: ({ o, w, look }) => {
        const top = useMemo(() => build(teeth(w, o.depth, o.height), 0.08), [w, o.depth, o.height]);
        return (
          <group>
            <Box size={[w, o.height - 0.24, o.depth]} at={[0, (o.height - 0.24) / 2, 0]} map={tex('stone', w / 4, 0.125)} look={look} />
            <Built geo={top} look={look} />
          </group>
        );
      },
    },
    {
      name: 'The Broken Wall',
      made: 'rubble',
      Mesh: ({ o, w, look }) => (
        <group>
          <Edge kind="stone" w={w} h={o.height - 0.1} d={o.depth} z={0} look={look} />
          <Box size={[w, 0.12, o.depth + 0.1]} at={[0, o.height - 0.06, 0]} color="#8f8a7e" look={look} />
        </group>
      ),
    },
  ],
};

/** Crossed stakes on a long beam. */
function crossed(w: number, d: number, h: number): THREE.BufferGeometry {
  const parts: Part[] = [{ geo: cyl(0.12, 0.12, w, 8), color: '#5f4028', at: [0, h * 0.5, 0], rotZ: Math.PI / 2 }];
  const long = Math.hypot(d, h);
  const tilt = Math.atan2(d, h);
  let i = 0;
  for (let x = -w / 2 + 0.25; x <= w / 2 - 0.2; x += 0.42) {
    const s = i++ % 2 ? 1 : -1;
    parts.push({ geo: cyl(0.065, 0.065, long * 0.92, 6), color: '#8a6440', at: [x, h * 0.46, 0], rotX: s * tilt });
    parts.push({ geo: cone(0.065, 0.2, 6), color: '#e0c49a', at: [x, h * 0.92, s * d * 0.42], rotX: s * tilt });
  }
  return build(parts);
}

export const spikes: ObstacleLook = {
  styles: [
    {
      name: 'The Spikes',
      made: 'spikes',
      Mesh: ({ o, w, look }) => {
        const geo = useMemo(() => crossed(w, o.depth, o.height), [w, o.depth, o.height]);
        return <Built geo={geo} look={look} />;
      },
    },
    {
      name: 'The Barricade',
      made: 'logs',
      Mesh: ({ o, w, look }) => {
        const r = o.height / 4;
        const logs = useMemo(() => [-1, 0, 1].map((k) => ({ at: [0, r, k * (o.depth / 2 - r)] as const, r, len: w })).concat([-0.5, 0.5].map((k) => ({ at: [0, r * 2.75, k * (o.depth / 2 - r)] as const, r, len: w }))), [w, r, o.depth]);
        return <Logs logs={logs} look={look} />;
      },
    },
  ],
};

/** Barrels on their sides in a row, with shields leaning on them. */
function barrels(w: number, d: number, h: number): THREE.BufferGeometry {
  const parts: Part[] = [];
  const r = h / 2;
  const n = Math.max(3, Math.floor(w / 1.25));
  const COLOURS = ['#a3242b', '#2c56a8', '#e0a83c'];
  for (let i = 0; i < n; i++) {
    const x = ((i + 0.5) / n - 0.5) * w;
    const long = w / n - 0.06;
    parts.push({ geo: cyl(r * 0.86, r, long / 2, 12), color: '#8a5d38', at: [x - long / 4, r, 0], rotZ: -Math.PI / 2, scale: [1, 1, d / h] }, { geo: cyl(r, r * 0.86, long / 2, 12), color: '#8a5d38', at: [x + long / 4, r, 0], rotZ: -Math.PI / 2, scale: [1, 1, d / h] });
    for (const k of [-0.32, 0.32]) parts.push({ geo: cyl(r * 0.96, r * 0.96, 0.06, 12), color: '#4c525b', at: [x + k * long, r, 0], rotZ: Math.PI / 2, scale: [1, 1, d / h] });
    if (i % 2) continue;
    parts.push({ geo: cyl(0.3, 0.3, 0.06, 14), color: COLOURS[(i / 2) % 3], at: [x, 0.32, -d / 2 - 0.02], rotX: Math.PI / 2 - 0.2 }, { geo: cyl(0.08, 0.08, 0.1, 8), color: '#d8dbe0', at: [x, 0.32, -d / 2 - 0.05], rotX: Math.PI / 2 - 0.2 });
  }
  return build(parts, 0.05);
}

export const supplies: ObstacleLook = {
  styles: [
    {
      name: 'The Barrels',
      made: 'barrels',
      Mesh: ({ o, w, look }) => {
        const geo = useMemo(() => barrels(w, o.depth, o.height), [w, o.depth, o.height]);
        return <Built geo={geo} look={look} />;
      },
    },
    {
      name: 'The Hay Cart',
      made: 'straw',
      Mesh: ({ o, w, look }) => (
        <group>
          <Box size={[w, 0.3, o.depth]} at={[0, 0.35, 0]} map={tex('planks', Math.round(w / 2), 0.5)} look={look} />
          <Box size={[w - 0.3, o.height - 0.45, o.depth - 0.2]} at={[0, 0.45 + (o.height - 0.45) / 2, 0]} map={tex('straw', Math.round(w / 1.5), 0.5)} look={look} />
          {[-1, 1].flatMap((s) => [-w / 3, w / 3].map((x) => (
            <mesh key={`${s}${x}`} position={[x, 0.33, s * (o.depth / 2 + 0.03)]} castShadow={look.shadows}>
              <torusGeometry args={[0.28, 0.05, 6, 16]} />
              <meshLambertMaterial color="#4a3422" />
            </mesh>
          )))}
        </group>
      ),
    },
  ],
};

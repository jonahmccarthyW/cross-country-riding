// Solid bars across a fence, each filling a box `w` wide, `d` deep and `h` high that stands on the
// ground. Used on their own, on top of a drop and at the edge of a pond.
import { useMemo, type JSX } from 'react';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { box, build, cyl, type Part } from '../../lowpoly';
import { tex } from '../../textures';
import { Built, Log, Logs, type Look } from './parts';
import type { FenceStyle } from './types';

export type Bar = (props: { w: number; d: number; h: number; look: Look }) => JSX.Element;

export const RoundLog: Bar = ({ w, h, look }) => <Log w={w} r={h / 2} y={h / 2} look={look} />;

/** An old trunk with dark hollows in its side and ends. */
export const HollowLog: Bar = ({ w, h, look }) => {
  const r = h / 2;
  const holes = useMemo(() => {
    const parts: Part[] = [];
    const n = Math.max(2, Math.round(w / 1.8));
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * w;
      parts.push({ geo: cyl(r * 0.72, r * 0.72, r * 0.4, 10), color: '#8a6a48', at: [x, r, -r * 0.84], scale: [1.8, 1, 1], rotX: Math.PI / 2 });
      parts.push({ geo: cyl(r * 0.55, r * 0.55, r * 0.4, 10), color: '#17100a', at: [x, r, -r * 0.88], scale: [1.8, 1, 1], rotX: Math.PI / 2 });
    }
    for (const s of [-1, 1]) parts.push({ geo: cyl(r * 0.7, r * 0.7, 0.04, 10), color: '#17100a', at: [(s * w) / 2, r, 0], rotZ: Math.PI / 2 });
    return build(parts);
  }, [w, r]);
  return (
    <group>
      <RoundLog w={w} d={h} h={h} look={look} />
      <Built geo={holes} look={look} />
    </group>
  );
};

/** Three logs in a stack. */
export const Woodpile: Bar = ({ w, h, look }) => {
  const logs = useMemo(() => {
    const r = h / (2 + Math.sqrt(3));
    return [
      { at: [0, r, -r] as const, r, len: w },
      { at: [0, r, r] as const, r, len: w },
      { at: [0, h - r, 0] as const, r, len: w },
    ];
  }, [w, h]);
  return <Logs logs={logs} look={look} />;
};

/** The box split into blocks about this big, with narrow gaps between them. */
function blocks(w: number, h: number, d: number, size: [number, number, number]): { size: [number, number, number]; at: [number, number, number] }[] {
  const GAP = 0.03;
  const [nx, ny, nz] = [w / size[0], h / size[1], d / size[2]].map((n) => Math.max(1, Math.round(n)));
  const out: ReturnType<typeof blocks> = [];
  for (let i = 0; i < nx; i++) {
    for (let j = 0; j < ny; j++) {
      for (let k = 0; k < nz; k++) {
        out.push({ size: [w / nx - GAP, h / ny, d / nz - GAP], at: [((i + 0.5) / nx - 0.5) * w, ((j + 0.5) / ny) * h, ((k + 0.5) / nz - 0.5) * d] });
      }
    }
  }
  return out;
}

export const StrawBales: Bar = ({ w, d, h, look }) => {
  const geo = useMemo(() => mergeGeometries(blocks(w, h, d, [1.1, 0.42, 0.7]).map((b) => box(...b.size).translate(...b.at)))!, [w, d, h]);
  return (
    <mesh geometry={geo} castShadow={look.shadows} receiveShadow={look.shadows}>
      <meshLambertMaterial map={tex('straw')} />
    </mesh>
  );
};

/** White boxes with green lids. */
export const WhiteBoxes: Bar = ({ w, d, h, look }) => {
  const geo = useMemo(() => {
    const LID = 0.07;
    return build(
      blocks(w, h, d, [1.3, h, d]).flatMap(({ size: [sx, sy, sz], at: [x, , z] }): Part[] => [
        { geo: box(sx - 0.06, sy - LID, sz - 0.06), color: '#f3f1ea', at: [x, (sy - LID) / 2, z] },
        { geo: box(sx, LID, sz), color: '#2f6b4a', at: [x, sy - LID / 2, z] },
      ]),
      0.03,
    );
  }, [w, d, h]);
  return <Built geo={geo} look={look} />;
};

const BARS = { bark: RoundLog, hollow: HollowLog, woodpile: Woodpile, straw: StrawBales, boxes: WhiteBoxes };

/** One style for each bar named, all drawn by `Fence`, which puts the bar where it belongs. */
export function barStyles(names: Partial<Record<keyof typeof BARS, string>>, Fence: (props: Parameters<FenceStyle['Mesh']>[0] & { Bar: Bar }) => JSX.Element): FenceStyle[] {
  return (Object.keys(names) as (keyof typeof BARS)[]).map((made) => ({ name: names[made]!, made, Mesh: (props) => <Fence {...props} Bar={BARS[made]} /> }));
}

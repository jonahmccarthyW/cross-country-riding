// Shapes shared by the fence looks.
import { useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DROP_RAMP, DROP_SIDE, dropMoundHeight } from '../../../sim/content/obstacles/drop';
import type { Obstacle } from '../../../sim/course';
import { createRng, range } from '../../../sim/rng';
import { box, build, type Part } from '../../lowpoly';
import { tex } from '../../textures';

/** Set uv from a planar projection: u = x, v = (y + z) (metres / tile). */
function projectUV(geo: THREE.BufferGeometry, tile: number): THREE.BufferGeometry {
  const pos = geo.getAttribute('position');
  const uv: number[] = [];
  for (let i = 0; i < pos.count; i++) uv.push(pos.getX(i) / tile, (pos.getY(i) + pos.getZ(i)) / tile);
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return geo;
}

/**
 * Wedge rising along +z: from height h0 at z0 to h1 at z1, `w` wide, bottom at `bottom`.
 * Used for ramp fences.
 */
export function wedge(w: number, z0: number, z1: number, h0: number, h1: number, bottom: number): THREE.BufferGeometry {
  const x = w / 2;
  // 8 corners: bottom (0–3), top (4–7); order: -x z0, +x z0, +x z1, -x z1
  const p = [
    [-x, bottom, z0], [x, bottom, z0], [x, bottom, z1], [-x, bottom, z1],
    [-x, h0, z0], [x, h0, z0], [x, h1, z1], [-x, h1, z1],
  ];
  const faces = [
    [4, 7, 6, 5], // top (slope)
    [0, 1, 5, 4], // front
    [2, 3, 7, 6], // back
    [1, 2, 6, 5], // +x side
    [3, 0, 4, 7], // -x side
  ];
  const positions: number[] = [];
  for (const [a, b, c, d] of faces) {
    for (const i of [a, b, c, a, c, d]) positions.push(...p[i]);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.computeVertexNormals();
  return projectUV(geo, 1.5);
}

/**
 * Drop-fence run-up sampled from the sim's own shape (dropMoundHeight), in the
 * obstacle's local frame, with a sheer face at the landing side.
 */
export function dropMound(o: Obstacle): THREE.BufferGeometry {
  const mid = o.z + o.depth / 2;
  const halfW = o.width / 2 + DROP_SIDE;
  const xs: number[] = [];
  for (let x = -halfW; x < halfW; x += 0.5) xs.push(x);
  xs.push(halfW);
  const zs: number[] = [];
  for (let z = o.z - DROP_RAMP; z < o.z + o.depth; z += 1) zs.push(z);
  zs.push(o.z + o.depth);
  const cols = xs.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const rows: { z: number; floor: boolean }[] = [...zs.map((z) => ({ z, floor: false })), { z: o.z + o.depth, floor: true }];
  rows.forEach(({ z, floor }, r) => {
    for (const x of xs) {
      const y = floor ? -0.3 : dropMoundHeight(o, x, z) + 0.02;
      positions.push(x, y, z - mid);
      uvs.push(x / 6, (z + y) / 6);
    }
    if (r > 0) {
      for (let c = 0; c < cols - 1; c++) {
        const a = (r - 1) * cols + c;
        const b = a + cols;
        indices.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Leafy top for a brush fence: overlapping blobs along its width. */
export function brushTop(w: number, d: number, h: number, seed: number): THREE.BufferGeometry {
  const rng = createRng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  for (let x = -w / 2 + 0.2; x <= w / 2 - 0.2; x += 0.45) {
    for (const dz of [-d * 0.25, d * 0.25]) {
      const r = range(rng, 0.22, 0.34);
      const g = new THREE.IcosahedronGeometry(r, 0);
      g.deleteAttribute('uv');
      // Tops out level with the fence height the sim checks.
      m.compose(new THREE.Vector3(x + range(rng, -0.1, 0.1), h - 0.2 + range(rng, -0.04, 0.02), dz), q, new THREE.Vector3(1, 0.6, 1));
      g.applyMatrix4(m);
      parts.push(g);
    }
  }
  const geo = mergeGeometries(parts)!;
  geo.computeVertexNormals();
  return geo;
}

/** Reeds round a pond, as one merged mesh. */
export function reeds(w: number, d: number, seed: number): THREE.BufferGeometry {
  const rng = createRng(seed);
  const parts: THREE.BufferGeometry[] = [];
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  // Along both sides only, so the way in and out stays clear.
  for (let i = 0; i < 60; i++) {
    const side = rng() < 0.5 ? -1 : 1;
    const x = side * (w / 2 + range(rng, 0.2, 1));
    const z = range(rng, -d / 2 + 0.6, d / 2 - 0.4);
    const h = range(rng, 0.6, 1.3);
    const g = new THREE.ConeGeometry(0.03, h, 3);
    g.deleteAttribute('uv');
    m.compose(new THREE.Vector3(x, h / 2 - 0.1, z), q.setFromEuler(e.set(range(rng, -0.15, 0.15), 0, range(rng, -0.15, 0.15))), new THREE.Vector3(1, 1, 1));
    g.applyMatrix4(m);
    parts.push(g.toNonIndexed());
  }
  const geo = mergeGeometries(parts)!;
  geo.computeVertexNormals();
  return geo;
}

export interface Look {
  shadows: boolean;
}

export function Box({ size, at, color = '#ffffff', map, look }: { size: [number, number, number]; at: [number, number, number]; color?: string; map?: THREE.Texture; look: Look }) {
  return (
    <mesh position={at} castShadow={look.shadows} receiveShadow={look.shadows}>
      <boxGeometry args={size} />
      <meshLambertMaterial color={color} map={map} />
    </mesh>
  );
}

const barkMats = new Map<number, THREE.Material[]>();
/** Bark round the side, sawn rings on the ends. */
function logMaterials(w: number): THREE.Material[] {
  const key = Math.round(w * 10);
  let mats = barkMats.get(key);
  if (!mats) {
    const end = new THREE.MeshLambertMaterial({ map: tex('logEnd') });
    mats = [new THREE.MeshLambertMaterial({ map: tex('bark', 2, Math.max(1, Math.round(w / 1.2))) }), end, end];
    barkMats.set(key, mats);
  }
  return mats;
}

/** A log: across the fence, or sloping up away from the rider if `tilt` is set (its angle from upright). */
export interface LogAt {
  at: readonly [number, number, number];
  r: number;
  len: number;
  tilt?: number;
}

const LOG = new THREE.CylinderGeometry(1, 1.05, 1, 12);

/** Logs of the same length, drawn together. */
export function Logs({ logs, look }: { logs: LogAt[]; look: Look }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    logs.forEach(({ at, r, len, tilt }, i) => {
      o.position.set(...at);
      o.rotation.set(tilt ?? 0, 0, tilt === undefined ? Math.PI / 2 : 0);
      o.scale.set(r, len, r);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [logs]);
  return <instancedMesh key={logs.length} ref={ref} args={[LOG, logMaterials(logs[0].len), logs.length]} castShadow={look.shadows} receiveShadow={look.shadows} />;
}

export function Log({ w, r, y, look }: { w: number; r: number; y: number; look: Look }) {
  const logs = useMemo(() => [{ at: [0, y, 0] as const, r, len: w }], [w, r, y]);
  return <Logs logs={logs} look={look} />;
}

/** A shape from build(), in its own colours. */
export function Built({ geo, look }: { geo: THREE.BufferGeometry; look: Look }) {
  return (
    <mesh geometry={geo} castShadow={look.shadows} receiveShadow={look.shadows}>
      <meshLambertMaterial vertexColors side={THREE.DoubleSide} />
    </mesh>
  );
}

/** A dry stone wall, standing on the ground. */
function stoneWall(w: number, h: number, d: number): THREE.BufferGeometry {
  const rng = createRng(Math.round(w * 100));
  const rows = Math.max(1, Math.round(h / 0.22));
  const parts: Part[] = [];
  for (let r = 0; r < rows; r++) {
    for (let x = -w / 2; x < w / 2 - 0.05; ) {
      const len = Math.min(range(rng, 0.3, 0.6), w / 2 - x);
      parts.push({ geo: box(len - 0.02, h / rows - 0.015, d * range(rng, 0.85, 1)), color: rng() < 0.3 ? '#8d8a80' : '#aaa598', at: [x + len / 2, ((r + 0.5) * h) / rows, 0] });
      x += len;
    }
  }
  return build(parts, 0.12);
}

export type EdgeKind = 'timber' | 'stone' | 'bark';

/** Edging across a fence, `h` high from `y` up: a plank, stones, or a stack of logs. */
export function Edge({ kind, w, h, d, y = 0, z, look }: { kind: EdgeKind; w: number; h: number; d: number; y?: number; z: number; look: Look }) {
  const stones = useMemo(() => (kind === 'stone' ? stoneWall(w, h, d) : null), [kind, w, h, d]);
  const logs = useMemo((): LogAt[] => {
    const n = Math.max(1, Math.round(h / 0.27));
    return Array.from({ length: n }, (_, i) => ({ at: [0, ((i + 0.5) * h) / n, 0], r: h / n / 2, len: w }));
  }, [w, h]);
  return (
    <group position={[0, y, z]}>
      {kind === 'timber' && <Box size={[w, h, d]} at={[0, h / 2, 0]} map={tex('planks', Math.round(w / 2), 0.25)} look={look} />}
      {kind === 'bark' && <Logs logs={logs} look={look} />}
      {stones && <Built geo={stones} look={look} />}
    </group>
  );
}

/** Red-and-white striped pole across the fence. */
export function Pole({ w, y, look }: { w: number; y: number; look: Look }) {
  return (
    <mesh position={[0, y, 0]} rotation-z={Math.PI / 2} castShadow={look.shadows}>
      <cylinderGeometry args={[0.05, 0.05, w, 8]} />
      <meshLambertMaterial map={tex('stripes', 1, Math.round(w / 1.2))} />
    </mesh>
  );
}

/** Rippling water: its texture drifts slowly. */
export function Water({ w, d, y, z = 0, opacity = 0.9 }: { w: number; d: number; y: number; z?: number; opacity?: number }) {
  const map = useMemo(() => {
    const t = tex('water', w / 3, d / 3).clone();
    t.needsUpdate = true;
    return t;
  }, [w, d]);
  useFrame((_, delta) => {
    map.offset.x += delta * 0.03;
    map.offset.y += delta * 0.012;
  });
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, y, z]} receiveShadow>
      <planeGeometry args={[w, d]} />
      <meshPhongMaterial map={map} color="#cfe6ff" specular="#ffffff" shininess={90} transparent opacity={opacity} />
    </mesh>
  );
}

/** Slim white posts with small flags: red on the rider's right (−x), white on the left (+x). */
export function Flags({ w, top, look }: { w: number; top: number; look: Look }) {
  const geo = useMemo(() => {
    const h = top + 1.4;
    return build(
      ([[-1, '#d62f2f'], [1, '#ffffff']] as const).flatMap(([side, color]): Part[] => {
        const x = side * (w / 2 + 0.35);
        return [
          { geo: box(0.06, h + 0.2, 0.06), color: '#f6f6f2', at: [x, (h - 0.2) / 2, 0] },
          { geo: box(0.42, 0.3, 0.03), color, at: [x + side * 0.22, h - 0.17, 0] },
        ];
      }),
      0,
    );
  }, [w, top]);
  return <Built geo={geo} look={look} />;
}

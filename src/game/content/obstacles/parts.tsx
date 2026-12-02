// Shapes shared by the fence looks.
import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DROP_RAMP, DROP_SIDE, dropMoundHeight } from '../../../sim/content/obstacles/drop';
import type { Obstacle } from '../../../sim/course';
import { createRng, range } from '../../../sim/rng';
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

export function Log({ w, r, y, z = 0, look }: { w: number; r: number; y: number; z?: number; look: Look }) {
  return (
    <mesh position={[0, y, z]} rotation-z={Math.PI / 2} material={logMaterials(w)} castShadow={look.shadows} receiveShadow={look.shadows}>
      <cylinderGeometry args={[r, r * 1.05, w, 12]} />
    </mesh>
  );
}

/** Red-and-white striped pole across the fence. */
export function Pole({ w, y, z, look }: { w: number; y: number; z: number; look: Look }) {
  return (
    <mesh position={[0, y, z]} rotation-z={Math.PI / 2} castShadow={look.shadows}>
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

/** Red flag on the rider's right (−x), white on the left (+x). */
export function Flags({ w, top, look }: { w: number; top: number; look: Look }) {
  return (
    <group>
      {([
        [-1, '#d62f2f'],
        [1, '#ffffff'],
      ] as const).map(([side, color]) => (
        <group key={side} position={[side * (w / 2 + 0.35), 0, 0]}>
          <Box size={[0.08, top + 1.6, 0.08]} at={[0, (top + 1.6) / 2 - 0.2, 0]} color="#dddddd" look={look} />
          <mesh position={[side * 0.3, top + 1.15, 0]} castShadow={look.shadows}>
            <boxGeometry args={[0.6, 0.4, 0.03]} />
            <meshLambertMaterial color={color} side={THREE.DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  );
}


// Fence models. Sizes match the sim exactly (see OBSTACLE_SPECS); only the look is here.
import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DROP_HEIGHT, DROP_RAMP, DROP_SIDE, dropMoundHeight, POND_ENTRY, type Course, type Obstacle } from '../sim/course';
import { createRng, range } from '../sim/rng';
import type { QualitySettings } from './quality';
import { tex } from './textures';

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
function wedge(w: number, z0: number, z1: number, h0: number, h1: number, bottom: number): THREE.BufferGeometry {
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
function dropMound(o: Obstacle): THREE.BufferGeometry {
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
function brushTop(w: number, d: number, h: number, seed: number): THREE.BufferGeometry {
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
function reeds(w: number, d: number, seed: number): THREE.BufferGeometry {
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

interface Look {
  shadows: boolean;
}

function Box({ size, at, color = '#ffffff', map, look }: { size: [number, number, number]; at: [number, number, number]; color?: string; map?: THREE.Texture; look: Look }) {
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

function Log({ w, r, y, z = 0, look }: { w: number; r: number; y: number; z?: number; look: Look }) {
  return (
    <mesh position={[0, y, z]} rotation-z={Math.PI / 2} material={logMaterials(w)} castShadow={look.shadows} receiveShadow={look.shadows}>
      <cylinderGeometry args={[r, r * 1.05, w, 12]} />
    </mesh>
  );
}

/** Red-and-white striped pole across the fence. */
function Pole({ w, y, z, look }: { w: number; y: number; z: number; look: Look }) {
  return (
    <mesh position={[0, y, z]} rotation-z={Math.PI / 2} castShadow={look.shadows}>
      <cylinderGeometry args={[0.05, 0.05, w, 8]} />
      <meshLambertMaterial map={tex('stripes', 1, Math.round(w / 1.2))} />
    </mesh>
  );
}

/** Rippling water: its texture drifts slowly. */
function Water({ w, d, y, z = 0, opacity = 0.9 }: { w: number; d: number; y: number; z?: number; opacity?: number }) {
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
function Flags({ w, top, look }: { w: number; top: number; look: Look }) {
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

function ObstacleMesh({ o, w, look }: { o: Obstacle; w: number; look: Look }) {
  const d = o.depth;
  const h = o.height;
  const shapes = useMemo(() => {
    if (o.type === 'ramp') return wedge(w, -d / 2, d / 2, 0.35, h, -0.3);
    if (o.type === 'drop') return dropMound(o);
    if (o.type === 'hedge') return brushTop(w, d, h, Math.floor(o.z * 13));
    if (o.type === 'pond') return reeds(w, d - POND_ENTRY, Math.floor(o.z * 7));
    return null;
  }, [o, w, d, h]);
  const sh = look.shadows;

  switch (o.type) {
    case 'log':
      return <Log w={w} r={h / 2} y={h / 2} look={look} />;
    case 'hedge':
      return (
        <group>
          <Box size={[w, h - 0.15, d]} at={[0, (h - 0.15) / 2, 0]} map={tex('brush', Math.round(w / 1.2), 1)} look={look} />
          <mesh geometry={shapes!} castShadow={sh} receiveShadow={sh}>
            <meshLambertMaterial color="#3f7d34" flatShading />
          </mesh>
          {/* Timber frame at the foot */}
          <Box size={[w + 0.1, 0.2, 0.12]} at={[0, 0.1, -d / 2 - 0.02]} map={tex('planks', Math.round(w / 2), 0.25)} look={look} />
        </group>
      );
    case 'oxer': {
      const wingX = w / 2 + 0.2;
      return (
        <group>
          {[-1, 1].map((side) => (
            <group key={side} position={[0, 0, (side * d) / 2]}>
              <Pole w={w} y={h} z={0} look={look} />
              <Pole w={w} y={h * 0.55} z={0} look={look} />
              {[-1, 1].map((s) => (
                <group key={s}>
                  <Box size={[0.15, 1.3, 0.15]} at={[s * wingX, 0.65, 0]} color="#f4f4f0" look={look} />
                  <Box size={[0.2, 0.08, 0.2]} at={[s * wingX, 1.34, 0]} color="#d62f2f" look={look} />
                </group>
              ))}
            </group>
          ))}
        </group>
      );
    }
    case 'water':
      return (
        <group>
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.03, 0]} receiveShadow={sh}>
            <planeGeometry args={[w + 0.6, d + 0.6]} />
            <meshLambertMaterial map={tex('earth', Math.round(w / 2), 2)} />
          </mesh>
          <Water w={w} d={d} y={0.05} />
        </group>
      );
    case 'table':
      return (
        <group>
          <Box size={[w, 0.12, d]} at={[0, h - 0.06, 0]} map={tex('planks', Math.round(w / 2), 1)} look={look} />
          <Box size={[w, h - 0.12, 0.1]} at={[0, (h - 0.12) / 2, -d / 2 + 0.05]} map={tex('planks', Math.round(w / 2), 1)} color="#c9b8a0" look={look} />
          <Box size={[w, h - 0.12, 0.1]} at={[0, (h - 0.12) / 2, d / 2 - 0.05]} map={tex('planks', Math.round(w / 2), 1)} color="#c9b8a0" look={look} />
        </group>
      );
    case 'ramp':
      return (
        <group>
          <mesh geometry={shapes!} castShadow={sh} receiveShadow={sh}>
            <meshLambertMaterial map={tex('planks')} side={THREE.DoubleSide} />
          </mesh>
          <Box size={[w, 0.18, 0.35]} at={[0, h + 0.05, d / 2 - 0.18]} map={tex('brush', Math.round(w / 1.2), 0.3)} look={look} />
        </group>
      );
    case 'ditch':
      return (
        <group>
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.07, 0]} receiveShadow={sh}>
            <planeGeometry args={[w, d]} />
            <meshLambertMaterial map={tex('earth', Math.round(w / 2), 1)} color="#7a6650" />
          </mesh>
          <Box size={[w, 0.12, 0.15]} at={[0, 0.06, -d / 2]} map={tex('planks', Math.round(w / 2), 0.25)} look={look} />
          <Box size={[w, 0.12, 0.15]} at={[0, 0.06, d / 2]} map={tex('planks', Math.round(w / 2), 0.25)} look={look} />
        </group>
      );
    case 'bank':
      return (
        <group>
          <Box size={[w, h + 1, d]} at={[0, (h - 1) / 2, 0]} map={tex('earth', Math.round(w / 2), 1)} look={look} />
          <Box size={[w, 0.05, d]} at={[0, h + 0.02, 0]} map={tex('grass', w / 6, d / 6)} look={look} />
          <Box size={[w + 0.05, 0.16, 0.14]} at={[0, h - 0.08, -d / 2 - 0.02]} map={tex('planks', Math.round(w / 2), 0.25)} look={look} />
        </group>
      );
    case 'drop':
      return (
        <group>
          <mesh geometry={shapes!} castShadow={sh} receiveShadow={sh}>
            <meshLambertMaterial map={tex('grass')} side={THREE.DoubleSide} />
          </mesh>
          <Log w={w} r={h / 2} y={DROP_HEIGHT + h / 2} look={look} />
        </group>
      );
    case 'pond': {
      const waterDepth = d - POND_ENTRY;
      return (
        <group>
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.06, POND_ENTRY / 2]} receiveShadow={sh}>
            <planeGeometry args={[w + 2, waterDepth + 1.5]} />
            <meshLambertMaterial map={tex('earth', Math.round(w / 2), 4)} color="#8a7a5e" />
          </mesh>
          <Water w={w} d={waterDepth} y={0.09} z={POND_ENTRY / 2} opacity={0.85} />
          <mesh geometry={shapes!} position-z={POND_ENTRY / 2}>
            <meshLambertMaterial color="#6f8f3a" flatShading />
          </mesh>
          <Log w={w} r={h / 2} y={h / 2} z={-d / 2 + POND_ENTRY / 2} look={look} />
          <Box size={[w, 0.18, 0.3]} at={[0, 0.09, d / 2]} map={tex('planks', Math.round(w / 2), 0.5)} look={look} />
        </group>
      );
    }
  }
}

/** Highest point of a fence above its base, for flag height. */
function topOf(o: Obstacle): number {
  if (o.type === 'drop') return DROP_HEIGHT + o.height;
  return Math.max(o.height, 0.5);
}

export function Obstacles({ course, quality }: { course: Course; quality: QualitySettings }) {
  const xc = course.kind === 'xc';
  const look: Look = { shadows: quality.shadows };
  return (
    <group>
      {course.obstacles.map((o, i) => {
        const mid = o.z + o.depth / 2;
        const w = xc ? o.width : o.width + 0.3;
        return (
          <group key={i} position={[o.cx, o.base, mid]}>
            <ObstacleMesh o={o} w={w} look={look} />
            {xc && (
              <group position={[0, 0, -o.depth / 2]}>
                <Flags w={w} top={topOf(o)} look={look} />
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}

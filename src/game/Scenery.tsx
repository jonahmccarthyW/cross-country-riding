// Scenery built from low-poly shapes (no model files): trees, bushes, rocks, grass and flowers,
// a grandstand with spectators at the finish, flags along the run-in and marquees by the start.
// Everything is placed from the course seed and drawn with instancing (one draw call per kind).
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { centerX, DROP_RAMP, routeHeading, terrainY, type Course } from '../sim/course';
import { createRng, range } from '../sim/rng';
import type { QualitySettings } from './quality';

const Z_BEFORE = 40;
const Z_AFTER = 80;

// ---------- Geometry ----------

interface Part {
  geo: THREE.BufferGeometry;
  color: string;
  at: [number, number, number];
  scale?: [number, number, number];
  rotY?: number;
  rotZ?: number;
}

/** Merge shapes into one flat-shaded mesh with a slightly different shade on every face. */
function build(parts: Part[], jitter = 0.07): THREE.BufferGeometry {
  let s = 11;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const geos = parts.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    p.geo.dispose();
    for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
    const [sx, sy, sz] = p.scale ?? [1, 1, 1];
    m.compose(new THREE.Vector3(...p.at), q.setFromEuler(e.set(0, p.rotY ?? 0, p.rotZ ?? 0)), new THREE.Vector3(sx, sy, sz));
    g.applyMatrix4(m);
    const c = new THREE.Color(p.color);
    const n = g.getAttribute('position').count;
    const cols = new Float32Array(n * 3);
    for (let f = 0; f < n; f += 3) {
      const k = 1 + (rnd() * 2 - 1) * jitter;
      for (let v = f; v < f + 3 && v < n; v++) cols.set([c.r * k, c.g * k, c.b * k], v * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  });
  const merged = mergeGeometries(geos)!;
  merged.computeVertexNormals();
  return merged;
}

const ico = (r: number, detail = 0) => new THREE.IcosahedronGeometry(r, detail);
const cyl = (r0: number, r1: number, h: number, seg = 6) => new THREE.CylinderGeometry(r1, r0, h, seg);
const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);

const TRUNK = '#5b4028';

function oak(): THREE.BufferGeometry {
  return build([
    { geo: cyl(0.3, 0.2, 2.6), color: TRUNK, at: [0, 1.3, 0] },
    { geo: ico(1.7), color: '#3f7030', at: [0, 3.6, 0] },
    { geo: ico(1.25), color: '#467a33', at: [1.0, 3.2, 0.3] },
    { geo: ico(1.15), color: '#3a682c', at: [-0.9, 3.3, -0.4] },
    { geo: ico(1.05), color: '#4d8338', at: [0.2, 4.6, 0.2] },
    { geo: ico(0.9), color: '#416f31', at: [-0.2, 3.0, 1.0] },
  ]);
}

function pine(): THREE.BufferGeometry {
  return build([
    { geo: cyl(0.22, 0.16, 1.6), color: TRUNK, at: [0, 0.8, 0] },
    { geo: new THREE.ConeGeometry(1.7, 2.6, 7), color: '#2c5a30', at: [0, 2.4, 0] },
    { geo: new THREE.ConeGeometry(1.35, 2.2, 7), color: '#2f6034', at: [0, 3.6, 0], rotY: 0.4 },
    { geo: new THREE.ConeGeometry(0.95, 1.8, 7), color: '#336838', at: [0, 4.8, 0], rotY: 0.8 },
  ]);
}

function birch(): THREE.BufferGeometry {
  return build([
    { geo: cyl(0.14, 0.1, 3.8), color: '#e9e5da', at: [0, 1.9, 0] },
    { geo: cyl(0.145, 0.145, 0.12), color: '#2b2b2b', at: [0, 1.1, 0] },
    { geo: cyl(0.135, 0.135, 0.1), color: '#2b2b2b', at: [0, 2.2, 0] },
    { geo: ico(1.0), color: '#7aa443', at: [0, 4.1, 0], scale: [1, 1.3, 1] },
    { geo: ico(0.75), color: '#86b04a', at: [0.45, 4.8, 0.2] },
    { geo: ico(0.7), color: '#6f9a3c', at: [-0.4, 3.5, 0.3] },
  ]);
}

function bush(): THREE.BufferGeometry {
  return build([
    { geo: ico(0.75), color: '#3f6f2e', at: [0, 0.5, 0] },
    { geo: ico(0.6), color: '#477a33', at: [0.6, 0.38, 0.2] },
    { geo: ico(0.55), color: '#3a6629', at: [-0.55, 0.35, -0.1] },
  ]);
}

function rock(): THREE.BufferGeometry {
  return build([
    { geo: new THREE.DodecahedronGeometry(0.7), color: '#8b8a82', at: [0, 0.2, 0], scale: [1.2, 0.65, 0.9] },
    { geo: new THREE.DodecahedronGeometry(0.35), color: '#7d7c75', at: [0.7, 0.1, 0.3] },
  ], 0.12);
}

/** Three blades of grass, dark at the root and light at the tip. Normals point up so both sides light the same. */
function tuft(): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const root = new THREE.Color('#355f24');
  const tip = new THREE.Color('#9cc95c');
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const lean = 0.12;
    const w = 0.045;
    positions.push(-w * ca, 0, w * sa, w * ca, 0, -w * sa, lean * sa, 0.4, lean * ca);
    colors.push(root.r, root.g, root.b, root.r, root.g, root.b, tip.r, tip.g, tip.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(positions.length / 3).fill([0, 1, 0]).flat(), 3));
  return geo;
}

function flower(): THREE.BufferGeometry {
  return build([
    { geo: cyl(0.01, 0.01, 0.3, 3), color: '#4d7a2e', at: [0, 0.15, 0] },
    { geo: new THREE.OctahedronGeometry(0.07), color: '#ffffff', at: [0, 0.32, 0], scale: [1, 0.6, 1] },
  ], 0);
}

/** Facing +x, 24 m long: four tiers, back wall, roof on posts. */
function grandstand(): THREE.BufferGeometry {
  const parts: Part[] = [];
  for (let i = 0; i < 4; i++) {
    parts.push({ geo: box(1.4, 0.5 * (i + 1), 24), color: '#c4bcac', at: [-i * 1.4 - 0.7, 0.25 * (i + 1), 0] });
  }
  parts.push({ geo: box(0.3, 4.6, 24.4), color: '#8c3b2e', at: [-5.75, 2.3, 0] });
  for (const z of [-12, -12 + 8, 12 - 8, 12]) {
    parts.push({ geo: box(0.18, 5.2, 0.18), color: '#f2f2f2', at: [0.1, 2.6, z] });
  }
  parts.push({ geo: box(7.2, 0.22, 25.2), color: '#2f6b3a', at: [-2.6, 5.15, 0], rotZ: 0.12 });
  parts.push({ geo: box(0.25, 0.6, 25.2), color: '#f2f2f2', at: [0.85, 5.3, 0] });
  for (const z of [-12.4, 12.4]) parts.push({ geo: box(6, 4.6, 0.25), color: '#a8493a', at: [-2.9, 2.3, z] });
  return build(parts, 0.04);
}

/** Marquee: white walls and a red peaked roof. */
function marquee(): THREE.BufferGeometry {
  return build([
    { geo: box(6, 2.2, 5), color: '#f4f2ec', at: [0, 1.1, 0] },
    { geo: new THREE.ConeGeometry(4.3, 2, 4), color: '#c0392b', at: [0, 3.2, 0], rotY: Math.PI / 4, scale: [1, 1, 0.84] },
    { geo: cyl(0.05, 0.05, 1, 4), color: '#dddddd', at: [0, 4.6, 0] },
  ], 0.04);
}

/** Spectator, facing +z: legs and head (shirt is separate so it can take its own colour). */
function person(): THREE.BufferGeometry {
  return build([
    { geo: box(0.32, 0.8, 0.22), color: '#2d3440', at: [0, 0.4, 0] },
    { geo: ico(0.14), color: '#e0b08a', at: [0, 1.56, 0] },
  ], 0.04);
}
function shirt(): THREE.BufferGeometry {
  return build([
    { geo: box(0.44, 0.62, 0.26), color: '#ffffff', at: [0, 1.12, 0] },
    { geo: box(0.12, 0.5, 0.12), color: '#ffffff', at: [0.28, 1.12, 0] },
    { geo: box(0.12, 0.5, 0.12), color: '#ffffff', at: [-0.28, 1.12, 0] },
  ], 0.03);
}

function pole(): THREE.BufferGeometry {
  return build([{ geo: cyl(0.04, 0.03, 3.2, 5), color: '#eeeeee', at: [0, 1.6, 0] }], 0);
}
function pennant(): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute([0, 3.1, 0, 0, 2.6, 0, 0.75, 2.85, 0], 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute([1, 1, 1, 1, 1, 1, 1, 1, 1], 3));
  geo.computeVertexNormals();
  return geo;
}

// ---------- Placement ----------

interface Item {
  x: number;
  y: number;
  z: number;
  rot: number;
  s: number;
  color: THREE.Color;
}

const WHITE = new THREE.Color(1, 1, 1);
const tint = (rng: () => number, amount: number) => new THREE.Color(1, 1, 1).multiplyScalar(1 + (rng() * 2 - 1) * amount);

/** Keeps scenery off the fences (and drop run-ups). */
function nearFence(course: Course, x: number, z: number, margin: number): boolean {
  return course.obstacles.some((o) => {
    const z0 = o.z - (o.type === 'drop' ? DROP_RAMP : 0) - margin;
    const z1 = o.z + o.depth + margin;
    return z > z0 && z < z1 && Math.abs(x - o.cx) < o.width / 2 + margin;
  });
}

/** Grandstand placement: right-hand side (−x) of the run-in, just before the finish line. */
function standSpot(course: Course) {
  const z = course.length - 12;
  const off = course.kind === 'xc' ? 18 : course.halfWidth + 13;
  const cx = centerX(course, z);
  return { x: cx - off, z, y: terrainY(course, cx - off, z) - 0.2, rot: routeHeading(course, z) };
}

function inFinishArea(course: Course, x: number, z: number): boolean {
  const s = standSpot(course);
  return Math.abs(z - s.z) < 22 && Math.abs(x - s.x) < 14;
}

interface Layout {
  oak: Item[];
  pine: Item[];
  birch: Item[];
  bush: Item[];
  rock: Item[];
  grass: Item[];
  flowers: Item[];
  people: Item[];
  shirts: Item[];
  poles: Item[];
  pennants: Item[];
  marquees: Item[];
}

const FLOWER_COLOURS = ['#ffffff', '#f7d94c', '#b48be0', '#f29ab8', '#ffffff', '#f7d94c'].map((c) => new THREE.Color(c));
const SHIRT_COLOURS = ['#d33b3b', '#2f6fd1', '#f2c230', '#2e9e5b', '#ffffff', '#ef7d2d', '#7b4fc9', '#1f2a44', '#e85d9a', '#9bd3e8'].map((c) => new THREE.Color(c));
const SKIN = ['#f1c9a5', '#e0ac85', '#c68b62', '#8d5a3b', '#f5d6bd'].map((c) => new THREE.Color(c));

function layout(course: Course, q: QualitySettings): Layout {
  const rng = createRng(course.seed ^ 0x5bd1e995);
  const xc = course.kind === 'xc';
  const hw = course.halfWidth;
  const out: Layout = { oak: [], pine: [], birch: [], bush: [], rock: [], grass: [], flowers: [], people: [], shirts: [], poles: [], pennants: [], marquees: [] };
  const z0 = -Z_BEFORE;
  const z1 = course.length + Z_AFTER;
  const at = (x: number, z: number, s: number, color = WHITE): Item => ({ x, y: terrainY(course, x, z), z, rot: rng() * Math.PI * 2, s, color });
  const blocked = (x: number, z: number, margin: number) => nearFence(course, x, z, margin) || inFinishArea(course, x, z);

  // Trees: single trees and small copses.
  const near = xc ? 14 : 12;
  const far = xc ? 150 : 95;
  const nTrees = Math.floor((course.length / (xc ? 4 : 6)) * q.scenery);
  for (let n = 0; n < nTrees; ) {
    const z = range(rng, z0, z1);
    const side = rng() < 0.5 ? -1 : 1;
    const x = centerX(course, z) + side * range(rng, near, far);
    const copse = rng() < 0.25 ? 3 + Math.floor(rng() * 4) : 1;
    for (let k = 0; k < copse && n < nTrees; k++, n++) {
      const tx = x + (copse > 1 ? range(rng, -7, 7) : 0);
      const tz = z + (copse > 1 ? range(rng, -7, 7) : 0);
      if (Math.abs(tx - centerX(course, tz)) < near || blocked(tx, tz, 8)) continue;
      const r = rng();
      const list = r < 0.4 ? out.oak : r < 0.75 ? out.pine : out.birch;
      list.push(at(tx, tz, range(rng, 0.8, 1.5), tint(rng, 0.12)));
    }
  }

  // Bushes: along the rails (steeplechase) or field edges, plus some in the open.
  const nBush = Math.floor((course.length / (xc ? 8 : 7)) * q.scenery);
  for (let n = 0; n < nBush; n++) {
    const z = range(rng, z0, z1);
    const side = rng() < 0.5 ? -1 : 1;
    const off = xc ? (rng() < 0.6 ? range(rng, hw + 1.5, hw + 6) : range(rng, 10, hw - 3)) : range(rng, hw + 1.2, hw + 10);
    const x = centerX(course, z) + side * off;
    if (blocked(x, z, 4)) continue;
    out.bush.push(at(x, z, range(rng, 0.7, 1.5), tint(rng, 0.12)));
  }

  // Rocks (cross country only).
  if (xc) {
    const nRock = Math.floor((course.length / 22) * q.scenery);
    for (let n = 0; n < nRock; n++) {
      const z = range(rng, z0, z1);
      const x = centerX(course, z) + (rng() < 0.5 ? -1 : 1) * range(rng, 8, 70);
      if (blocked(x, z, 4)) continue;
      const it = at(x, z, range(rng, 0.5, 1.6), tint(rng, 0.1));
      it.y -= 0.1;
      out.rock.push(it);
    }
  }

  // Grass tufts, with flowers among them.
  const nGrass = Math.floor(course.length * q.grassPerMetre);
  for (let n = 0; n < nGrass; n++) {
    const z = range(rng, z0, course.length + Z_AFTER * 0.5);
    const side = rng() < 0.5 ? -1 : 1;
    const off = xc ? range(rng, 4.6, 60) : range(rng, hw + 0.45, hw + 24);
    const x = centerX(course, z) + side * off;
    if (nearFence(course, x, z, 1.5)) continue;
    const it = at(x, z, range(rng, 0.6, 1.35), tint(rng, 0.15));
    out.grass.push(it);
    if (rng() < 0.14) {
      const f = at(x + range(rng, -0.2, 0.2), z + range(rng, -0.2, 0.2), range(rng, 0.8, 1.3), FLOWER_COLOURS[Math.floor(rng() * FLOWER_COLOURS.length)]);
      out.flowers.push(f);
    }
  }

  // Spectators: in the grandstand, then along the run-in.
  const stand = standSpot(course);
  const cos = Math.cos(stand.rot);
  const sin = Math.sin(stand.rot);
  const person = (x: number, y: number, z: number, faceX: number, faceZ: number) => {
    const rot = Math.atan2(faceX, faceZ) + range(rng, -0.4, 0.4);
    const shirt = SHIRT_COLOURS[Math.floor(rng() * SHIRT_COLOURS.length)];
    const skin = SKIN[Math.floor(rng() * SKIN.length)];
    const s = range(rng, 0.92, 1.08);
    out.people.push({ x, y, z, rot, s, color: skin });
    out.shirts.push({ x, y, z, rot, s, color: shirt });
  };
  const standCount = Math.min(Math.floor(q.spectators * 0.5), 4 * 32);
  const seats = Math.ceil(standCount / 4);
  for (let i = 0; i < standCount; i++) {
    const row = i % 4;
    const seat = Math.floor(i / 4);
    if (rng() < 0.15) continue;
    // Local (stand faces +x): row back along −x, seats spread along z.
    const lx = -row * 1.4 - 0.7;
    const lz = -11 + (seat + 0.5) * (22 / seats) + range(rng, -0.1, 0.1);
    const x = stand.x + lx * cos + lz * sin;
    const z = stand.z - lx * sin + lz * cos;
    person(x, stand.y + 0.5 * (row + 1), z, cos, -sin);
  }
  const railCount = q.spectators - out.people.length;
  for (let i = 0; i < railCount; i++) {
    const z = course.length - range(rng, 2, 75);
    const side = rng() < 0.5 ? -1 : 1;
    const off = xc ? range(rng, 6.5, 10) : range(rng, hw + 0.9, hw + 3.2);
    const cx = centerX(course, z);
    const x = cx + side * off;
    if (inFinishArea(course, x, z) || nearFence(course, x, z, 2)) continue;
    person(x, terrainY(course, x, z), z, -side, 0);
  }

  // Flags along the run-in, both sides.
  for (let i = 0; i < 9; i++) {
    for (const side of [-1, 1]) {
      const z = course.length - 6 - i * 8;
      const x = centerX(course, z) + side * (xc ? 5.5 : hw + 0.6);
      if (inFinishArea(course, x, z)) continue;
      const colour = SHIRT_COLOURS[(i * 3 + (side > 0 ? 1 : 0)) % SHIRT_COLOURS.length];
      const y = terrainY(course, x, z);
      out.poles.push({ x, y, z, rot: 0, s: 1, color: WHITE });
      out.pennants.push({ x, y, z, rot: Math.PI / 2 + side * 0.3, s: 1, color: colour });
    }
  }

  // Marquees by the start, on the left.
  for (const z of [-14, -3]) {
    const off = xc ? 18 : hw + 14;
    const x = centerX(course, z) + off;
    out.marquees.push({ x, y: terrainY(course, x, z) - 0.05, z, rot: 0, s: 1, color: WHITE });
  }
  return out;
}

// ---------- Components ----------

function Instances({ geometry, items, shadows, cast = true, doubleSide = false }: { geometry: THREE.BufferGeometry; items: Item[]; shadows: boolean; cast?: boolean; doubleSide?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    const pos = new THREE.Vector3();
    const scale = new THREE.Vector3();
    items.forEach((it, i) => {
      m.compose(pos.set(it.x, it.y, it.z), q.setFromAxisAngle(up, it.rot), scale.setScalar(it.s));
      mesh.setMatrixAt(i, m);
      mesh.setColorAt(i, it.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  if (items.length === 0) return null;
  return (
    <instancedMesh key={items.length} ref={ref} args={[geometry, undefined, items.length]} castShadow={shadows && cast} receiveShadow={shadows}>
      <meshLambertMaterial vertexColors side={doubleSide ? THREE.DoubleSide : THREE.FrontSide} />
    </instancedMesh>
  );
}

const GEOMETRY = {
  oak: oak(),
  pine: pine(),
  birch: birch(),
  bush: bush(),
  rock: rock(),
  grass: tuft(),
  flowers: flower(),
  people: person(),
  shirts: shirt(),
  poles: pole(),
  pennants: pennant(),
  marquees: marquee(),
};

export function Scenery({ course, quality }: { course: Course; quality: QualitySettings }) {
  const items = useMemo(() => layout(course, quality), [course, quality]);
  const standGeo = useMemo(grandstand, []);
  const stand = standSpot(course);
  const sh = quality.shadows;
  return (
    <group>
      <Instances geometry={GEOMETRY.oak} items={items.oak} shadows={sh} />
      <Instances geometry={GEOMETRY.pine} items={items.pine} shadows={sh} />
      <Instances geometry={GEOMETRY.birch} items={items.birch} shadows={sh} />
      <Instances geometry={GEOMETRY.bush} items={items.bush} shadows={sh} />
      <Instances geometry={GEOMETRY.rock} items={items.rock} shadows={sh} />
      <Instances geometry={GEOMETRY.grass} items={items.grass} shadows={sh} cast={false} doubleSide />
      <Instances geometry={GEOMETRY.flowers} items={items.flowers} shadows={sh} cast={false} />
      <Instances geometry={GEOMETRY.people} items={items.people} shadows={sh} />
      <Instances geometry={GEOMETRY.shirts} items={items.shirts} shadows={sh} />
      <Instances geometry={GEOMETRY.poles} items={items.poles} shadows={sh} />
      <Instances geometry={GEOMETRY.pennants} items={items.pennants} shadows={sh} doubleSide />
      <Instances geometry={GEOMETRY.marquees} items={items.marquees} shadows={sh} />
      <mesh geometry={standGeo} position={[stand.x, stand.y, stand.z]} rotation-y={stand.rot} castShadow={sh} receiveShadow={sh}>
        <meshLambertMaterial vertexColors />
      </mesh>
    </group>
  );
}

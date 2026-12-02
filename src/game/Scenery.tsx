// Scenery built from low-poly shapes (no model files): trees, bushes, rocks, grass and flowers,
// a grandstand with spectators at the finish, flags along the run-in and marquees by the start.
// Props the horse can reach come from the course (course.props, solid in the race); this file adds
// the ones out of reach beyond the field edge or rails. Drawn with instancing (one draw call per kind).
import { useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Prop } from '../sim/content/props';
import { PROPS } from '../sim/content/props';
import { centerX, terrainY, type Course } from '../sim/course';
import { inFinishArea, marqueeSpots, nearFence, standSpot } from '../sim/props';
import { createRng, range, type Rng } from '../sim/rng';
import { BIOME_LOOKS, type BiomeLook } from './content/biomes';
import { PROP_LOOKS } from './content/props';
import { personGeometry, SHIRT_COLOURS, shirtGeometry, SKIN } from './content/props/people';
import { box, build, cyl, type Part } from './lowpoly';
import type { QualitySettings } from './quality';

const Z_BEFORE = 40;
const Z_AFTER = 80;

// ---------- Geometry ----------

/** Three blades of grass, dark at the root and light at the tip. Normals point up so both sides light the same. */
function tuft(look: BiomeLook): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const root = new THREE.Color(look.grass.root);
  const tip = new THREE.Color(look.grass.tip);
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
const tint = (rng: Rng, amount: number) => new THREE.Color(1, 1, 1).multiplyScalar(1 + (rng() * 2 - 1) * amount);

interface Layout {
  /** Out-of-reach trees, bushes and rocks (same shape as course.props, but only for looks). */
  decor: Prop[];
  grass: Item[];
  flowers: Item[];
  people: Item[];
  shirts: Item[];
  poles: Item[];
  pennants: Item[];
  marquees: Item[];
}

const FLOWER_COLOURS = ['#ffffff', '#f7d94c', '#b48be0', '#f29ab8', '#ffffff', '#f7d94c'].map((c) => new THREE.Color(c));

function layout(course: Course, q: QualitySettings, look: BiomeLook): Layout {
  const rng = createRng(course.seed ^ 0x5bd1e995);
  const xc = course.kind === 'xc';
  const hw = course.halfWidth;
  const out: Layout = { decor: [], grass: [], flowers: [], people: [], shirts: [], poles: [], pennants: [], marquees: [] };
  const z0 = -Z_BEFORE;
  const z1 = course.length + Z_AFTER;
  const at = (x: number, z: number, s: number, color = WHITE): Item => ({ x, y: terrainY(course, x, z), z, rot: rng() * Math.PI * 2, s, color });
  const blocked = (x: number, z: number, margin: number) => nearFence(course, x, z, margin) || inFinishArea(course, x, z);
  const decor = (type: string, x: number, z: number, s: number) => {
    const def = PROPS[type];
    out.decor.push({ type, x, y: terrainY(course, x, z), z, s, rot: rng() * Math.PI * 2, r: def ? def.radius * s : 0, shade: rng() * 2 - 1 });
  };
  // Out of reach: beyond the cross-country field edge, or outside the steeplechase rails.
  const reach = xc ? hw + 3 : 12;

  // Trees: single trees and small copses.
  const far = xc ? 150 : 95;
  const nTrees = Math.floor((course.length / (xc ? 5 : 6)) * q.scenery * look.decorAmount);
  for (let n = 0; n < nTrees; ) {
    const z = range(rng, z0, z1);
    const side = rng() < 0.5 ? -1 : 1;
    const x = centerX(course, z) + side * range(rng, reach, far);
    const copse = rng() < 0.25 ? 3 + Math.floor(rng() * 4) : 1;
    for (let k = 0; k < copse && n < nTrees; k++, n++) {
      const tx = x + (copse > 1 ? range(rng, -7, 7) : 0);
      const tz = z + (copse > 1 ? range(rng, -7, 7) : 0);
      if (Math.abs(tx - centerX(course, tz)) < reach || blocked(tx, tz, 8)) continue;
      decor(look.decorTrees[Math.floor(rng() * look.decorTrees.length)], tx, tz, range(rng, 0.8, 1.5));
    }
  }

  // Bushes along the rails (steeplechase) or just outside the field edge.
  const nBush = look.decorBush ? Math.floor((course.length / (xc ? 12 : 7)) * q.scenery) : 0;
  for (let n = 0; n < nBush; n++) {
    const z = range(rng, z0, z1);
    const side = rng() < 0.5 ? -1 : 1;
    const off = xc ? range(rng, hw + 1.5, hw + 6) : range(rng, hw + 1.2, hw + 10);
    const x = centerX(course, z) + side * off;
    if (blocked(x, z, 4)) continue;
    decor(look.decorBush!, x, z, range(rng, 0.7, 1.5));
  }

  // Rocks beyond the cross-country field.
  if (xc) {
    const nRock = Math.floor((course.length / 40) * q.scenery);
    for (let n = 0; n < nRock; n++) {
      const z = range(rng, z0, z1);
      const x = centerX(course, z) + (rng() < 0.5 ? -1 : 1) * range(rng, hw + 2, 80);
      decor(look.decorRock, x, z, range(rng, 0.5, 1.6));
    }
  }

  // Grass tufts, with flowers among them.
  const nGrass = Math.floor(course.length * q.grassPerMetre * look.grass.amount);
  for (let n = 0; n < nGrass; n++) {
    const z = range(rng, z0, course.length + Z_AFTER * 0.5);
    const side = rng() < 0.5 ? -1 : 1;
    const off = xc ? range(rng, 4.6, 60) : range(rng, hw + 0.45, hw + 24);
    const x = centerX(course, z) + side * off;
    if (nearFence(course, x, z, 1.5)) continue;
    const it = at(x, z, range(rng, 0.6, 1.35), tint(rng, 0.15));
    out.grass.push(it);
    if (look.grass.flowers && rng() < 0.14) {
      const f = at(x + range(rng, -0.2, 0.2), z + range(rng, -0.2, 0.2), range(rng, 0.8, 1.3), FLOWER_COLOURS[Math.floor(rng() * FLOWER_COLOURS.length)]);
      out.flowers.push(f);
    }
  }

  // Spectators: in the grandstand, then (steeplechase) behind the rails along the run-in. The
  // cross-country run-in crowd is in course.props (they're solid).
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
  if (!xc) {
    const railCount = q.spectators - out.people.length;
    for (let i = 0; i < railCount; i++) {
      const z = course.length - range(rng, 2, 75);
      const side = rng() < 0.5 ? -1 : 1;
      const x = centerX(course, z) + side * range(rng, hw + 0.9, hw + 3.2);
      if (inFinishArea(course, x, z) || nearFence(course, x, z, 2)) continue;
      person(x, terrainY(course, x, z), z, -side, 0);
    }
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

  // Marquees by the start.
  for (const m of marqueeSpots(course)) out.marquees.push({ ...m, rot: 0, s: 1, color: WHITE });
  return out;
}

/** Props grouped by type, as instances to draw (each look part gets its own list, for its colours). */
function propInstances(props: Prop[]): { key: string; geometry: THREE.BufferGeometry; items: Item[]; cast: boolean; doubleSide: boolean }[] {
  const byType = new Map<string, Prop[]>();
  for (const p of props) {
    if (!PROP_LOOKS[p.type]) continue;
    const list = byType.get(p.type);
    if (list) list.push(p);
    else byType.set(p.type, [p]);
  }
  const out: { key: string; geometry: THREE.BufferGeometry; items: Item[]; cast: boolean; doubleSide: boolean }[] = [];
  for (const [type, list] of byType) {
    PROP_LOOKS[type].parts.forEach((part, k) => {
      out.push({
        key: `${type}:${k}`,
        geometry: part.geometry,
        cast: part.castShadow ?? true,
        doubleSide: part.doubleSide ?? false,
        items: list.map((p, i) => ({
          x: p.x,
          y: p.y,
          z: p.z,
          rot: p.rot,
          s: p.s,
          color: part.colour ? part.colour(p, i) : new THREE.Color(1, 1, 1).multiplyScalar(1 + p.shade * 0.12),
        })),
      });
    });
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
  flowers: flower(),
  people: personGeometry(),
  shirts: shirtGeometry(),
  poles: pole(),
  pennants: pennant(),
  marquees: marquee(),
};

const tufts = new Map<string, THREE.BufferGeometry>();
function grassFor(look: BiomeLook): THREE.BufferGeometry {
  const key = look.grass.root + look.grass.tip;
  let g = tufts.get(key);
  if (!g) {
    g = tuft(look);
    tufts.set(key, g);
  }
  return g;
}

export function Scenery({ course, quality }: { course: Course; quality: QualitySettings }) {
  const look = BIOME_LOOKS[course.biome];
  const items = useMemo(() => layout(course, quality, look), [course, quality, look]);
  const props = useMemo(() => propInstances([...course.props, ...items.decor]), [course, items]);
  const standGeo = useMemo(grandstand, []);
  const stand = standSpot(course);
  const sh = quality.shadows;
  return (
    <group>
      {props.map((p) => (
        <Instances key={p.key} geometry={p.geometry} items={p.items} shadows={sh} cast={p.cast} doubleSide={p.doubleSide} />
      ))}
      <Instances geometry={grassFor(look)} items={items.grass} shadows={sh} cast={false} doubleSide />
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

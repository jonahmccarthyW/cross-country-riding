// The tournament ground: the lists with their barrier and rails, stands and a crowd, banners, striped
// pavilions, and a castle beyond. The people, trees, stands and sky are the race's own.
import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import { RIDER_COLOURS, type Pattern, type RiderColour } from '../../shared/riders';
import { placeProp, SHIRT_COLOURS } from '../game/content/props';
import type { CourseLook } from '../game/content/skies';
import { box, build, cone, cyl, type Part } from '../game/lowpoly';
import type { QualitySettings } from '../game/quality';
import { silksTexture } from '../game/Rider';
import { useSceneryModels } from '../game/scenery/models';
import { STAND, standTier } from '../game/scenery/layout';
import { Scatter, type Placed } from '../game/scenery/Scatter';
import { GEOMETRY, Instances } from '../game/Scenery';
import { GRASS_TILE, GroundMaterial, surface } from '../game/Track';
import { createRng, pick, range } from '../sim/rng';
import { reflect } from './armour';

/** Half the length of the barrier and of the lists (m). */
const BARRIER = 48;
const LISTS = 84;
const RAIL_X = 6.5;
const STANDS = [-26, 0, 26];

/** The barrier down the middle: striped cloth over boards, with a scalloped edge and a rail along the top. */
function barrier(): THREE.BufferGeometry {
  const parts: Part[] = [];
  for (let z = -BARRIER, k = 0; z < BARRIER; z += 1.5, k++) {
    const color = ['#c9342e', '#f4ecd8', '#26509a', '#f4ecd8'][k % 4];
    parts.push({ geo: box(0.09, 1.12, 1.5), color, at: [0, 0.66, z + 0.75] });
    parts.push({ geo: cyl(0.75, 0.75, 0.1, 14), color, at: [0, 0.13, z + 0.75], rotZ: Math.PI / 2, scale: [0.16, 1, 1] });
    if (k % 2 === 0) {
      parts.push({ geo: cyl(0.06, 0.06, 1.42, 8), color: '#6b4a2c', at: [0, 0.71, z] });
      parts.push({ geo: new THREE.SphereGeometry(0.085, 8, 6), color: '#e0a83c', at: [0, 1.46, z] });
    }
  }
  parts.push({ geo: box(0.15, 0.09, BARRIER * 2), color: '#7a5532', at: [0, 1.27, 0] });
  return build(parts, 0.03);
}

/** Rails along both sides of the lists, to keep the crowd off. */
function rails(): THREE.BufferGeometry {
  const parts: Part[] = [];
  for (const s of [-1, 1]) {
    for (let z = -LISTS; z <= LISTS; z += 3) parts.push({ geo: cyl(0.06, 0.05, 1.15, 6), color: '#6b4a2c', at: [s * RAIL_X, 0.55, z] });
    for (const y of [0.55, 1.0]) parts.push({ geo: box(0.05, 0.09, LISTS * 2), color: '#8a633c', at: [s * RAIL_X, y, 0] });
  }
  return build(parts, 0.08);
}

/** A round striped tent: walls, a swept-in roof with a dagged edge, and a golden ball on top. */
function pavilion(a: string, b: string): THREE.BufferGeometry {
  const SIDES = 16;
  const parts: Part[] = [];
  /** One coloured slice of a turned shape. */
  const slice = (profile: [number, number][], k: number) =>
    new THREE.LatheGeometry(profile.map(([r, y]) => new THREE.Vector2(r, y)), 1, (k / SIDES) * Math.PI * 2, (Math.PI * 2) / SIDES);
  for (let k = 0; k < SIDES; k++) {
    const color = k % 2 ? a : b;
    if (k !== 0) parts.push({ geo: slice([[2.5, 0], [2.4, 2.2]], k), color, at: [0, 0, 0] }); // the first is the way in
    parts.push({ geo: slice([[2.72, 1.95], [2.75, 2.2], [1.7, 2.95], [0.85, 3.85], [0.3, 4.75], [0.05, 5.3]], k), color, at: [0, 0, 0] });
  }
  parts.push({ geo: new THREE.CircleGeometry(2.4, 16).rotateX(-Math.PI / 2), color: '#5b4632', at: [0, 0.03, 0] });
  parts.push({ geo: new THREE.SphereGeometry(0.14, 10, 8), color: '#e0a83c', at: [0, 5.35, 0] });
  return build(parts, 0.03);
}

function castle(): THREE.BufferGeometry {
  const STONE = '#a8a294';
  const parts: Part[] = [];
  const tower = (x: number, z: number, r: number, h: number, roof: string) => {
    parts.push({ geo: cyl(r * 1.08, r, h, 14), color: STONE, at: [x, h / 2, z] });
    parts.push({ geo: cyl(r * 1.15, r * 1.15, 1.6, 14), color: '#b5afa0', at: [x, h, z] });
    parts.push({ geo: cone(r * 1.2, r * 2.3, 14), color: roof, at: [x, h + 0.8 + r * 1.15, z] });
    parts.push({ geo: box(0.6, 1.8, r * 2.04), color: '#3a3630', at: [x, h * 0.62, z] });
  };
  const wall = (x: number, w: number, h: number, z = 0) => {
    parts.push({ geo: box(w, h, 3), color: STONE, at: [x, h / 2, z] });
    for (let k = 0; k < w / 2; k++) if (k % 2 === 0) parts.push({ geo: box(1.9, 1.3, 3), color: '#b5afa0', at: [x - w / 2 + 1 + k * 2, h + 0.65, z] });
  };
  wall(0, 56, 11);
  wall(0, 26, 21, 12);
  parts.push({ geo: box(6, 7, 3.3), color: '#3a2c1e', at: [0, 3.5, 0] });
  for (const [x, z, r, h, c] of [[-28, 0, 4.4, 17, '#4b5f86'], [28, 0, 4.4, 17, '#4b5f86'], [-6.5, 0, 3, 16, '#8d3b33'], [6.5, 0, 3, 16, '#8d3b33'], [-13, 12, 4, 30, '#4b5f86'], [13, 12, 3.6, 27, '#4b5f86'], [2, 16, 4.6, 36, '#8d3b33']] as const) tower(x, z, r, h, c);
  return build(parts, 0.05);
}

const SHAPES = {
  barrier: barrier(),
  rails: rails(),
  castle: castle(),
  tents: ([['#c9342e', '#f4ecd8'], ['#26509a', '#f4ecd8'], ['#2f7d4a', '#e9c85a'], ['#7a3f9a', '#f4ecd8']] as const).map(([a, b]) => pavilion(a, b)),
};

const TENTS: [x: number, z: number, kind: number][] = [
  [-19, -46, 0], [-26, -40, 1], [19, 47, 1], [26, 41, 2], [18, -50, 2], [27, -43, 3], [-19, 50, 3], [-27, 44, 0], [-11, -92, 1], [10, -95, 0], [-10, 96, 2], [12, 93, 3],
];

const BANNERS: [RiderColour, RiderColour, Pattern][] = [
  ['red', 'yellow', 'quartered'], ['blue', 'white', 'stars'], ['green', 'white', 'stripes'], ['purple', 'yellow', 'diamond'], ['orange', 'black', 'sash'], ['navy', 'red', 'hoops'],
];
const BANNER = new THREE.PlaneGeometry(0.95, 2.6, 1, 14);

/** Long banners hanging along the lists, stirring in the wind. */
function Banners({ shadows }: { shadows: boolean }) {
  const materials = useMemo(
    () => BANNERS.map(([a, b, p]) => new THREE.MeshLambertMaterial({ map: silksTexture(RIDER_COLOURS[a], RIDER_COLOURS[b], p, true), side: THREE.DoubleSide })),
    [],
  );
  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials]);
  const group = useRef<THREE.Group>(null);
  useFrame(({ clock }) => group.current?.children.forEach((o, i) => void (o.rotation.x = 0.05 + Math.sin(clock.elapsedTime * 1.3 + i * 1.7) * 0.05)));
  const spots = useMemo(() => [-1, 1].flatMap((s) => [-60, -45, -13, 13, 45, 60].map((z) => ({ s, z }))), []);
  const poles = useMemo(() => spots.map(({ s, z }) => ({ x: s * (RAIL_X + 0.5), y: 0, z, rot: 0 })), [spots]);
  return (
    <>
      {[0, 2.2].map((y) => (
        <group key={y} position-y={y}>
          <Instances geometry={GEOMETRY.pole} items={poles} shadows={shadows} />
        </group>
      ))}
      <group ref={group}>
        {spots.map(({ s, z }, i) => (
          <group key={i} position={[s * (RAIL_X + 0.5), 5.2, z]}>
            <mesh geometry={BANNER} material={materials[i % materials.length]} position={[s * 0.55, -1.35, 0]} castShadow={shadows} />
          </group>
        ))}
      </group>
    </>
  );
}

/** The crowd in the stands and along the rails, and trees round the field. */
function People({ look, quality }: { look: CourseLook; quality: QualitySettings }) {
  const models = useSceneryModels(look.snow);
  const items = useMemo(() => {
    const rng = createRng(1415);
    const out: Placed[] = [];
    const add = (type: string, x: number, y: number, z: number, s: number, rot: number) => {
      const p = placeProp({ type, x, y, z, s, rot, r: 0, shade: rng() * 2 - 1 });
      if (p) out.push(p);
    };
    const people = quality.spectators * 1.6;
    const seats = STANDS.length * 2 * STAND.tiers * STAND.long;
    for (const s of [-1, 1]) {
      for (const at of STANDS) {
        for (let row = 0; row < STAND.tiers; row++) {
          const { back, up } = standTier(row);
          for (let k = 0; k < STAND.long; k++) {
            if (rng() > (people * 0.75) / seats) continue;
            add('spectator', s * (11 + back), up, at + (k - 11.5) * 0.94 + range(rng, -0.12, 0.12), range(rng, 0.92, 1.08), (-s * Math.PI) / 2 + range(rng, -0.4, 0.4));
          }
        }
      }
    }
    for (let i = 0; i < people * 0.4; i++) {
      const s = rng() < 0.5 ? -1 : 1;
      const z = (rng() < 0.5 ? -1 : 1) * range(rng, 40, LISTS);
      add('spectator', s * range(rng, RAIL_X + 0.9, RAIL_X + 3.4), 0, z, range(rng, 0.9, 1.08), (-s * Math.PI) / 2 + range(rng, -0.6, 0.6));
    }
    for (let i = 0; i < 170 * quality.scenery; i++) {
      const s = rng() < 0.5 ? -1 : 1;
      const z = range(rng, -150, 210);
      add(pick(rng, ['oak', 'oak', 'birch', 'pine', 'bush']), s * range(rng, 36, 95), 0, z, range(rng, 0.9, 1.6), rng() * Math.PI * 2);
    }
    return out;
  }, [quality]);
  return <Scatter items={items} models={models} view={look.fog[1]} detail={quality.detail} shadows={quality.shadows} />;
}

/** What the armour reflects: this sky, the sun in it, and the ground. */
export function Reflections({ look }: { look: CourseLook }) {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    const world = new THREE.Scene();
    const dome = new THREE.SphereGeometry(50, 32, 24);
    const pos = dome.getAttribute('position');
    const sun = new THREE.Vector3(...look.sunDir).normalize();
    const [ground, haze, zenith] = ['#4d5a34', look.haze, look.zenith].map((c) => new THREE.Color(c));
    const v = new THREE.Vector3();
    const c = new THREE.Color();
    const colours: number[] = [];
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).normalize();
      if (v.y < -0.02) c.copy(ground).multiplyScalar(0.75 + v.y * 0.4);
      else if (v.y < 0.07) c.copy(ground).multiplyScalar(0.35); // the crowd and trees: a dark line that makes metal look like metal
      else c.copy(haze).lerp(zenith, Math.min(1, v.y * 1.4)).multiplyScalar(1.25);
      c.addScalar(2.2 * Math.max(0, v.dot(sun)) ** 60);
      colours.push(c.r, c.g, c.b);
    }
    dome.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
    const paint = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide });
    world.add(new THREE.Mesh(dome, paint));
    const pmrem = new THREE.PMREMGenerator(gl);
    const made = pmrem.fromScene(world, 0.01);
    reflect(made.texture);
    dome.dispose();
    paint.dispose();
    pmrem.dispose();
    return () => {
      reflect(null);
      made.dispose();
    };
  }, [gl, look]);
  return null;
}

export function Arena({ look, quality }: { look: CourseLook; quality: QualitySettings }) {
  const sh = quality.shadows;
  const tents = useMemo(() => SHAPES.tents.map((_, kind) => TENTS.filter((t) => t[2] === kind).map(([x, z]) => ({ x, y: 0, z, rot: Math.atan2(-x, -z) }))), []);
  const pennants = useMemo(() => TENTS.map(([x, z], i) => ({ x, y: 2.6, z, rot: 0.4, color: SHIRT_COLOURS[i % SHIRT_COLOURS.length] })), []);
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} receiveShadow={sh}>
        <planeGeometry args={[700, 900]} />
        <GroundMaterial worn {...surface('grass', quality, 700 / GRASS_TILE, 900 / GRASS_TILE)} />
      </mesh>
      <mesh rotation-x={-Math.PI / 2} position-y={0.02} receiveShadow={sh}>
        <planeGeometry args={[RAIL_X * 2, LISTS * 2]} />
        <GroundMaterial layer={1} {...surface('dirt', quality, 4, 50)} />
      </mesh>
      {[SHAPES.barrier, SHAPES.rails].map((g, i) => (
        <mesh key={i} geometry={g} castShadow={sh} receiveShadow={sh}>
          <meshLambertMaterial vertexColors />
        </mesh>
      ))}
      <mesh geometry={SHAPES.castle} position={[-34, 0, 205]} rotation-y={0.25}>
        <meshLambertMaterial vertexColors />
      </mesh>
      {STANDS.flatMap((z) =>
        [-1, 1].map((s) => (
          <mesh key={`${s}${z}`} geometry={GEOMETRY.stand} position={[s * 11, 0, z]} rotation-y={s < 0 ? 0 : Math.PI} castShadow={sh} receiveShadow={sh}>
            <meshLambertMaterial vertexColors />
          </mesh>
        )),
      )}
      {SHAPES.tents.map((g, i) => (
        <Instances key={i} geometry={g} items={tents[i]} shadows={sh} doubleSide />
      ))}
      <Instances geometry={GEOMETRY.pennant} items={pennants} shadows={sh} doubleSide />
      <Banners shadows={sh} />
      <Suspense fallback={null}>
        <People look={look} quality={quality} />
      </Suspense>
    </group>
  );
}

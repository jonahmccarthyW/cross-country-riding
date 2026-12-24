// The scenery: trees, plants, rocks, farm buildings and people (models, see scenery/), plus a grandstand
// at the finish, flags along the run-in and marquees by the start (built here from simple shapes).
import { useFrame } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Course } from '../sim/course';
import type { BiomeLook } from './content/biomes';
import { courseLook } from './content/skies';
import { box, build, cyl, type Part } from './lowpoly';
import type { QualitySettings } from './quality';
import { Ready } from './WarmUp';
import { layout, STAND, standTier, type Landmark, type Layout, type Spot } from './scenery/layout';
import { blowWind, useSceneryModels, type ModelPart, type Models } from './scenery/models';
import { Scatter } from './scenery/Scatter';

// ---------- Shapes ----------

/**
 * Facing +x, 24 m long: white boarding down into the ground, four tiers with wooden benches, and a
 * red-and-white striped canopy with a scalloped edge and flags. People stand on the tiers (layout.ts).
 */
function grandstand(): THREE.BufferGeometry {
  const WHITE = '#f4f2ea';
  const GREEN = '#2f6b4a';
  const RED = '#cf3b35';
  const WOOD = '#b98d5c';
  const L = STAND.long;
  const DOWN = 12; // how far the boarding goes below its floor, for ground that falls away
  const parts: Part[] = [];
  const add = (geo: THREE.BufferGeometry, color: string, at: Part['at'], rotZ?: number) => parts.push({ geo, color, at, rotZ });

  // Boarding: white panels between green posts, along the front and both ends, with a green rail on top.
  for (let k = 0; k < 12; k++) add(box(0.1, DOWN + 0.42, 1.8), WHITE, [0.08, (0.42 - DOWN) / 2, -L / 2 + 1 + k * 2]);
  for (let k = 0; k <= 12; k++) add(box(0.16, DOWN + 0.5, 0.2), GREEN, [0.08, (0.5 - DOWN) / 2, -L / 2 + k * 2]);
  for (const s of [-1, 1]) add(box(5.7, DOWN + 0.5, 0.12), WHITE, [-2.8, (0.5 - DOWN) / 2, s * (L / 2 + 0.02)]);
  add(box(0.2, 0.08, L + 0.3), GREEN, [0.08, 0.5, 0]);

  for (let i = 0; i < STAND.tiers; i++) {
    const x = -i * STAND.deep;
    const top = standTier(i).up;
    add(box(STAND.deep, top, L), '#d8cfbb', [x - 0.7, top / 2, 0]);
    add(box(0.06, 0.12, L), GREEN, [x + 0.01, top - 0.06, 0]); // nosing
    add(box(0.34, 0.06, L - 1), WOOD, [x - 1.14, top + 0.42, 0]); // bench
    for (let z = -L / 2 + 1.5; z < L / 2; z += 3) add(box(0.26, 0.4, 0.08), WHITE, [x - 1.14, top + 0.2, z]);
    // Handrail down each end, a post to a tier.
    for (const s of [-1, 1]) add(box(0.07, 1, 0.07), WHITE, [x - 0.7, top + 0.5, s * (L / 2 - 0.08)]);
  }
  for (const s of [-1, 1]) add(box(4.5, 0.08, 0.08), GREEN, [-2.8, 2.25, s * (L / 2 - 0.08)], -Math.atan(STAND.rise / STAND.deep));

  // Back: white boards with a gap under the canopy to let the light in.
  add(box(0.12, DOWN + 3.4, L + 0.2), WHITE, [-5.72, (3.4 - DOWN) / 2, 0]);
  add(box(0.18, 0.12, L + 0.3), GREEN, [-5.72, 3.44, 0]);

  // Canopy: stripes sloping down to the back, on slim posts.
  const TILT = 0.12;
  const STRIPES = 16;
  const wide = (L + 1.6) / STRIPES;
  for (let k = 0; k < STRIPES; k++) {
    const z = -(L + 1.6) / 2 + (k + 0.5) * wide;
    const color = k % 2 ? WHITE : RED;
    add(box(7.4, 0.1, wide), color, [-2.5, 5.25, z], TILT);
    add(box(0.07, 0.4, wide), color, [1.17, 5.5, z]);
    parts.push({ geo: cyl(wide / 2, wide / 2, 0.07, 12), color, at: [1.17, 5.3, z], rotZ: Math.PI / 2, scale: [0.45, 1, 1] }); // scallop
  }
  for (const z of [-L / 2, -L / 6, L / 6, L / 2]) {
    add(cyl(0.07, 0.07, 5.5, 8), WHITE, [0.12, 2.75, z]);
    add(cyl(0.07, 0.07, 4.9, 8), WHITE, [-5.6, 2.45, z]);
    // Flag on the front edge.
    add(cyl(0.03, 0.03, 1.5, 5), WHITE, [0.9, 6.4, z]);
    add(box(0.03, 0.42, 0.75), z < 0 ? RED : GREEN, [0.9, 6.9, z + 0.4]);
  }
  return build(parts, 0.025);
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

export const GEOMETRY = { stand: grandstand(), marquee: marquee(), pole: pole(), pennant: pennant() };

// ---------- Components ----------

export function Instances({ geometry, items, shadows, doubleSide = false }: { geometry: THREE.BufferGeometry; items: (Spot & { color?: THREE.Color })[]; shadows: boolean; doubleSide?: boolean }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new THREE.Object3D();
    const white = new THREE.Color(1, 1, 1);
    items.forEach((it, i) => {
      o.position.set(it.x, it.y, it.z);
      o.rotation.y = it.rot;
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
      mesh.setColorAt(i, it.color ?? white);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [items]);
  if (items.length === 0) return null;
  return (
    <instancedMesh key={items.length} ref={ref} args={[geometry, undefined, items.length]} castShadow={shadows} receiveShadow={shadows}>
      <meshLambertMaterial vertexColors side={doubleSide ? THREE.DoubleSide : THREE.FrontSide} />
    </instancedMesh>
  );
}

/** A windmill's sails, turning about their hub. */
function Sails({ part, shadows }: { part: ModelPart; shadows: boolean }) {
  const ref = useRef<THREE.Group>(null);
  const hub = useMemo(() => part.geometry.boundingBox!.getCenter(new THREE.Vector3()), [part]);
  // They turn about whichever way they're thinnest.
  const axis = useMemo(() => {
    const s = part.geometry.boundingBox!.getSize(new THREE.Vector3());
    return s.x < s.z ? 'x' : 'z';
  }, [part]);
  useFrame((_, dt) => {
    if (ref.current) ref.current.rotation[axis] += Math.min(dt, 0.1) * 0.5;
  });
  return (
    <group ref={ref} position={hub}>
      <mesh geometry={part.geometry} material={part.material} position={hub.clone().negate()} castShadow={shadows} />
    </group>
  );
}

function LandmarkView({ at, models, shadows }: { at: Landmark; models: Models; shadows: boolean }) {
  return (
    <group position={[at.x, at.y, at.z]} rotation-y={at.rot} scale={at.scale}>
      {models(at.model).near.map((p, i) => (p.role === 'blades' ? <Sails key={i} part={p} shadows={shadows} /> : <mesh key={i} geometry={p.geometry} material={p.material} castShadow={shadows} receiveShadow={shadows} />))}
    </group>
  );
}

/** Everything drawn from the model file (shown once it has loaded). */
function ModelScenery({ items, look, quality }: { items: Layout; look: BiomeLook; quality: QualitySettings }) {
  const models = useSceneryModels(look.snow);
  useFrame((_, dt) => blowWind(Math.min(dt, 0.1)));
  return (
    <>
      <Scatter items={items.placed} models={models} view={look.fog[1]} detail={quality.detail} shadows={quality.shadows} />
      {items.landmarks.map((l, i) => (
        <LandmarkView key={i} at={l} models={models} shadows={quality.shadows} />
      ))}
    </>
  );
}

export function Scenery({ course, quality }: { course: Course; quality: QualitySettings }) {
  const look = courseLook(course);
  const items = useMemo(() => layout(course, quality, look), [course, quality, look]);
  const poles = useMemo(() => items.flags.map(({ color: _, ...spot }) => spot), [items]);
  const { stand } = items;
  const sh = quality.shadows;
  return (
    <group>
      <Suspense fallback={null}>
        <Ready>
          <ModelScenery items={items} look={look} quality={quality} />
        </Ready>
      </Suspense>
      <Instances geometry={GEOMETRY.pole} items={poles} shadows={sh} />
      <Instances geometry={GEOMETRY.pennant} items={items.flags} shadows={sh} doubleSide />
      <Instances geometry={GEOMETRY.marquee} items={items.marquees} shadows={sh} />
      <mesh geometry={GEOMETRY.stand} position={[stand.x, stand.y, stand.z]} rotation-y={stand.rot} castShadow={sh} receiveShadow={sh}>
        <meshLambertMaterial vertexColors />
      </mesh>
    </group>
  );
}

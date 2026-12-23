// The scenery: trees, plants, rocks, farm buildings and people (models, see scenery/), plus a grandstand
// at the finish, flags along the run-in and marquees by the start (built here from simple shapes).
import { useFrame } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef } from 'react';
import * as THREE from 'three';
import type { Course } from '../sim/course';
import { standSpot } from '../sim/props';
import type { BiomeLook } from './content/biomes';
import { courseLook } from './content/skies';
import { box, build, cyl, type Part } from './lowpoly';
import type { QualitySettings } from './quality';
import { layout, type Landmark, type Layout, type Spot } from './scenery/layout';
import { blowWind, useSceneryModels, type ModelPart, type Models } from './scenery/models';
import { Scatter } from './scenery/Scatter';

// ---------- Shapes ----------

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

const GEOMETRY = { stand: grandstand(), marquee: marquee(), pole: pole(), pennant: pennant() };

// ---------- Components ----------

function Instances({ geometry, items, shadows, doubleSide = false }: { geometry: THREE.BufferGeometry; items: (Spot & { color?: THREE.Color })[]; shadows: boolean; doubleSide?: boolean }) {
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
  const stand = standSpot(course);
  const sh = quality.shadows;
  return (
    <group>
      <Suspense fallback={null}>
        <ModelScenery items={items} look={look} quality={quality} />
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

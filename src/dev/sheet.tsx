// Reference sheets, for looking models over: each from the front, at an angle, from the side and from behind, against
// lines half a metre apart, with its size beside the real thing's. Only in dev: `npm run dev`, then /sheet.html.
import { useGLTF } from '@react-three/drei';
import { Canvas, useFrame } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BREEDS, COATS, DEFAULT_HORSE, type HorseChoice } from '../../shared/horses';
import { DEFAULT_KIT, OUTFITS, WEAPONS, type Kit, type OutfitId, type WeaponId } from '../../shared/kit';
import { lookOf, RIDER_COLOURS, RIDERS, type RiderId } from '../../shared/riders';
import { makeTemplate } from '../game/Animals';
import { ANIMAL_LOOKS } from '../game/content/animals';
import { animateHorse, createHorseRig, Horse, STANDING } from '../game/Horse';
import { DressedRider } from '../game/outfits';
import { createPlacement, createRiderPose, placeRider, type RiderHolder } from '../game/Rider';
import { useSceneryModels } from '../game/scenery/models';
import { Weapon } from '../game/Weapon';

const VIEWS = [0, -Math.PI / 4, -Math.PI / 2, Math.PI];

/** Roughly what real ones measure, standing: to the top of the head, and nose to rump (m). */
const REAL: Record<string, [tall: number, long: number]> = {
  wolf: [1.0, 1.3], coyote: [0.75, 1.0], deer: [1.4, 1.6], stag: [2.1, 2.1], fox: [0.5, 0.75], cow: [1.6, 2.4], sheep: [1.0, 1.3], donkey: [1.5, 1.8],
  alpaca: [1.5, 1.2], pig: [0.8, 1.4], boar: [0.9, 1.5], wildhorse: [2.0, 2.2], husky: [0.8, 1.0], dog: [0.7, 0.9], zebra: [1.7, 2.2], bull: [1.7, 2.6],
  bear: [1.3, 2.0], crocodile: [0.5, 4.0], rattlesnake: [0.3, 1.0], duck: [0.45, 0.5], frog: [0.1, 0.3], man: [1.78, 0.3], woman: [1.65, 0.3],
};

/** Which way round, and how far along the sheet (m). */
interface At {
  turn: number;
  x: number;
}

interface Subject {
  name: string;
  /** How much of the world its sheet shows, top to bottom (m). */
  high: number;
  /** Room for each view (m). */
  wide: number;
  /** Where its ground is (m). */
  low?: number;
  view: (at: At, onSize: (s: THREE.Vector3) => void) => ReactNode;
}

function AnimalView({ type, turn, x, onSize }: At & { type: string; onSize: (s: THREE.Vector3) => void }) {
  const look = ANIMAL_LOOKS[type];
  const gltf = useGLTF(`/models/animals/${look.model}.glb`) as unknown as GLTF;
  const scene = useMemo(() => {
    const t = makeTemplate(gltf, look, 0);
    const clip = t.clips.get('idle') ?? t.clips.get('run');
    if (clip) {
      const mixer = new THREE.AnimationMixer(t.scene);
      mixer.clipAction(clip).play();
      mixer.setTime(0);
    }
    return t.scene;
  }, [gltf, look]);
  useLayoutEffect(() => {
    scene.updateMatrixWorld(true);
    onSize(new THREE.Box3().setFromObject(scene, true).getSize(new THREE.Vector3()));
  }, [scene, onSize]);
  return (
    <group position-x={x} rotation-y={turn}>
      <primitive object={scene} />
    </group>
  );
}

/** `gone`: without the horse, to see the rider. */
function RidingView({ horse = DEFAULT_HORSE, rider, kit, turn, x, gone }: At & { horse?: HorseChoice; rider: RiderId | null; kit: Kit; gone?: boolean }) {
  const rig = useMemo(createHorseRig, []);
  const holder = useMemo<RiderHolder>(() => ({ rig: null }), []);
  const pose = useMemo(createRiderPose, []);
  const at = useMemo(createPlacement, []);
  const choice = lookOf(rider ?? RIDERS[0].id);
  const drawn = useRef(0);
  useFrame(({ invalidate }) => {
    if (drawn.current++ < 8) invalidate(); // until it has settled
    animateHorse(rig, { ...STANDING, x, heading: turn }, 0.05);
    at.weapon = kit.weapon;
    if (holder.rig) placeRider(holder.rig, pose, at, rig, null, 0.05);
  });
  return (
    <>
      <group visible={!gone}>
        <Horse rig={rig} horse={horse} cloth={RIDER_COLOURS[choice.cloth]} />
      </group>
      {rider && (
        <>
          <DressedRider holder={holder} rider={choice} kit={kit} />
          <Weapon holder={holder} weapon={kit.weapon} rider={choice} striker={{ strike: null }} />
        </>
      )}
    </>
  );
}

function SceneryView({ name, turn, x }: At & { name: string }) {
  const model = useSceneryModels(false)(name);
  return (
    <group position-x={x} rotation-y={turn}>
      {model.near.map((p, i) => (
        <mesh key={i} geometry={p.geometry} material={p.material} />
      ))}
    </group>
  );
}

const riding = (name: string, rider: RiderId | null, kit: Partial<Kit>, horse?: HorseChoice, gone?: boolean): Subject => ({
  name, high: gone ? 2.1 : 3, low: gone ? 0.75 : 0, wide: gone ? 1.6 : 2.7, view: (at) => <RidingView horse={horse} rider={rider} kit={{ ...DEFAULT_KIT, ...kit }} {...at} gone={gone} />,
});

const SHEETS: Record<string, () => Subject[]> = {
  outfits: () => (Object.keys(OUTFITS) as OutfitId[]).flatMap((outfit) => [riding(OUTFITS[outfit], 'classic', { outfit }), riding(`${OUTFITS[outfit]}, close`, 'classic', { outfit }, undefined, true)]),
  riders: () => RIDERS.map((r) => riding(r.name, r.id, {})),
  weapons: () => (Object.keys(WEAPONS) as WeaponId[]).map((weapon) => riding(WEAPONS[weapon].name, 'classic', { weapon })),
  horses: () => BREEDS.map((b, i) => riding(b.name, null, {}, { breed: b.id, coat: COATS[i % COATS.length].id })),
  animals: () =>
    Object.keys(ANIMAL_LOOKS).map((type) => {
      const [tall, long] = REAL[type] ?? [1, 1];
      return { name: type, high: Math.max(tall, long * 0.45) * 1.45, wide: Math.max(tall, long) * 1.25, view: (at, onSize) => <AnimalView type={type} {...at} onSize={onSize} /> };
    }),
  scenery: () => ['oak1', 'oak2', 'flowers', 'grass'].map((name) => ({ name, high: name.startsWith('oak') ? 11 : 1.2, wide: name.startsWith('oak') ? 9 : 1.5, view: (at) => <SceneryView name={name} {...at} /> })),
};

function Sheet({ subject: { name, high, wide, low = 0, view } }: { subject: Subject }) {
  const [size, setSize] = useState<THREE.Vector3 | null>(null);
  const real = REAL[name];
  const zoom = Math.min(320 / high, window.innerWidth / (wide * VIEWS.length));
  return (
    <div className="sheet">
      <p>
        <b>{name}</b>
        {size && ` ${size.y.toFixed(2)} m tall, ${size.z.toFixed(2)} m long`}
        {size && real && ` (real: about ${real[0]} tall, ${real[1]} long)`}
      </p>
      <Canvas orthographic frameloop="demand" camera={{ zoom, position: [0, low + high * 0.47, 30], near: 0.1, far: 100 }} onCreated={({ camera }) => camera.lookAt(0, low + high * 0.47, 0)}>
        <hemisphereLight args={['#ffffff', '#8a8f86', 1.5]} />
        <directionalLight position={[4, 7, 6]} intensity={2} />
        {Array.from({ length: Math.ceil((low + high) * 2) + 1 }, (_, i) => (
          <mesh key={i} position={[0, i / 2, -12]}>
            <planeGeometry args={[80, (i % 2 ? 1 : 2) / zoom]} />
            <meshBasicMaterial color={i ? '#b3bac4' : '#5d6673'} />
          </mesh>
        ))}
        {VIEWS.map((turn, i) => (
          <Suspense key={turn} fallback={null}>
            {view({ turn, x: (i - (VIEWS.length - 1) / 2) * wide }, setSize)}
          </Suspense>
        ))}
      </Canvas>
    </div>
  );
}

const asked = new URLSearchParams(location.search);
const which = SHEETS[asked.get('show') ?? ''] ? asked.get('show')! : 'outfits';
const only = asked.get('only')?.split(',');

createRoot(document.getElementById('root')!).render(
  <>
    <nav>
      {Object.keys(SHEETS).map((s) => (
        <a key={s} href={`?show=${s}`}>
          {s}
        </a>
      ))}
    </nav>
    {SHEETS[which]()
      .filter((s) => !only || only.some((o) => s.name.toLowerCase().startsWith(o)))
      .map((s) => (
        <Sheet key={s.name} subject={s} />
      ))}
  </>,
);

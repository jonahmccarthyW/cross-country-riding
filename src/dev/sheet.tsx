// Reference sheets, for looking models over: each from the front, at an angle, from the side and from behind, against
// lines half a metre apart, with its size beside the real thing's. Only in dev: `npm run dev`, then /sheet.html.
import { useGLTF } from '@react-three/drei';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Suspense, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { BREEDS, COATS, DEFAULT_HORSE, type HorseChoice } from '../../shared/horses';
import { DEFAULT_KIT, OUTFITS, WEAPONS, type Kit, type OutfitId, type WeaponId } from '../../shared/kit';
import { lookOf, RIDER_COLOURS, RIDERS, type RiderId } from '../../shared/riders';
import { MISSIONS, type MobKind } from '../../shared/coop';
import { stageCourse } from '../coop/course';
import { Knight } from '../coop/Knights';
import { MOB_LOOKS } from '../coop/mobs';
import { groundY } from '../sim/course';
import { buildCastle, buildPalisade } from '../coop/build/castle';
import { buildBanner, buildCatapult, buildHouse, buildRam, buildWagon, buildWinch, type State, type Thing } from '../coop/build/things';
import { makeTemplate } from '../game/Animals';
import { ANIMAL_LOOKS } from '../game/content/animals';
import { OBSTACLE_LOOKS } from '../game/content/obstacles';
import { animateHorse, createHorseRig, Horse, STANDING } from '../game/Horse';
import { DressedRider } from '../game/outfits';
import { createPlacement, createRiderPose, placeRider, type RiderHolder } from '../game/Rider';
import { useSceneryModels } from '../game/scenery/models';
import { Weapon } from '../game/Weapon';
import type { Animal } from '../sim/content/animals';
import { OBSTACLES } from '../sim/content/obstacles';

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

function AnimalView({ type, mode, turn, x, onSize }: At & { type: string; mode?: string; onSize: (s: THREE.Vector3) => void }) {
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
    // Long enough at it to be all the way there.
    look.after?.(t.scene, { mode: mode ?? 'idle', id: 0 } as Animal, 0.4, 10);
    return t.scene;
  }, [gltf, look, mode]);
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

/** Something built in code, `state` on. */
function BuiltView({ make, state, turn, x }: At & { make: () => Thing; state: Partial<State> }) {
  const thing = useMemo(() => {
    const t = make();
    t.root.visible = true;
    t.show({ health: 1, broken: false, since: 0, sinceThrow: Infinity, rolled: 0, now: 1.3, ...state }, 10);
    return t;
  }, [make, state]);
  return (
    <group position-x={x} rotation-y={turn}>
      <primitive object={thing.root} />
    </group>
  );
}

function FenceView({ type, style, turn, x }: At & { type: string; style: number }) {
  const { depth, height } = OBSTACLES[type];
  const { Mesh } = OBSTACLE_LOOKS[type].styles[style];
  return (
    <group position-x={x} rotation-y={turn}>
      <Mesh o={{ type, z: 0, depth, height, cx: 0, width: 5, turn: 0, base: 0 }} w={5} look={{ shadows: false, simple: false }} />
    </group>
  );
}

const FIELD = stageCourse(1, MISSIONS[1].stages[4]);
function KnightView({ type, id, mode, turn, x }: At & { type: string; id: number; mode: string }) {
  const animal = useMemo(() => ({ type, id, mode, x, z: 0, heading: turn, speed: 0, timer: 0.4, size: MOB_LOOKS[type as MobKind].size, remote: true }) as unknown as Animal, [type, id, mode, turn, x]);
  return (
    <group position-y={-groundY(FIELD, x, 0)}>
      <Knight animal={animal} course={FIELD} fine shadows={false} />
    </group>
  );
}

const castle = (back: number) => () => ({ root: buildCastle({ halfWidth: 26, ground: () => 0, ours: back > 0, back }).root, tall: 0, show: () => {} });
const palisade = () => ({ root: buildPalisade(26).root, tall: 0, show: () => {} });
const thing = (name: string, high: number, make: () => Thing, state: Partial<State> = {}, wide = high * 1.1): Subject => ({ name, high, wide, low: name.startsWith('Castle') ? -1 : -0.3, view: (at) => <BuiltView make={make} state={state} {...at} /> });
const soldier = (type: string, mode?: string): Subject => ({ name: `${type}${mode ? `, ${mode}` : ''}`, high: 3, wide: 2.8, view: (at, onSize) => <AnimalView type={type} mode={mode} {...at} onSize={onSize} /> });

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
  soldiers: () => ['soldier', 'shieldman', 'raider', 'archer'].flatMap((type) => [soldier(type), soldier(type, 'windup'), soldier(type, 'strike')]).concat(soldier('soldier', 'held')),
  siege: () => [
    thing('House', 8.5, buildHouse), thing('House, burning', 11, buildHouse, { health: 0.3 }), thing('House, burnt', 8.5, buildHouse, { health: 0, broken: true, since: 5 }), thing('Ram', 5, buildRam, {}, 8.5), thing('Wagon', 4, buildWagon),
    thing('Winch', 5, buildWinch, { health: 0.5 }), thing('Catapult', 6.5, buildCatapult), thing('Catapult, thrown', 9, buildCatapult, { sinceThrow: 0.3 }), thing('Catapult, broken', 6.5, buildCatapult, { broken: true, health: 0, since: 3 }), thing('Banner', 7.5, buildBanner),
  ],
  knights: () => [['champion', 0], ['champion', 1], ['blackknight', 0]].flatMap(([type, id]) => ['idle', 'windup', 'dazed', 'slam', 'dead'].map((mode) => ({
    name: `${type}${id ? " in blue" : ""} ${mode}`,
    high: 4.6,
    wide: 5.5,
    view: ({ turn, x }: At) => <KnightView type={type as string} id={id as number} mode={mode} turn={turn} x={x} />,
  }))),
  castle: () => [thing('Castle wall', 30, castle(0), {}, 62), thing('Castle yard', 30, castle(150), {}, 62), thing('Palisade', 9, palisade, {}, 56)],
  jumps: () => ['battlement', 'spikes', 'supplies'].flatMap((type) => OBSTACLE_LOOKS[type].styles.map(({ name }, style) => ({ name, high: 2, wide: 5.6, view: (at: At) => <FenceView type={type} style={style} {...at} /> }))),
  scenery: () => ['oak1', 'oak2', 'flowers', 'grass'].map((name) => ({ name, high: name.startsWith('oak') ? 11 : 1.2, wide: name.startsWith('oak') ? 9 : 1.5, view: (at) => <SceneryView name={name} {...at} /> })),
};

/** Draws a few times, until everything has its size and its pictures. */
function Settle() {
  const drawn = useRef(0);
  useFrame(({ invalidate }) => void (drawn.current++ < 20 && invalidate()));
  const { invalidate, size } = useThree();
  useLayoutEffect(() => {
    drawn.current = 0;
    invalidate();
  }, [invalidate, size]);
  return null;
}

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
        <Settle />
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

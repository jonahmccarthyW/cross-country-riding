// Draws the race's animals (race.animals), moving with the sim: animated models, one file per kind,
// loaded when a course has that kind.
import { useGLTF } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { Suspense, useMemo, type RefObject } from 'react';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { ANIMALS, type Animal } from '../sim/content/animals';
import { OUT_FOR } from '../sim/content/animals/behaviour';
import { groundY, type Course } from '../sim/course';
import { ANIMAL_RANGE, type RaceState } from '../sim/race';
import { ANIMAL_LOOKS, type AnimalLook, type Clip, type Racer } from './content/animals';
import { stride } from './clips';
import type { QualitySettings } from './quality';
import { mottle, soften } from './soften';
import { Ready } from './WarmUp';
import { ease } from '../sim/math';

/** Beyond this from the camera (m), animals stand level and are animated less often. */
const CLOSE = 60;
/** Beyond this they're outside the sun's shadow box: no point drawing their shadows. */
const SHADOW_RANGE = 45;
const FADE = 0.3; // s to change from one clip to another

/** How much lighter and darker a coat is from place to place. */
const MOTTLED = 0.2;

/** Models simpler than this (three corners a face) are always rounded out: it costs little. */
const FEW_CORNERS = 3 * 1700;

/** One kind's model, sized and coloured, to copy for each animal. */
interface Template {
  /** Holds the model, scaled so its feet are at y = 0 and it's centred. */
  scene: THREE.Object3D;
  clips: Map<Clip, THREE.AnimationClip>;
  /** Half how wide it is (m): how high its middle is, lying on its side. */
  side: number;
}

export function makeTemplate(gltf: GLTF, look: AnimalLook, variant: number): Template {
  const model = cloneSkinned(gltf.scene);
  const clips = new Map(gltf.animations.map((c) => [c.name as Clip, c.name === 'walk' || c.name === 'run' ? stride(c) : c]));
  // Measure it standing.
  const standing = clips.get('idle') ?? gltf.animations[0];
  const mixer = new THREE.AnimationMixer(model);
  if (standing) mixer.clipAction(standing).play();
  mixer.setTime(0);
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const size = box.getSize(new THREE.Vector3());
  const scale = look.size / (look.long ? size.z : size.y);
  let corners = 0;
  model.traverse((o) => void (o instanceof THREE.Mesh && (corners += (o.geometry.index ?? o.geometry.getAttribute('position')).count)));
  const finish = look.finish ?? (corners < FEW_CORNERS ? 'round' : 'smooth');
  if (finish !== 'none') model.traverse((o) => void (o instanceof THREE.Mesh && (o.geometry = soften(o.geometry, finish === 'round'))));
  look.rebuild?.(model);

  const v = new THREE.Vector3();
  const c = new THREE.Color();
  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const from = o.material as THREE.MeshStandardMaterial;
    o.frustumCulled = false; // hidden by distance instead: its outline moves with its bones
    const colours = o.geometry.getAttribute('color');
    if (colours && (look.recolour || finish !== 'none')) {
      const out = new Float32Array(colours.count * 3);
      for (let i = 0; i < colours.count; i++) {
        c.fromBufferAttribute(colours, i);
        o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld);
        look.recolour?.(c, v.x * scale, (v.y - box.min.y) * scale, v.z * scale, variant);
        if (finish !== 'none') c.multiplyScalar(1 + MOTTLED * (mottle((v.x * 14) / size.y, (v.y * 14) / size.y, (v.z * 5) / size.y) - 0.5)); // in streaks, nose to tail
        c.toArray(out, i * 3);
      }
      o.geometry = o.geometry.clone();
      o.geometry.setAttribute('color', new THREE.BufferAttribute(out, 3));
    }
    o.material = new THREE.MeshLambertMaterial({ color: from.color, map: from.map, vertexColors: !!colours, flatShading: !o.geometry.getAttribute('normal') });
  });
  mixer.stopAllAction();
  mixer.uncacheRoot(model);

  const sized = new THREE.Group();
  sized.scale.setScalar(scale);
  sized.position.set(-((box.min.x + box.max.x) / 2) * scale, -box.min.y * scale, -((box.min.z + box.max.z) / 2) * scale);
  sized.add(model);
  const scene = new THREE.Group();
  scene.add(sized);
  if (look.extras) scene.add(...look.extras());
  return { scene, clips, side: (size.x * scale) / 2 };
}

/** Kept between races, so each kind is only made once. */
const templates = new Map<string, Template>();
function templateFor(type: string, gltf: GLTF, look: AnimalLook, variant: number): Template {
  const key = `${type}:${variant}`;
  let t = templates.get(key);
  if (!t) {
    t = makeTemplate(gltf, look, variant);
    templates.set(key, t);
  }
  return t;
}

/** One animal's copy of the model. */
interface Actor {
  animal: Animal;
  model: THREE.Object3D;
  meshes: THREE.Mesh[];
  mixer: THREE.AnimationMixer;
  actions: Map<Clip, THREE.AnimationAction>;
  playing: Clip | null;
  /** Time not yet shown (animals further off are animated every few frames). */
  waiting: number;
  pitch: number;
  side: number;
}

function makeActor(animal: Animal, t: Template, look: AnimalLook, racers: Racer[]): Actor {
  const model = cloneSkinned(t.scene);
  look.dress?.(model, animal, racers);
  model.scale.setScalar((0.94 + (animal.nerve - 0.75) * 0.24) * (animal.size ?? 1)); // no two quite the same size
  const meshes: THREE.Mesh[] = [];
  model.traverse((o) => void (o instanceof THREE.Mesh && meshes.push(o)));
  model.rotation.order = 'YXZ'; // pitch (rearing) about its own sideways axis
  const mixer = new THREE.AnimationMixer(model);
  const actions = new Map([...t.clips].map(([name, clip]) => [name, mixer.clipAction(clip)]));
  return { animal, model, meshes, mixer, actions, playing: null, waiting: 0, pitch: 0, side: t.side };
}

/** The clip for what it's doing, and how fast to play it. */
function choose(a: Animal, look: AnimalLook): { clip: Clip; rate: number } {
  const walkAt = look.walkAt ?? 1;
  const runAt = look.runAt ?? 8;
  const own = look.clip?.(a);
  if (own) return { clip: own, rate: own === 'run' ? Math.min(2.5, Math.max(0.25, a.speed / runAt)) : 1 };
  if (a.speed < 0.2) return { clip: a.mode === 'graze' ? 'eat' : 'idle', rate: 1 };
  if (a.speed < walkAt * 2.2) return { clip: 'walk', rate: Math.max(0.5, a.speed / walkAt) };
  return { clip: 'run', rate: Math.min(1.7, Math.max(0.6, a.speed / runAt)) };
}

function play(actor: Actor, look: AnimalLook): void {
  const want = choose(actor.animal, look);
  const clip = actor.actions.has(want.clip) ? want.clip : actor.actions.has('idle') ? 'idle' : null;
  if (!clip) return;
  const next = actor.actions.get(clip)!;
  if (clip !== actor.playing) {
    const prev = actor.playing ? actor.actions.get(actor.playing) : null;
    next.reset().play();
    // A herd doesn't move as one.
    next.time = ((actor.animal.id * 0.37) % 1) * next.getClip().duration;
    if (prev) next.crossFadeFrom(prev, FADE, false);
    actor.playing = clip;
  }
  next.timeScale = want.rate;
}

const _forward = new THREE.Vector3();

function place(actor: Actor, look: AnimalLook, course: Course, close: boolean, time: number, dt: number): void {
  const { animal: a, model } = actor;
  const ground = a.water ? (a.mode === 'dead' ? Math.max(a.water.y, groundY(course, a.x, a.z)) : a.water.y) : groundY(course, a.x, a.z);
  let pitch = 0;
  if (close && !a.water) {
    // Along the slope it's on.
    const fx = Math.sin(a.heading) * 0.5;
    const fz = Math.cos(a.heading) * 0.5;
    pitch = -Math.atan(groundY(course, a.x + fx, a.z + fz) - groundY(course, a.x - fx, a.z - fz));
    pitch = Math.max(-0.6, Math.min(0.6, pitch));
  }
  actor.pitch += (pitch - actor.pitch) * ease(8, dt);
  model.position.set(a.x, ground + a.alt, a.z);
  model.rotation.set(actor.pitch, a.heading, 0);
  look.pose?.(model, a, time);
  if (a.mode === 'dead' && !ANIMALS[a.type].staysDown) {
    // Bowled over onto its side (belly up in the water), and back up if it comes round.
    const since = -a.timer;
    const over = Math.min(1, since / 0.45, a.killed ? 1 : Math.max(0, OUT_FOR - since) / 0.6);
    model.rotation.z = (a.id % 2 ? 1 : -1) * over * (a.water ? Math.PI : Math.PI / 2);
    model.position.y += actor.side * over + 0.5 * Math.sin(Math.PI * Math.min(1, since / 0.45));
  }
}

/** All the animals of one kind (suspends while their model loads). */
function Kind({ type, race, raceRef, racers, quality }: { type: string; race: RaceState; raceRef: RefObject<RaceState>; racers: Racer[]; quality: QualitySettings }) {
  const look = ANIMAL_LOOKS[type];
  const gltf = useGLTF(`/models/animals/${look.model}.glb`) as unknown as GLTF;
  const { group, actors } = useMemo(() => {
    const list = race.animals.filter((a) => a.type === type).map((a) => makeActor(a, templateFor(type, gltf, look, a.id % (look.variants ?? 1)), look, racers));
    const g = new THREE.Group();
    g.add(...list.map((a) => a.model));
    return { group: g, actors: list };
  }, [gltf, look, race, racers, type]);

  useFrame(({ camera }, delta) => {
    if (raceRef.current !== race) return;
    const dt = Math.min(delta, 0.1);
    camera.getWorldDirection(_forward);
    for (const actor of actors) {
      const dx = actor.animal.x - camera.position.x;
      const dz = actor.animal.z - camera.position.z;
      const d = Math.hypot(dx, dz);
      const shown = !actor.animal.hidden && d < ANIMAL_RANGE && dx * _forward.x + dz * _forward.z > -8;
      actor.model.visible = shown;
      if (!shown) continue;
      const close = d < CLOSE;
      for (const m of actor.meshes) m.castShadow = quality.shadows && d < SHADOW_RANGE;
      place(actor, look, race.course, close, race.time, dt);
      if (actor.animal.mode === 'dead') continue; // its look moves it now
      play(actor, look);
      actor.waiting += dt;
      if (close || actor.waiting > 0.066) {
        actor.mixer.update(actor.waiting);
        look.after?.(actor.model, actor.animal, race.time, actor.waiting);
        actor.waiting = 0;
      }
    }
  });
  return <primitive object={group} />;
}

/** `racers`: who the crowd's signs are for. `course`: changes with each new course; the race itself is read from `raceRef`. */
export function Animals({ course, raceRef, racers, quality }: { course: Course; raceRef: RefObject<RaceState>; racers: Racer[]; quality: QualitySettings }) {
  const race = raceRef.current;
  const types = useMemo(() => [...new Set(course.animals.map((a) => a.type))].filter((t) => ANIMAL_LOOKS[t]), [course]);
  return (
    <>
      {types.map((t) => (
        <Suspense key={t} fallback={null}>
          <Ready>
            <Kind type={t} race={race} raceRef={raceRef} racers={racers} quality={quality} />
          </Ready>
        </Suspense>
      ))}
    </>
  );
}

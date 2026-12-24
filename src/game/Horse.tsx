// The horse: a rigged, animated model (public/models/horse.glb, CC0, from afk.ai). It faces +z with its
// hooves at y = 0. The breed scales the model and some of its bones, and the coat repaints its vertex colours.
// The game loop animates it through HorseRig (no React state per frame).
import { useGLTF } from '@react-three/drei';
import { Suspense, useLayoutEffect, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { breedOf, coatOf, DEFAULT_HORSE, type Breed, type BreedBuild, type BreedHair, type Coat, type HorseChoice } from '../../shared/horses';
import { clamp01, ease, wrapAngle } from '../sim/math';
import { horseClips } from './clips';
import { hairFor } from './horseHair';
import { blown, coatMaterial, createWind, fix, refine, setMarks, wear, type Refined, type Wind } from './horseSkin';
import { tackUp, type Tack } from './horseTack';
import { Ready } from './WarmUp';

export const HORSE_URL = '/models/horse.glb';
useGLTF.preload(HORSE_URL);

// ---------- Model measurements (model units, rest pose) ----------

/** Metres per model unit for a scale-1 breed. */
const MODEL_SCALE = 1;
/** Barrel centre: the body pitches around it. */
const BARREL_Y = 1.18;
/** Where the leg chains start. Longer legs lift the body by this × the extra length. */
const LEG_TOP_Y = 1.1;

// ---------- Dimensions ----------

/** Measurements of one build (metres, horse's frame, hooves at 0). */
export interface HorseDims {
  build: BreedBuild;
  /** Metres per model unit (height), and the model's scale across (girth) and along (body length). */
  scale: number;
  scaleX: number;
  scaleZ: number;
  /** Metres the body is raised by longer legs. */
  lift: number;
  pivotY: number;
}

export function horseDims(b: BreedBuild): HorseDims {
  const s = MODEL_SCALE * b.scale;
  const lift = LEG_TOP_Y * (b.legLength - 1) * s;
  return {
    build: b,
    scale: s,
    scaleX: s * (1 + (b.girth - 1) * 0.6),
    scaleZ: s * b.bodyLength,
    lift,
    pivotY: BARREL_Y * s + lift,
  };
}

// ---------- Model ----------

/** One horse's copy of the model: its own skeleton, colours and animation mixer. */
export interface HorseModel {
  scene: THREE.Object3D;
  mesh: THREE.SkinnedMesh;
  tack: Tack;
  paint: Paint;
  /** See refine(). */
  ends: Refined['ends'];
  /** The skin as it came. */
  skin: THREE.BufferGeometry;
  /** Moves its hair, and anything else that blows about. */
  wind: Wind;
  mixer: THREE.AnimationMixer;
  idle: THREE.AnimationAction;
  /** Same order as GAITS. */
  gaits: THREE.AnimationAction[];
  jump: THREE.AnimationAction;
  /** Kicking out, and flinching when kicked: played over the gait. */
  kick: THREE.AnimationAction;
  hurt: THREE.AnimationAction;
  /** Bucking (rider thrown) and rearing (frightened). */
  buck: THREE.AnimationAction;
  rear: THREE.AnimationAction;
  /** Stepping round on the spot, left and right. */
  /** What it does when it's stood about a while. */
  fidgets: THREE.AnimationAction[];
  hips: THREE.Bone;
  /** Hips position standing still: holds the body down while the jump clip plays (the sim does the height). */
  hipsStand: THREE.Vector3;
  legTops: THREE.Bone[];
  ribs: THREE.Bone[];
  neck: THREE.Bone;
  head: THREE.Bone;
  tail: THREE.Bone;
  /** The tail bone's local axis that lifts the tail. */
  tailAxis: THREE.Vector3;
  /**
   * Bones that bend into a turn, each with the axes (its own) that turn it left and lower it, how much it
   * bends, and how it is without that: the mixer leaves a bone alone while its clip holds it still, so the
   * bend is taken off again before each update.
   */
  bends: { bone: THREE.Bone; left: THREE.Vector3; lower: THREE.Vector3; much: number; plain: THREE.Quaternion }[];
  /** Where a rider sits: in the saddle, and behind it (riding double). Carried by the back. */
  seat: THREE.Object3D;
  backSeat: THREE.Object3D;
}

/** Clips by speed. ref = the speed (m/s) the clip looks right at; falls = when each hoof comes down (0..1 through the clip). */
const GAITS = [
  { clip: 'Walk', start: 0.98, ref: 1.7, falls: [0.96, 0.52, 0.73, 0.15] },
  { clip: 'Trot', start: 0.31, ref: 4, falls: [0.25, 0.67, 0.15, 0.75] },
  { clip: 'Canter', start: 0.92, ref: 8, falls: [0.23, 0.35, 0.06, 0.18] },
  { clip: 'Run', start: 0.08, ref: 14, falls: [0.8, 0.63, 0.42, 0.26] },
];
/** Speeds where idle → walk → trot → canter → gallop hand over, and how wide each blend is. */
const GAIT_EDGES = [0.4, 3, 5.5, 12.5];
const GAIT_BLEND = [0.3, 0.7, 0.7, 1];

/** When the hooves come down in its stride (rig.cycle) at this speed. */
export function hoofFalls(speed: number): readonly number[] {
  let k = 0;
  while (k < GAITS.length - 1 && speed > GAIT_EDGES[k + 1]) k++;
  return GAITS[k].falls;
}

// Fence_Jump clip: the sim's flight maps onto take-off → front feet down, then the landing stride plays on.
const JUMP_UP = 0.8;
const JUMP_DOWN = 1.3;
const JUMP_END = 1.65;
const LAND_FADE = 0.35;
/** Take-off vertical speed (m/s): flight progress comes from the vertical speed. */
const JUMP_V0 = 5.5;

const LEG_TOP_BONES = ['front_humerus_l', 'front_humerus_r', 'back_leg_upper_l', 'back_leg_upper_r'];
/** The neck looks round a turn and the tail follows round after. */
const BENDS = { spine_4: 0.5, spine_5: 0.8, spine_6: 0.8, head: 0.6, tail_1: -0.9, tail_2: -0.7 };
/** Stood still this long (s) between fidgets. */
const FIDGET_EVERY = 7;
const RIB_BONES = ['ribcage_middle', 'ribcage_front'];

// Coat regions, from the model's own bay colouring (second vertex-colour set).
const BODY = 0;
const POINTS = 1; // mane, forelock, tail
const LEGS = 2; // lower legs
const KEEP = 3; // hooves, muzzle, eyes: original colour

interface Paint {
  region: Uint8Array;
  /** Brightness relative to the region's usual colour, so the model's shading survives a repaint. */
  shade: Float32Array;
}

const paintCache = new WeakMap<THREE.BufferGeometry, Paint>();

function luminance(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function paintInfo(geometry: THREE.BufferGeometry, bones: THREE.Bone[]): Paint {
  const cached = paintCache.get(geometry);
  if (cached) return cached;
  const pos = geometry.getAttribute('position');
  const col = geometry.getAttribute('color_1');
  const idx = geometry.getAttribute('skinIndex');
  const wt = geometry.getAttribute('skinWeight');
  const n = pos.count;
  const region = new Uint8Array(n);
  const shade = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const r = col.getX(i);
    const g = col.getY(i);
    const b = col.getZ(i);
    const max = Math.max(r, g, b);
    const sat = max > 0 ? (max - Math.min(r, g, b)) / max : 0;
    const dark = max < 0.035;
    const grey = !dark && sat < 0.25;
    // Bone with the most weight on this vertex.
    let best = 0;
    for (let k = 1; k < 4; k++) if (wt.getComponent(i, k) > wt.getComponent(i, best)) best = k;
    const bone = bones[idx.getComponent(i, best)]?.name ?? '';
    const y = pos.getY(i);
    let reg = BODY;
    if (grey) reg = KEEP;
    else if (dark) {
      if (bone.startsWith('tail')) reg = POINTS;
      else if (/head|ear|nose|mouth/.test(bone) && y < 1.82) reg = KEEP;
      else if (y > 1.3) reg = POINTS;
      else if (/leg|humerus|scapula|pelvis/.test(bone)) reg = LEGS;
    }
    region[i] = reg;
    const ref = reg === BODY ? 0.1 : 0.015;
    shade[i] = Math.min(1.4, Math.max(0.55, luminance(r, g, b) / ref));
  }
  const info = { region, shade };
  paintCache.set(geometry, info);
  return info;
}

function paintCoat(m: HorseModel, coat: Coat): void {
  const g = m.mesh.geometry;
  const src = g.getAttribute('color_1');
  const out = g.getAttribute('color') as THREE.BufferAttribute;
  const colours = [new THREE.Color(coat.body), new THREE.Color(coat.points), new THREE.Color(coat.legs)];
  for (let i = 0; i < m.paint.region.length; i++) {
    const reg = m.paint.region[i];
    if (reg === KEEP) {
      out.setXYZ(i, src.getX(i), src.getY(i), src.getZ(i));
    } else {
      const c = colours[reg];
      const s = m.paint.shade[i];
      out.setXYZ(i, c.r * s, c.g * s, c.b * s);
    }
  }
  const n = m.paint.region.length;
  m.ends.forEach(([a, b], i) => out.setXYZ(n + i, (out.getX(a) + out.getX(b)) / 2, (out.getY(a) + out.getY(b)) / 2, (out.getZ(a) + out.getZ(b)) / 2));
  out.needsUpdate = true;
  setMarks(m.mesh.material as THREE.Material, coat);
}

function makeModel(gltf: GLTF, fine: boolean): HorseModel {
  const scene = cloneSkinned(gltf.scene);
  const bones = new Map<string, THREE.Bone>();
  const meshes: THREE.SkinnedMesh[] = [];
  scene.traverse((o) => {
    if (o instanceof THREE.Bone) bones.set(o.name, o);
    if (o instanceof THREE.SkinnedMesh) meshes.push(o);
  });
  const bone = (name: string) => {
    const b = bones.get(name);
    if (!b) throw new Error(`Horse model has no bone "${name}"`);
    return b;
  };
  const mesh = meshes[0];
  if (!mesh) throw new Error('Horse model has no skinned mesh');

  const gltfSkin = mesh.geometry;
  const paint = paintInfo(gltfSkin, mesh.skeleton.bones);
  const { geometry: skin, ends } = fine ? refine(gltfSkin) : { geometry: gltfSkin, ends: [] };
  const geometry = skin.clone();
  const n = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
  const coat = new THREE.BufferAttribute(new Float32Array(n), 1);
  paint.region.forEach((r, i) => coat.setX(i, r === KEEP ? 0 : 1));
  ends.forEach(([a, b], i) => coat.setX(paint.region.length + i, (coat.getX(a) + coat.getX(b)) / 2));
  geometry.setAttribute('coat', coat);
  mesh.geometry = geometry;
  mesh.material = coatMaterial();
  mesh.frustumCulled = false; // jumps and scaled bones move it outside its rest bounds
  mesh.castShadow = true;

  scene.updateMatrixWorld(true);
  const tack = tackUp(mesh);
  const seat = new THREE.Object3D();
  seat.position.set(0, 1.56, -0.08);
  fix(mesh, 'spine_2', seat);
  const backSeat = new THREE.Object3D();
  backSeat.position.set(0, 1.52, -0.56);
  fix(mesh, 'spine_1', backSeat);

  const tail = bone('tail_1');
  const tailRest = tail.getWorldQuaternion(new THREE.Quaternion());
  const tailAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(tailRest.invert());
  const hips = bone('hips');
  const axisOf = (b: THREE.Bone, x: number, y: number) => new THREE.Vector3(x, y, 0).applyQuaternion(b.getWorldQuaternion(new THREE.Quaternion()).invert());
  const bends = Object.entries(BENDS).map(([name, much]) => ({ bone: bone(name), left: axisOf(bone(name), 0, 1), lower: axisOf(bone(name), 1, 0), much, plain: bone(name).quaternion.clone() }));

  const clips = horseClips(gltf.animations, gltf.scene);
  const mixer = new THREE.AnimationMixer(scene);
  const action = (name: string) => {
    const clip = THREE.AnimationClip.findByName(clips, name);
    if (!clip) throw new Error(`Horse model has no "${name}" animation`);
    const a = mixer.clipAction(clip);
    a.play();
    a.setEffectiveWeight(0);
    return a;
  };

  return {
    scene,
    mesh,
    tack,
    paint,
    ends,
    skin: gltfSkin,
    wind: createWind(),
    mixer,
    idle: action('Idle'),
    gaits: GAITS.map((g) => action(g.clip)),
    jump: action('Fence_Jump'),
    kick: action('Kick'),
    hurt: action('Hit'),
    buck: action('Buck'),
    rear: action('Rear'),
    fidgets: ['Mane_Toss', 'Paw_Ground', 'Eating'].map(action),
    hips,
    hipsStand: hips.position.clone(),
    legTops: LEG_TOP_BONES.map(bone),
    ribs: RIB_BONES.map(bone),
    neck: bone('spine_5'),
    head: bone('head'),
    tail,
    tailAxis,
    bends,
    seat,
    backSeat,
  };
}

// ---------- Rig ----------

export interface HorseRig {
  root: THREE.Group | null;
  /** Pitch / wobble pivot at the barrel centre. */
  body: THREE.Group | null;
  model: HorseModel | null;
  dims: HorseDims;
  /** Smoothed 0..1: how airborne. */
  air: number;
  /** Gait cycle 0..1, shared by walk / trot / canter / gallop so they blend in step. */
  cycle: number;
  /** How much of standing and of each pace is in it now. */
  paces: number[];
  idleTime: number;
  /** Seconds stood still; and the fidget it's at: which, how far into it (s), and how strongly (0..1). */
  still: number;
  fidget: { which: number; at: number; weight: number };
  /** How it's turning (radians/s, + left) and gathering speed (m/s²), smoothed; and the heading and speed last frame. */
  turn: number;
  push: number;
  /** Tipped over sideways into the turn (radians). */
  lean: number;
  lastHeading: number;
  lastSpeed: number;
  /** Jump clip time and weight; flying = in a jump right now. */
  jumpT: number;
  jumpW: number;
  flying: boolean;
}

export function createHorseRig(): HorseRig {
  return {
    root: null,
    body: null,
    model: null,
    dims: horseDims(breedOf(DEFAULT_HORSE.breed).build),
    air: 0,
    cycle: 0,
    paces: [1, 0, 0, 0, 0],
    idleTime: 0,
    still: Math.random() * FIDGET_EVERY, // so a row of horses doesn't fidget as one
    fidget: { which: 0, at: 0, weight: 0 },
    turn: 0,
    push: 0,
    lean: 0,
    lastHeading: NaN,
    lastSpeed: 0,
    jumpT: 0,
    jumpW: 0,
    flying: false,
  };
}

// ---------- Components ----------

/** The loaded horse model for one rig (suspends while the file loads). */
function HorseModelView({ rig, horse, cloth, fine, dress }: { rig: HorseRig; horse: HorseChoice; cloth: string; fine: boolean; dress?: Dress }) {
  const gltf = useGLTF(HORSE_URL) as unknown as GLTF;
  const model = useMemo(() => makeModel(gltf, fine), [gltf, fine]);
  useLayoutEffect(() => {
    rig.model = model;
    return () => {
      if (rig.model === model) rig.model = null;
      model.mesh.geometry.dispose();
      model.mesh.skeleton.dispose();
      (model.mesh.material as THREE.Material).dispose();
      model.tack.dispose();
    };
  }, [rig, model]);
  useLayoutEffect(() => paintCoat(model, coatOf(horse.coat)), [model, horse.coat]);
  useLayoutEffect(() => growHair(model, breedOf(horse.breed), coatOf(horse.coat)), [model, horse.breed, horse.coat]);
  useLayoutEffect(() => void model.tack.cloth.color.set(cloth), [model, cloth]);
  useLayoutEffect(() => dress?.(model), [model, dress]);
  return <primitive object={model.scene} />;
}

const PLAIN: BreedHair = { mane: 0.4, feather: 0 };

/** Mane, tail and feathers for this breed and coat; returns how to take them off. */
function growHair(model: HorseModel, { hair = PLAIN }: Breed, coat: Coat): () => void {
  const { body, legs } = hairFor(model.skin, hair);
  const grown = [
    { geometry: body, color: coat.points },
    ...(legs ? [{ geometry: legs, color: coat.marks?.socks || coat.marks?.pattern === 'patches' ? '#efe9dc' : coat.legs }] : []),
  ].map(({ geometry, color }) => wear(model.mesh, geometry, blown(new THREE.MeshStandardMaterial({ color, vertexColors: true, roughness: 0.55, side: THREE.DoubleSide }), model.wind), true));
  return () =>
    grown.forEach((m) => {
      m.removeFromParent();
      (m.material as THREE.Material).dispose();
    });
}

/** Puts something on the horse (armour); returns how to take it off. */
export type Dress = (model: HorseModel) => () => void;

interface HorseProps {
  rig: HorseRig;
  horse?: HorseChoice;
  /** Saddle cloth colour. */
  cloth?: string;
  /** The smoother model. */
  fine?: boolean;
  dress?: Dress;
  children?: ReactNode;
}

export function Horse({ rig, horse = DEFAULT_HORSE, cloth = '#1d2b55', fine = true, dress, children }: HorseProps) {
  const d = useMemo(() => horseDims(breedOf(horse.breed).build), [horse.breed]);
  rig.dims = d;

  return (
    <group ref={(g) => { rig.root = g; }}>
      <group ref={(g) => { rig.body = g; }} position-y={d.pivotY}>
        <group position-y={d.lift - d.pivotY} scale={[d.scaleX, d.scale, d.scaleZ]}>
          <Suspense fallback={null}>
            <Ready>
              <HorseModelView rig={rig} horse={horse} cloth={cloth} fine={fine} dress={dress} />
            </Ready>
          </Suspense>
        </group>
      </group>
      {children}
    </group>
  );
}

// ---------- Animation ----------

export interface HorsePose {
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  vy: number;
  /** Height of the hooves above the ground (0 = on the ground). */
  air: number;
  /** Ground gradient along the heading (+ = uphill). */
  slope: number;
  /** Seconds since the last fence hit (Infinity if none). */
  sinceHit: number;
  /** Stumble seconds remaining. */
  stumble: number;
  /** Seconds since this horse kicked out, and since it was kicked (Infinity if never). */
  sinceKick: number;
  sinceKicked: number;
  /** Seconds since the horse threw its rider, and since it last reared (Infinity / absent if never). */
  sinceThrown?: number;
  sinceRear?: number;
  /** Turning about for show, not going round a bend. */
  spinning?: boolean;
}

/** Standing still in the middle. */
export const STANDING: HorsePose = { x: 0, y: 0, z: 0, heading: 0, speed: 0, vy: 0, air: 0, slope: 0, sinceHit: Infinity, stumble: 0, sinceKick: Infinity, sinceKicked: Infinity };

/** Weight of a one-off clip `since` seconds after it started: quick fade in, fade out at the end. */
function overlayWeight(since: number, duration: number): number {
  if (!(since >= 0 && since < duration)) return 0;
  return Math.min(1, since / 0.08, (duration - since) / 0.25);
}

const _q = new THREE.Quaternion();
const _weights = [0, 0, 0, 0, 0];
/** How much of its walk is in it as it steps round on the spot. */
const STEP_ROUND = 0.45;

/** Weights for idle, walk, trot, canter, gallop at this speed (they sum to 1). */
function gaitWeights(speed: number, out: number[]): void {
  for (let k = 0; k < out.length; k++) {
    const lo = k === 0 ? 1 : THREE.MathUtils.smoothstep(speed, GAIT_EDGES[k - 1] - GAIT_BLEND[k - 1], GAIT_EDGES[k - 1] + GAIT_BLEND[k - 1]);
    const hi = k === out.length - 1 ? 1 : 1 - THREE.MathUtils.smoothstep(speed, GAIT_EDGES[k] - GAIT_BLEND[k], GAIT_EDGES[k] + GAIT_BLEND[k]);
    out[k] = lo * hi;
  }
}

/** Breed shape on top of the animation: leg length, belly, neck, head, tail carriage. */
function applyBuild(m: HorseModel, b: BreedBuild): void {
  for (const bone of m.legTops) bone.scale.setScalar(b.legLength);
  for (const bone of m.ribs) bone.scale.setScalar(b.girth);
  const neck = (b.neckLength + b.neckThick) / 2;
  m.neck.scale.setScalar(neck);
  m.head.scale.setScalar(b.headSize / neck);
  if (b.tailLift) m.tail.quaternion.multiply(_q.setFromAxisAngle(m.tailAxis, b.tailLift));
}

/** Play the clips for this pose: gaits blended by speed and kept in step with it, and the jump while airborne. */
function poseModel(rig: HorseRig, m: HorseModel, p: HorsePose, dt: number, grounded: boolean): void {
  const b = rig.dims.build;
  // From one pace to the next over a stride or so, however quickly the speed changes.
  gaitWeights(p.speed, _weights);
  const { paces } = rig;
  const change = ease(9, dt);
  _weights.forEach((w, k) => (paces[k] += (w - paces[k]) * change));
  let rate = 0;
  for (let k = 0; k < GAITS.length; k++) {
    const w = paces[k + 1];
    if (w > 0) rate += (w * Math.min(1.6, Math.max(0.6, p.speed / GAITS[k].ref))) / m.gaits[k].getClip().duration;
  }
  rig.idleTime += dt;

  // Jump: flight progress from the vertical speed (0 = take-off, 0.5 = top, 1 = landing). Small bumps don't count.
  const flying = !grounded && (rig.flying || rig.jumpW > 0 || p.air > 0.1);
  if (flying) {
    const t = JUMP_UP + clamp01(0.5 - p.vy / (2 * JUMP_V0)) * (JUMP_DOWN - JUMP_UP);
    rig.jumpT = rig.flying ? Math.max(rig.jumpT, t) : t;
    rig.jumpW = Math.min(1, rig.jumpW + dt * 10);
  } else if (rig.jumpW > 0) {
    // Landed: play the landing stride on while blending back into the gait.
    rig.jumpT = Math.min(JUMP_END, rig.jumpT + dt);
    rig.jumpW = Math.max(0, rig.jumpW - dt / LAND_FADE);
  }
  rig.flying = flying;

  const jw = rig.jumpW;
  // A kick or a flinch plays over everything else (except a jump).
  const kickDur = m.kick.getClip().duration;
  const hurtDur = m.hurt.getClip().duration;
  const kw = overlayWeight(p.sinceKick, kickDur) * (1 - jw);
  const hw = overlayWeight(p.sinceKicked, hurtDur) * (1 - jw) * (1 - kw);
  // Bucking (throwing the rider) and rearing take over completely while they play.
  const sinceThrown = p.sinceThrown ?? Infinity;
  const sinceRear = p.sinceRear ?? Infinity;
  const bw = overlayWeight(sinceThrown, m.buck.getClip().duration);
  const rw = overlayWeight(sinceRear, m.rear.getClip().duration) * (1 - bw);
  const over = (1 - bw) * (1 - rw);
  const rest = (1 - jw) * (1 - kw) * (1 - hw) * over;
  m.buck.time = bw > 0 ? sinceThrown : 0;
  m.buck.setEffectiveWeight(bw);
  m.rear.time = rw > 0 ? sinceRear : 0;
  m.rear.setEffectiveWeight(rw);
  m.kick.time = kw > 0 ? p.sinceKick : 0;
  m.kick.setEffectiveWeight(kw * over);
  m.hurt.time = hw > 0 ? p.sinceKicked : 0;
  m.hurt.setEffectiveWeight(hw * over);
  // Standing: small steps, its walk held back, when it turns on the spot; now and then tosses its head, paws or grazes.
  const stand = paces[0] * rest;
  const step = stand * STEP_ROUND * THREE.MathUtils.smoothstep(Math.abs(rig.turn), 0.1, 0.9);
  rate += (step * 0.9) / m.gaits[0].getClip().duration / STEP_ROUND;
  // Bigger horses take longer, slower strides.
  rig.cycle = (rig.cycle + (rate * dt) / b.scale) % 1;
  const f = rig.fidget;
  rig.still = p.speed < 0.2 && Math.abs(rig.turn) < 0.15 && rest > 0.99 ? rig.still + dt : 0;
  const turnOf = Math.floor(rig.still / FIDGET_EVERY);
  if (turnOf > 0) {
    f.which = turnOf % m.fidgets.length;
    f.at = rig.still % FIDGET_EVERY;
  } else f.at += dt; // disturbed: it fades out
  const wanted = turnOf > 0 ? overlayWeight(f.at, Math.min(m.fidgets[f.which].getClip().duration, FIDGET_EVERY)) : 0;
  f.weight += THREE.MathUtils.clamp(wanted - f.weight, -dt / 0.25, dt / 0.08);
  const fidget = f.weight * stand;
  m.fidgets.forEach((a, i) => {
    if (i === f.which) a.time = Math.min(f.at, a.getClip().duration);
    a.setEffectiveWeight(i === f.which ? fidget : 0);
  });
  m.idle.time = rig.idleTime % m.idle.getClip().duration;
  m.idle.setEffectiveWeight(Math.max(0, stand - step - fidget));
  m.gaits.forEach((a, k) => {
    a.time = ((rig.cycle + GAITS[k].start) % 1) * a.getClip().duration;
    a.setEffectiveWeight(paces[k + 1] * rest + (k === 0 ? step : 0));
  });
  m.jump.time = rig.jumpT;
  m.jump.setEffectiveWeight(jw * over);
  for (const { bone, plain } of m.bends) bone.quaternion.copy(plain);
  m.mixer.update(0);
  for (const { bone, plain } of m.bends) plain.copy(bone.quaternion);
  m.wind.cycle.value = rig.cycle;
  m.wind.pace.value = p.speed;
  if (jw > 0) m.hips.position.lerp(m.hipsStand, jw);
  // Into the turn with its neck; head up when it's pulled up, stretched out when it gathers speed.
  const bend = THREE.MathUtils.clamp(rig.turn * 0.17, -0.24, 0.24) * over;
  const reach = THREE.MathUtils.clamp(rig.push * 0.018, -0.13, 0.05) * over * (1 - jw);
  for (const { bone, left, lower, much } of m.bends) {
    bone.quaternion.multiply(_q.setFromAxisAngle(left, bend * much));
    if (much > 0) bone.quaternion.multiply(_q.setFromAxisAngle(lower, reach * much));
  }
  applyBuild(m, b);
}

/** The rig's saddle (or the seat behind it), once the model has loaded. */
export function seatOf(rig: HorseRig, back = false): THREE.Object3D | null {
  return rig.model ? (back ? rig.model.backSeat : rig.model.seat) : null;
}

/** Pose the rig for this frame. */
export function animateHorse(rig: HorseRig, p: HorsePose, dt: number): void {
  const grounded = p.air <= 0.02;
  rig.air += ((grounded ? 0 : 1) - rig.air) * (1 - Math.exp(-12 * dt));

  if (dt > 0) {
    const turned = Number.isNaN(rig.lastHeading) || p.spinning ? 0 : wrapAngle(p.heading - rig.lastHeading) / dt;
    const k = ease(4, dt);
    rig.turn += (THREE.MathUtils.clamp(turned, -3, 3) - rig.turn) * k;
    rig.push += (THREE.MathUtils.clamp((p.speed - rig.lastSpeed) / dt, -12, 12) - rig.push) * k;
    // Leans into a turn, more the faster it goes. A heavy animal: it takes a while to tip over, so quick taps left and right hardly show.
    const lean = -THREE.MathUtils.clamp(Math.atan((p.speed * rig.turn) / 9.8) * 0.4, -0.16, 0.16) * (1 - rig.air);
    rig.lean += (lean - rig.lean) * ease(2, dt);
    rig.lastHeading = p.heading;
    rig.lastSpeed = p.speed;
  }

  if (rig.root) {
    rig.root.position.set(p.x, p.y, p.z);
    rig.root.rotation.y = p.heading;
  }
  if (rig.body) {
    // Nose up going uphill (the jump clip does the pitch in the air); nose dips in a stumble; a shake on a hit.
    let pitch = -Math.atan(p.slope) * (1 - rig.air);
    if (p.stumble > 0) pitch += Math.sin((p.stumble / 0.8) * Math.PI) * 0.25;
    rig.body.rotation.x = pitch;
    // From the hooves.
    const { lean } = rig;
    rig.body.position.x = -Math.sin(lean) * rig.dims.pivotY;
    rig.body.position.y = Math.cos(lean) * rig.dims.pivotY;
    rig.body.rotation.z = lean + (p.sinceHit < 0.4 ? Math.sin(p.sinceHit * 40) * 0.12 * (1 - p.sinceHit / 0.4) : 0);
  }
  if (rig.model) poseModel(rig, rig.model, p, dt, grounded);
}

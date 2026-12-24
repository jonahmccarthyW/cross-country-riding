// The horse: a rigged, animated model (public/models/horse.glb, CC0, from afk.ai). It faces +z with its
// hooves at y = 0. The breed scales the model and some of its bones, and the coat repaints its vertex colours.
// The game loop animates it through HorseRig (no React state per frame).
import { useGLTF } from '@react-three/drei';
import { Suspense, useLayoutEffect, useMemo, type ReactNode } from 'react';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { breedOf, coatOf, DEFAULT_HORSE, type BreedBuild, type Coat, type CoatId, type HorseChoice } from '../../shared/horses';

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
  materials: THREE.Material[];
  paint: Paint;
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
  /** Where a rider sits: in the saddle, and behind it (riding double). Carried by the back. */
  seat: THREE.Object3D;
  backSeat: THREE.Object3D;
  /** Saddle cloth, in the rider's colour. */
  clothMat: THREE.MeshStandardMaterial;
}

/** Clips by speed. ref = the speed (m/s) the clip looks right at; falls = when each hoof comes down (0..1 through the clip). */
const GAITS = [
  { clip: 'Walk', ref: 1.7, falls: [0.96, 0.52, 0.73, 0.15] },
  { clip: 'Trot', ref: 4, falls: [0.58, 0, 0.48, 0.08] },
  { clip: 'Canter', ref: 9, falls: [0.15, 0.27, 0.98, 0.1] },
  { clip: 'Run', ref: 15, falls: [0.92, 0.75, 0.54, 0.38] },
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
  for (let i = 0; i < out.count; i++) {
    const reg = m.paint.region[i];
    if (reg === KEEP) {
      out.setXYZ(i, src.getX(i), src.getY(i), src.getZ(i));
    } else {
      const c = colours[reg];
      const s = m.paint.shade[i];
      out.setXYZ(i, c.r * s, c.g * s, c.b * s);
    }
  }
  out.needsUpdate = true;
}

/** Parent `obj` to `bone`, keeping where it is now in model space (call with the model at rest). */
function attachAtRest(bone: THREE.Object3D, obj: THREE.Object3D): void {
  obj.updateMatrix();
  obj.matrix.premultiply(bone.matrixWorld.clone().invert());
  obj.matrix.decompose(obj.position, obj.quaternion, obj.scale);
  bone.add(obj);
}

function makeModel(gltf: GLTF, ghost: boolean): HorseModel {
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

  const paint = paintInfo(mesh.geometry, mesh.skeleton.bones);
  const geometry = mesh.geometry.clone();
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(geometry.getAttribute('position').count * 3), 3));
  mesh.geometry = geometry;
  const mat = (params: THREE.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({ roughness: 0.75, metalness: 0, transparent: ghost, opacity: ghost ? 0.45 : 1, depthWrite: !ghost, ...params });
  const coatMat = mat({ vertexColors: true });
  const tackMat = mat({ color: '#3a2414' });
  mesh.material = coatMat;
  mesh.frustumCulled = false; // jumps and scaled bones move it outside its rest bounds
  mesh.castShadow = !ghost;

  // Noseband, placed on the rest pose around the muzzle and carried by the head bone.
  scene.updateMatrixWorld(true);
  const head = bone('head');
  const noseband = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.035, 12, 1, true), tackMat);
  noseband.position.set(0, 1.585, 1.325);
  noseband.rotation.x = 2.246; // along the line of the face
  noseband.scale.x = 0.75;
  attachAtRest(head, noseband);

  // Saddle and saddle cloth on the back (the back's top is about 1.49 m from z −0.3 to 0.2).
  const back = bone('spine_2');
  const clothMat = mat({ color: '#1d2b55' });
  const saddleMat = mat({ color: '#2c1a0f' });
  const tack: [THREE.Material, [number, number, number], [number, number, number]][] = [
    [clothMat, [0.5, 0.02, 0.64], [0, 1.497, -0.06]],
    [clothMat, [0.02, 0.3, 0.6], [0.245, 1.35, -0.06]],
    [clothMat, [0.02, 0.3, 0.6], [-0.245, 1.35, -0.06]],
    [saddleMat, [0.34, 0.06, 0.46], [0, 1.53, -0.06]],
    [saddleMat, [0.3, 0.08, 0.08], [0, 1.57, 0.16]], // pommel
    [saddleMat, [0.32, 0.09, 0.07], [0, 1.575, -0.27]], // cantle
    [saddleMat, [0.02, 0.26, 0.34], [0.26, 1.38, 0]],
    [saddleMat, [0.02, 0.26, 0.34], [-0.26, 1.38, 0]],
  ];
  for (const [m, size, at] of tack) {
    const piece = new THREE.Mesh(new THREE.BoxGeometry(...size), m);
    piece.position.set(...at);
    piece.castShadow = !ghost;
    attachAtRest(back, piece);
  }
  const seat = new THREE.Object3D();
  seat.position.set(0, 1.56, -0.08);
  attachAtRest(back, seat);
  const backSeat = new THREE.Object3D();
  backSeat.position.set(0, 1.52, -0.56);
  attachAtRest(bone('spine_1'), backSeat);

  const tail = bone('tail_1');
  const tailRest = tail.getWorldQuaternion(new THREE.Quaternion());
  const tailAxis = new THREE.Vector3(1, 0, 0).applyQuaternion(tailRest.invert());
  const hips = bone('hips');

  const mixer = new THREE.AnimationMixer(scene);
  const action = (name: string) => {
    const clip = THREE.AnimationClip.findByName(gltf.animations, name);
    if (!clip) throw new Error(`Horse model has no "${name}" animation`);
    const a = mixer.clipAction(clip);
    a.play();
    a.setEffectiveWeight(0);
    return a;
  };

  return {
    scene,
    mesh,
    materials: [coatMat, tackMat, clothMat, saddleMat],
    paint,
    mixer,
    idle: action('Idle'),
    gaits: GAITS.map((g) => action(g.clip)),
    jump: action('Fence_Jump'),
    kick: action('Kick'),
    hurt: action('Hit'),
    buck: action('Buck'),
    rear: action('Rear'),
    hips,
    hipsStand: hips.position.clone(),
    legTops: LEG_TOP_BONES.map(bone),
    ribs: RIB_BONES.map(bone),
    neck: bone('spine_5'),
    head,
    tail,
    tailAxis,
    seat,
    backSeat,
    clothMat,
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
  idleTime: number;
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
    idleTime: 0,
    jumpT: 0,
    jumpW: 0,
    flying: false,
  };
}

// ---------- Components ----------

/** The loaded horse model for one rig (suspends while the file loads). */
function HorseModelView({ rig, coat, cloth, ghost, dress }: { rig: HorseRig; coat: CoatId; cloth: string; ghost: boolean; dress?: Dress }) {
  const gltf = useGLTF(HORSE_URL) as unknown as GLTF;
  const model = useMemo(() => makeModel(gltf, ghost), [gltf, ghost]);
  useLayoutEffect(() => {
    rig.model = model;
    return () => {
      if (rig.model === model) rig.model = null;
      model.mesh.geometry.dispose();
      model.materials.forEach((m) => m.dispose());
    };
  }, [rig, model]);
  useLayoutEffect(() => paintCoat(model, coatOf(coat)), [model, coat]);
  useLayoutEffect(() => void model.clothMat.color.set(cloth), [model, cloth]);
  useLayoutEffect(() => dress?.(model), [model, dress]);
  return <primitive object={model.scene} />;
}

/** Puts something on the horse (armour); returns how to take it off. */
export type Dress = (model: HorseModel) => () => void;

interface HorseProps {
  rig: HorseRig;
  horse?: HorseChoice;
  /** Saddle cloth colour. */
  cloth?: string;
  /** See-through opponent horse. */
  ghost?: boolean;
  dress?: Dress;
  children?: ReactNode;
}

export function Horse({ rig, horse = DEFAULT_HORSE, cloth = '#1d2b55', ghost = false, dress, children }: HorseProps) {
  const d = useMemo(() => horseDims(breedOf(horse.breed).build), [horse.breed]);
  rig.dims = d;

  return (
    <group ref={(g) => { rig.root = g; }}>
      <group ref={(g) => { rig.body = g; }} position-y={d.pivotY}>
        <group position-y={d.lift - d.pivotY} scale={[d.scaleX, d.scale, d.scaleZ]}>
          <Suspense fallback={null}>
            <HorseModelView rig={rig} coat={horse.coat} cloth={cloth} ghost={ghost} dress={dress} />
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
}

/** Weight of a one-off clip `since` seconds after it started: quick fade in, fade out at the end. */
function overlayWeight(since: number, duration: number): number {
  if (!(since >= 0 && since < duration)) return 0;
  return Math.min(1, since / 0.08, (duration - since) / 0.25);
}

const _q = new THREE.Quaternion();
const _weights = [0, 0, 0, 0, 0];

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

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
  gaitWeights(p.speed, _weights);
  let rate = 0;
  for (let k = 0; k < GAITS.length; k++) {
    const w = _weights[k + 1];
    if (w > 0) rate += (w * Math.min(1.6, Math.max(0.6, p.speed / GAITS[k].ref))) / m.gaits[k].getClip().duration;
  }
  // Bigger horses take longer, slower strides.
  rig.cycle = (rig.cycle + (rate * dt) / b.scale) % 1;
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
  m.idle.time = rig.idleTime % m.idle.getClip().duration;
  m.idle.setEffectiveWeight(_weights[0] * rest);
  m.gaits.forEach((a, k) => {
    a.time = rig.cycle * a.getClip().duration;
    a.setEffectiveWeight(_weights[k + 1] * rest);
  });
  m.jump.time = rig.jumpT;
  m.jump.setEffectiveWeight(jw * over);
  m.mixer.update(0);
  if (jw > 0) m.hips.position.lerp(m.hipsStand, jw);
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

  if (rig.root) {
    rig.root.position.set(p.x, p.y, p.z);
    rig.root.rotation.y = p.heading;
  }
  if (rig.body) {
    // Nose up going uphill (the jump clip does the pitch in the air); nose dips in a stumble; a shake on a hit.
    let pitch = -Math.atan(p.slope) * (1 - rig.air);
    if (p.stumble > 0) pitch += Math.sin((p.stumble / 0.8) * Math.PI) * 0.25;
    rig.body.rotation.x = pitch;
    rig.body.rotation.z = p.sinceHit < 0.4 ? Math.sin(p.sinceHit * 40) * 0.12 * (1 - p.sinceHit / 0.4) : 0;
  }
  if (rig.model) poseModel(rig, rig.model, p, dt, grounded);
}

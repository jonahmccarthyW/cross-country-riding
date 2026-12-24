// The rider: a person built from smooth shapes (no model file), dressed in the player's choice of
// silks, helmet and breeches. Seated, the rider is placed on the horse's saddle (or behind it, riding
// double) every frame; on foot it walks and runs by itself; thrown, it falls and lies on the ground.
// Posed through RiderRig, with no React state per frame.
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { seatOf, type HorseRig } from './Horse';
import { clamp01, ease } from '../sim/math';
import { egg, joinMeshes, loft, soft, type Ring } from './lowpoly';
import { flap, tumble } from './tumble';
import { BUILD_SCALE, HAIR_COLOURS, HEIGHT_SCALE, RIDER_COLOURS, SKINS, type Pattern, type RiderChoice } from '../../shared/riders';

// ---------- Body measurements (m, medium height) ----------

export const THIGH = 0.42;
export const SHIN = 0.41;
/** Hip height standing: thigh + shin + boot sole. */
const HIP_HEIGHT = THIGH + SHIN + 0.05;
export const TORSO = 0.48;

// ---------- Silks ----------

const silksCache = new Map<string, THREE.CanvasTexture>();

/** Jacket texture: the main colour with the pattern in the accent colour. */
export function silksTexture(main: string, accent: string, pattern: Pattern): THREE.Texture | null {
  const key = `${main}${accent}${pattern}`;
  const hit = silksCache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return null;
  const S = 64; // drawn in these units, much finer
  const c = document.createElement('canvas');
  c.width = c.height = S * 8;
  const g = c.getContext('2d');
  if (!g) return null;
  g.scale(c.width / S, c.width / S);
  g.fillStyle = main;
  g.fillRect(0, 0, S, S);
  g.fillStyle = accent;
  switch (pattern) {
    case 'hoops':
      for (let y = 0; y < S; y += 16) g.fillRect(0, y, S, 8);
      break;
    case 'stripes':
      for (let x = 0; x < S; x += 16) g.fillRect(x, 0, 8, S);
      break;
    case 'quartered':
      g.fillRect(0, 0, S / 2, S / 2);
      g.fillRect(S / 2, S / 2, S / 2, S / 2);
      break;
    case 'diamond':
      g.beginPath();
      g.moveTo(S / 2, 6);
      g.lineTo(S - 10, S / 2);
      g.lineTo(S / 2, S - 6);
      g.lineTo(10, S / 2);
      g.closePath();
      g.fill();
      break;
    case 'stars':
      for (const [x, y] of [[16, 16], [48, 16], [32, 34], [16, 52], [48, 52]]) star(g, x, y, 8);
      break;
    case 'sash':
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(14, 0);
      g.lineTo(S, S - 14);
      g.lineTo(S, S);
      g.lineTo(S - 14, S);
      g.lineTo(0, 14);
      g.closePath();
      g.fill();
      break;
    case 'spots':
      for (const [x, y] of [[12, 12], [40, 10], [26, 30], [54, 34], [12, 48], [40, 54]]) {
        g.beginPath();
        g.arc(x, y, 6, 0, Math.PI * 2);
        g.fill();
      }
      break;
    case 'plain':
      break;
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  silksCache.set(key, tex);
  return tex;
}

function star(g: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  g.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 - Math.PI / 2;
    const d = i % 2 ? r * 0.45 : r;
    g.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  g.closePath();
  g.fill();
}

// ---------- Model ----------

export interface RiderRig {
  /** Placed in the world: on the saddle, or standing on the ground (at hip height). */
  root: THREE.Group;
  /** Pose offsets on top of the placement (bounce, lying down). */
  body: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  /** Left (+x) then right. */
  shoulders: THREE.Group[];
  elbows: THREE.Group[];
  hips: THREE.Group[];
  knees: THREE.Group[];
  /** Hip height standing (m, after the height choice). */
  hipHeight: number;
  /** Walking / running stride phase (radians). */
  stride: number;
  dispose: () => void;
}

/** What a rider's clothes are fixed to, for `dress` (armour) to add to. Each part hangs from its joint. */
export interface RiderParts extends Pick<RiderRig, 'torso' | 'head' | 'shoulders' | 'elbows' | 'hips' | 'knees'> {
  part: (parent: THREE.Object3D, size: [number, number, number], m: THREE.Material | string, at: [number, number, number], geo?: THREE.BufferGeometry) => THREE.Mesh;
  pivot: (parent: THREE.Object3D, at: [number, number, number]) => THREE.Group;
}

type Hair = RiderChoice['hairStyle'];

/** Below the hat: the hair that hangs, for each style (tied where there's a tie). */
const HAIR: Record<Hair, { locks: Ring[][]; tie?: [y: number, z: number, size: number] }> = {
  short: { locks: [] },
  ponytail: { locks: [[[0.075, 0.012, 0.012, -0.1], [0.055, 0.026, 0.024, -0.128], [-0.02, 0.036, 0.032, -0.15], [-0.11, 0.03, 0.026, -0.155], [-0.19, 0.008, 0.008, -0.14]]], tie: [0.066, -0.112, 0.022] },
  plait: { locks: [0, 1, 2, 3, 4, 5].map((i) => [[0.05 - i * 0.045, 0.006, 0.006, -0.112], [0.03 - i * 0.045, 0.029 - i * 0.0025, 0.024, -0.118, i % 2 ? 0.007 : -0.007], [-0.012 - i * 0.045, 0.006, 0.006, -0.112]]), tie: [-0.24, -0.112, 0.012] },
  bun: { locks: [[[0.12, 0.012, 0.01, -0.125], [0.1, 0.045, 0.036, -0.135], [0.06, 0.055, 0.044, -0.138], [0.02, 0.042, 0.034, -0.13], [0.0, 0.012, 0.01, -0.12]]] },
  long: { locks: [[[0.11, 0.08, 0.05, -0.055], [0.02, 0.09, 0.048, -0.075], [-0.08, 0.088, 0.036, -0.095], [-0.16, 0.07, 0.024, -0.105], [-0.2, 0.03, 0.01, -0.105]]] },
};

/** `dress`: puts something else on in place of the riding hat and hair. */
export function buildRider(choice: RiderChoice, shadows = true, dress?: (on: RiderParts) => void): RiderRig {
  const mats = new Map<string, THREE.Material>();
  const mat = (colour: string, shiny = false) => {
    const key = `${colour}${shiny}`;
    let m = mats.get(key);
    if (!m) {
      m = shiny ? new THREE.MeshPhongMaterial({ color: colour, specular: '#8c8c8c', shininess: 45 }) : new THREE.MeshLambertMaterial({ color: colour });
      mats.set(key, m);
    }
    return m;
  };
  const main = RIDER_COLOURS[choice.silks];
  const accent = RIDER_COLOURS[choice.accent];
  const breeches = RIDER_COLOURS[choice.breeches];
  const silks = silksTexture(main, accent, choice.pattern);
  const silksMat = silks ? new THREE.MeshLambertMaterial({ map: silks }) : mat(main);
  const skin = SKINS[choice.skin];
  const hair = HAIR_COLOURS[choice.hair];
  const darker = (colour: string, by: number) => `#${new THREE.Color(colour).multiplyScalar(by).getHexString()}`;
  const leather = mat('#1d1916', true);
  const tops = mat('#7d4a2a', true);

  const part: RiderParts['part'] = (parent, size, m, at, geo = soft(size)) => {
    const mesh = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m);
    mesh.position.set(...at);
    mesh.castShadow = shadows;
    parent.add(mesh);
    return mesh;
  };
  const O: [number, number, number] = [0, 0, 0];
  const add = (on: THREE.Object3D, m: THREE.Material | string, geo: THREE.BufferGeometry, at = O) => part(on, O, m, at, geo);
  const pivot = (parent: THREE.Object3D, at: [number, number, number]) => {
    const g = new THREE.Group();
    g.position.set(...at);
    parent.add(g);
    return g;
  };

  const root = new THREE.Group();
  const h = HEIGHT_SCALE[choice.height];
  const w = BUILD_SCALE[choice.build];
  const body = pivot(root, O);
  const scaled = pivot(body, O);
  scaled.scale.set(h * w, h, h * (0.5 + w / 2));

  // Hips at the origin (the saddle's seat).
  add(scaled, breeches, loft([[-0.065, 0.05, 0.06], [-0.04, 0.115, 0.1], [0.01, 0.152, 0.12], [0.05, 0.148, 0.114], [0.09, 0.11, 0.08]], 2.4));
  const torso = pivot(scaled, [0, 0.12, 0]);
  // The jacket: hem, waist, chest and shoulders, up to the neck.
  add(torso, silksMat, loft([[-0.06, 0.156, 0.121], [0.02, 0.143, 0.108], [0.1, 0.136, 0.101], [0.22, 0.158, 0.111, 0.004], [0.33, 0.184, 0.12, 0.004], [0.4, 0.2, 0.106], [0.442, 0.178, 0.084], [0.468, 0.115, 0.07], [0.49, 0.062, 0.058]], 2.5, 20));
  add(torso, accent, loft([[-0.07, 0.158, 0.123], [-0.062, 0.164, 0.129], [-0.036, 0.16, 0.125], [-0.03, 0.148, 0.113]], 2.5, 20)); // hem
  add(torso, accent, loft([[0.455, 0.09, 0.074], [0.482, 0.078, 0.073], [0.515, 0.061, 0.063, 0.004], [0.522, 0.052, 0.054, 0.004]])); // collar
  add(torso, skin, loft([[0.46, 0.052, 0.052], [0.53, 0.047, 0.05, 0.004], [0.6, 0.046, 0.054, 0.004]]));

  const head = pivot(torso, [0, TORSO + 0.05, 0.01]);
  add(head, skin, loft([[-0.014, 0.014, 0.014, 0.06], [-0.004, 0.032, 0.032, 0.052], [0.018, 0.05, 0.056, 0.034], [0.045, 0.063, 0.074, 0.018], [0.075, 0.071, 0.087, 0.007], [0.11, 0.077, 0.094, 0.002], [0.15, 0.08, 0.099, -0.004], [0.185, 0.071, 0.088, -0.008], [0.212, 0.048, 0.06, -0.008], [0.224, 0.014, 0.018, -0.008]], 2.1, 20));
  add(head, skin, loft([[0.13, 0.008, 0.01, 0.092], [0.1, 0.0105, 0.013, 0.1], [0.08, 0.0155, 0.017, 0.105], [0.068, 0.012, 0.01, 0.1]], 2, 10)); // nose
  const lips = `#${new THREE.Color(skin).lerp(new THREE.Color('#9c3f3a'), 0.45).getHexString()}`;
  add(head, lips, egg([0.044, 0.009, 0.014], 8), [0, 0.0435, 0.0885]);
  add(head, lips, egg([0.036, 0.011, 0.015], 8), [0, 0.035, 0.0865]);
  for (const s of [-1, 1]) {
    add(head, '#f4f1ea', egg([0.031, 0.02, 0.018], 8), [s * 0.034, 0.113, 0.0835]);
    add(head, '#3a271a', egg([0.0145, 0.0165, 0.01], 8), [s * 0.033, 0.113, 0.0905]);
    add(head, darker(skin, 0.62), egg([0.035, 0.006, 0.018], 8), [s * 0.034, 0.1235, 0.0845]); // eyelid
    add(head, darker(hair, 0.75), egg([0.038, 0.0075, 0.014], 8), [s * 0.035, 0.137, 0.088]).rotation.z = s * -0.12; // eyebrow
    add(head, skin, egg([0.02, 0.046, 0.032], 8), [s * 0.077, 0.1, -0.004]).rotation.y = s * 0.35; // ear
  }
  if (!dress) {
    const hat = mat(RIDER_COLOURS[choice.helmet], true);
    const strap = '#15130f';
    // The hat: shell, peak, a band round it, a stripe over it and a button on top.
    const shell = new THREE.Vector3(0.108, 0.112, 0.127);
    const around = (parent: THREE.Object3D, m: THREE.Material | string, thick: number, arc: number) => add(parent, m, new THREE.TorusGeometry(1, thick, 4, 24, arc), [0, 0.142, -0.004]);
    add(head, hat, new THREE.SphereGeometry(1, 22, 9, 0, Math.PI * 2, 0, Math.PI * 0.53).scale(shell.x, shell.y, shell.z), [0, 0.142, -0.004]);
    const band = around(head, strap, 0.07, Math.PI * 2);
    band.rotation.x = Math.PI / 2;
    band.scale.set(shell.x * 1.0, shell.z * 1.0, 0.09);
    const stripe = around(head, accent, 0.09, Math.PI);
    stripe.rotation.y = Math.PI / 2;
    stripe.scale.set(shell.z * 0.985, shell.y * 0.985, 0.16);
    add(head, accent, egg([0.026, 0.014, 0.026], 8), [0, 0.256, -0.004]);
    add(head, hat, loft([[0, 0.062, 0.03, 0.095], [0.006, 0.078, 0.06, 0.112], [0.012, 0.07, 0.052, 0.108]], 2.2), [0, 0.139, 0]).rotation.x = 0.06;
    // Its chin strap.
    const side = (s: number) => [[0.09, 0.135, 0.02], [0.077, 0.07, 0.03], [0.054, 0.012, 0.042]].map(([x, y, z]) => new THREE.Vector3(s * x, y, z));
    add(head, strap, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([...side(1), new THREE.Vector3(0, -0.018, 0.058), ...side(-1).reverse()]), 16, 0.0045, 4));
    // Hair: the back of the head, and what hangs from it.
    add(head, hair, loft([[0.15, 0.084, 0.07, -0.038], [0.1, 0.086, 0.072, -0.04], [0.05, 0.072, 0.056, -0.044], [0.018, 0.045, 0.03, -0.05]]));
    const { locks, tie } = HAIR[choice.hairStyle];
    for (const lock of locks) add(head, hair, loft(lock, 2, 12));
    if (tie) add(head, accent, egg([tie[2] * 2.2, tie[2] * 1.2, tie[2] * 2.2]), [0, tie[0], tie[1]]);
  }

  const shoulders: THREE.Group[] = [];
  const elbows: THREE.Group[] = [];
  for (const s of [1, -1]) {
    const sh = pivot(torso, [s * 0.21, TORSO - 0.05, 0]);
    add(sh, main, loft([[0.03, 0.02, 0.026, 0, -s * 0.045], [0.018, 0.052, 0.054, 0, -s * 0.026], [-0.015, 0.064, 0.064, 0, -s * 0.009], [-0.07, 0.057, 0.06], [-0.16, 0.046, 0.05], [-0.25, 0.043, 0.046], [-0.295, 0.036, 0.038], [-0.31, 0.012, 0.014]]));
    const el = pivot(sh, [0, -0.27, 0]);
    add(el, main, loft([[0.035, 0.014, 0.016], [0.018, 0.038, 0.041], [-0.04, 0.044, 0.046], [-0.12, 0.039, 0.041], [-0.19, 0.034, 0.035], [-0.205, 0.028, 0.029]]));
    add(el, accent, loft([[-0.182, 0.034, 0.035], [-0.188, 0.038, 0.039], [-0.21, 0.036, 0.037], [-0.214, 0.03, 0.031]])); // cuff
    // Gloves, closed on the reins: palm, four fingers curled in, and a thumb.
    add(el, leather, loft([[-0.2, 0.024, 0.026], [-0.23, 0.025, 0.034], [-0.262, 0.025, 0.04, 0.003], [-0.285, 0.018, 0.036, 0.003]], 2.3, 12));
    for (let f = 0; f < 4; f++) {
      const z = 0.031 - f * 0.0185;
      add(el, leather, egg([0.028, 0.044, 0.0195], 8), [-s * 0.008, -0.287, z]);
      add(el, leather, egg([0.036, 0.022, 0.0185], 8), [-s * 0.026, -0.297 + f * 0.001, z]);
    }
    add(el, leather, egg([0.021, 0.052, 0.022], 8), [-s * 0.024, -0.258, 0.036]).rotation.z = -s * 0.35;
    shoulders.push(sh);
    elbows.push(el);
  }

  const hips: THREE.Group[] = [];
  const knees: THREE.Group[] = [];
  for (const s of [1, -1]) {
    const hip = pivot(scaled, [s * 0.09, 0.04, 0]);
    add(hip, breeches, loft([[0.07, 0.025, 0.035], [0.045, 0.066, 0.076], [-0.03, 0.083, 0.092], [-0.13, 0.078, 0.086], [-0.25, 0.066, 0.072], [-0.35, 0.056, 0.063], [-0.42, 0.055, 0.062, 0.003], [-0.46, 0.042, 0.048], [-0.475, 0.014, 0.018]]));
    const knee = pivot(hip, [0, -THIGH, 0]);
    // Long boots with brown tops, a heel and a sole.
    add(knee, leather, loft([[0.02, 0.05, 0.056], [-0.05, 0.057, 0.063, -0.003], [-0.13, 0.058, 0.066, -0.009], [-0.22, 0.049, 0.056, -0.007], [-0.31, 0.039, 0.044], [-0.365, 0.037, 0.044, 0.002], [-0.41, 0.036, 0.048, 0.004], [-0.43, 0.034, 0.046, 0.004]]));
    add(knee, tops, loft([[0.032, 0.05, 0.056], [0.028, 0.059, 0.066], [-0.045, 0.061, 0.067, -0.003], [-0.05, 0.055, 0.061, -0.003]]));
    add(knee, leather, loft([[-0.058, 0.014, 0.016], [-0.045, 0.034, 0.032], [0.01, 0.037, 0.04], [0.07, 0.043, 0.034, 0.006], [0.12, 0.043, 0.027, 0.013], [0.155, 0.034, 0.021, 0.018], [0.172, 0.012, 0.01, 0.02]]).rotateX(Math.PI / 2), [0, -SHIN + 0.002, 0]);
    const flat = (rings: Ring[]) => loft(rings, 2.4, 12).rotateX(Math.PI / 2);
    add(knee, '#3b2a20', flat([[-0.06, 0.028, 0.006], [0, 0.034, 0.006], [0.08, 0.045, 0.006], [0.14, 0.041, 0.006], [0.172, 0.018, 0.006]]), [0, -SHIN - 0.037, 0]);
    add(knee, '#3b2a20', flat([[-0.056, 0.026, 0.012], [-0.045, 0.033, 0.012], [0.0, 0.034, 0.012]]), [0, -SHIN - 0.046, 0]);
    hips.push(hip);
    knees.push(knee);
  }
  joinMeshes(root);
  dress?.({ part, pivot, torso, head, shoulders, elbows, hips, knees });

  return {
    root,
    body,
    torso,
    head,
    shoulders,
    elbows,
    hips,
    knees,
    hipHeight: HIP_HEIGHT * h,
    stride: 0,
    dispose: () => {
      root.traverse((o) => void (o instanceof THREE.Mesh && o.geometry.dispose()));
      mats.forEach((m) => m.dispose());
      if (silks) silksMat.dispose();
    },
  };
}

// ---------- Posing ----------

export type RiderMode = 'seated' | 'double' | 'foot' | 'fallen' | 'hidden';

export interface RiderPose {
  mode: RiderMode;
  /** Seated: the horse's speed, how airborne it is (0..1) and its gait cycle (0..1). */
  speed: number;
  air: number;
  cycle: number;
  /** Seated: how the horse is turning (radians/s, + left), and punching the air (0..1). */
  turn: number;
  cheer: number;
  /** On foot / fallen: where on the ground, and facing. */
  x: number;
  y: number;
  z: number;
  heading: number;
  /** On foot: height above the ground (a hop). */
  hop: number;
  /** Fallen: seconds since the fall, and where it started (the saddle). */
  since: number;
  fromX: number;
  fromY: number;
  fromZ: number;
}

export function createRiderPose(): RiderPose {
  return { mode: 'seated', speed: 0, air: 0, cycle: 0, turn: 0, cheer: 0, x: 0, y: 0, z: 0, heading: 0, hop: 0, since: 0, fromX: 0, fromY: 0, fromZ: 0 };
}

const _m = new THREE.Matrix4();
const _s = new THREE.Vector3();

/** Put the rider on a seat (an object on the horse's back), following the horse's pitch. */
export function placeOnSeat(r: RiderRig, seat: THREE.Object3D): void {
  seat.updateWorldMatrix(true, false);
  _m.copy(seat.matrixWorld).decompose(r.root.position, r.root.quaternion, _s);
}


function setLimbs(r: RiderRig, thigh: number, splay: number, knee: number, shoulder: number, elbow: number, inward = 0.24): void {
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    r.hips[i].rotation.set(thigh, 0, side * splay);
    r.knees[i].rotation.set(knee, 0, 0);
    r.shoulders[i].rotation.set(shoulder, 0, -side * inward); // hands in together on the reins
    r.elbows[i].rotation.set(elbow, 0, 0);
  }
}

/** Pose the rider for this frame (placement on a seat is done separately, with placeOnSeat). */
export function poseRider(r: RiderRig, p: RiderPose, dt: number): void {
  r.root.visible = p.mode !== 'hidden';
  r.body.position.set(0, 0, 0);
  r.body.rotation.set(0, 0, 0);
  r.head.rotation.set(0, 0, 0);
  r.torso.rotation.set(0, 0, 0);
  switch (p.mode) {
    case 'hidden':
      return;
    case 'seated':
    case 'double': {
      const gallop = clamp01((p.speed - 9) / 6);
      const trot = clamp01(1 - Math.abs(p.speed - 4.2) / 2.2);
      const air = clamp01(p.air);
      if (p.mode === 'seated') {
        // Rising trot, a forward seat at the gallop (standing in the stirrups), two-point over a fence.
        const rise = trot * Math.max(0, Math.sin(p.cycle * Math.PI * 2)) * 0.07;
        r.body.position.y = rise + gallop * 0.06 + air * 0.1;
        const lean = 0.12 + gallop * 0.45 + air * 0.4;
        r.torso.rotation.x = lean;
        r.head.rotation.x = -lean * 0.8;
        // Hands go with the horse's head at a canter and gallop.
        const push = clamp01((p.speed - 6) / 5) * Math.sin(p.cycle * Math.PI * 2) * 0.16;
        setLimbs(r, -1.15 - gallop * 0.2 - air * 0.15, 0.42, 1.25 + gallop * 0.35 + air * 0.2, -0.45 - lean * 0.7 + push, -0.55 - push * 0.6);
        // Looks round a turn, shoulders after, the inside hand drawing the rein back.
        const turn = Math.max(-1, Math.min(1, p.turn * 0.8));
        r.head.rotation.y = turn * 0.5;
        r.torso.rotation.y = turn * 0.2;
        const inside = turn > 0 ? 0 : 1;
        r.elbows[inside].rotation.x -= Math.abs(turn) * 0.55;
        r.shoulders[inside].rotation.x += Math.abs(turn) * 0.3;
        if (p.cheer > 0) {
          r.shoulders[1].rotation.x += (-2.9 + 0.25 * Math.sin(p.cycle * Math.PI * 4) - r.shoulders[1].rotation.x) * p.cheer;
          r.elbows[1].rotation.x += (-0.35 - r.elbows[1].rotation.x) * p.cheer;
          r.torso.rotation.x *= 1 - 0.7 * p.cheer;
          r.head.rotation.x *= 1 - p.cheer;
        }
      } else {
        // Behind the saddle: upright, holding on round the front rider.
        r.body.position.y = trot * Math.abs(Math.sin(p.cycle * Math.PI * 2)) * 0.04;
        const lean = 0.18 + gallop * 0.25 + air * 0.2;
        r.torso.rotation.x = lean;
        r.head.rotation.x = -lean * 0.7;
        setLimbs(r, -0.75, 0.5, 0.95, -0.95, -0.9, 0); // hands round the front rider's waist
      }
      return;
    }
    case 'foot': {
      const run = clamp01((p.speed - 2) / 3);
      // Stride: about 1.4 strides per second walking, faster and longer running.
      if (p.speed > 0.05) r.stride = (r.stride + dt * (2.5 + p.speed * 1.4)) % (Math.PI * 2);
      else r.stride *= 1 - clamp01(dt * 8);
      const amp = Math.min(1, p.speed / 1.6) * (0.45 + run * 0.4);
      const sw = Math.sin(r.stride);
      r.root.position.set(p.x, p.y + p.hop + r.hipHeight, p.z);
      r.root.rotation.set(0, p.heading, 0);
      r.body.position.y = -Math.abs(Math.cos(r.stride)) * 0.03 * amp;
      r.torso.rotation.x = 0.04 + run * 0.22;
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? 1 : -1;
        const s = sw * side;
        if (p.hop > 0.02) {
          r.hips[i].rotation.set(-1.1, 0, 0); // knees up over the fence
          r.knees[i].rotation.set(1.5, 0, 0);
        } else {
          r.hips[i].rotation.set(-s * amp, 0, 0);
          r.knees[i].rotation.set(Math.max(0, s) * amp * 1.4 + 0.05, 0, 0);
        }
        r.shoulders[i].rotation.set(s * amp * 0.9, 0, side * 0.08);
        r.elbows[i].rotation.set(-0.25 - run * 1.1, 0, 0);
      }
      return;
    }
    case 'fallen': {
      // Thrown off the horse to the side, over backwards, to end up lying on their back.
      const t = tumble(p.since);
      r.root.position.set(p.fromX + (p.x - p.fromX) * t.along, p.fromY + (p.y + 0.12 - p.fromY) * t.down ** 2 + t.lift, p.fromZ + (p.z - p.fromZ) * t.along);
      r.root.rotation.set(0, p.heading, 0);
      r.body.rotation.x = -t.over;
      setLimbs(r, -0.3 * t.down - 1.1 * (1 - t.down), 0.15 + 0.1 * t.down, 0.4, -0.3, -0.2);
      for (let i = 0; i < 2; i++) {
        const side = i === 0 ? 1 : -1;
        r.shoulders[i].rotation.set(-0.3 + flap(p.since, i, t.flail) * 1.3, 0, side * (-0.24 + 1.34 * t.down + 0.3 * t.flail));
        r.elbows[i].rotation.x = -0.2 - 0.6 * Math.abs(flap(p.since, i + 4, t.flail));
        r.hips[i].rotation.x += flap(p.since, i + 2, t.flail) * 0.8;
        r.knees[i].rotation.x += 0.7 * Math.abs(flap(p.since, i + 6, t.flail));
      }
      r.head.rotation.x = 0.35 * flap(p.since, 8, t.flail);
      return;
    }
  }
}

/** Where a thrown rider lands: beside the horse, to its left. */
export function fallSpot(x: number, z: number, heading: number, out: { x: number; z: number }): void {
  out.x = x + Math.cos(heading) * 1.7;
  out.z = z - Math.sin(heading) * 1.7;
}

// ---------- Component ----------

/** Holds the current rig, so the game loop can pose it (rebuilt when the choice changes). */
export interface RiderHolder {
  rig: RiderRig | null;
}

export function Rider({ holder, rider, shadows = true }: { holder: RiderHolder; rider: RiderChoice; shadows?: boolean }) {
  const rig = useMemo(() => buildRider(rider, shadows), [rider, shadows]);
  useLayoutEffect(() => {
    holder.rig = rig;
    return () => {
      if (holder.rig === rig) holder.rig = null;
      rig.dispose();
    };
  }, [holder, rig]);
  return <primitive object={rig.root} />;
}

// ---------- Placing a player's rider ----------

/** What one player is doing, for drawing their rider. */
export interface RiderPlacement {
  /** 0 riding, 1 on foot, 2 riding double, 3 thrown (as on the wire). */
  mode: number;
  /** The rider's (on foot) or horse's (riding, thrown) position on the ground, and heading. */
  x: number;
  y: number;
  z: number;
  heading: number;
  speed: number;
  /** On foot: height above the ground. */
  hop: number;
  /** Thrown: seconds since, and whether it was from on foot. */
  sinceThrown: number;
  thrownOnFoot: boolean;
  /** Ground height where a thrown rider lands. */
  landY: number;
  /** Past the finish: pleased about it. */
  won: boolean;
}

const _spot = { x: 0, z: 0 };

/**
 * Pose a player's rider for this frame. `horse` is their own horse (already animated); `carrier` is the
 * horse they're riding double on, if any.
 */
export function placeRider(r: RiderRig, p: RiderPose, at: RiderPlacement, horse: HorseRig, carrier: HorseRig | null, dt: number): void {
  const seat = seatOf(horse);
  switch (at.mode) {
    case 0:
      if (!seat) break;
      placeOnSeat(r, seat);
      p.mode = 'seated';
      p.speed = at.speed;
      p.air = horse.air;
      p.cycle = horse.cycle;
      p.turn = horse.turn;
      p.cheer += ((at.won ? 1 : 0) - p.cheer) * ease(6, dt);
      poseRider(r, p, dt);
      return;
    case 2: {
      const back = carrier ? seatOf(carrier, true) : null;
      if (!back || !carrier) break; // not drawn yet: on foot where they are
      placeOnSeat(r, back);
      p.mode = 'double';
      p.speed = at.speed;
      p.air = carrier.air;
      p.cycle = carrier.cycle;
      poseRider(r, p, dt);
      return;
    }
    case 3:
      fallSpot(at.x, at.z, at.heading, _spot);
      p.mode = 'fallen';
      p.since = at.sinceThrown;
      p.fromX = at.x;
      p.fromY = at.y + (at.thrownOnFoot ? 0.9 : 1.6);
      p.fromZ = at.z;
      p.x = at.thrownOnFoot ? at.x : _spot.x;
      p.z = at.thrownOnFoot ? at.z : _spot.z;
      p.y = at.thrownOnFoot ? at.y : at.landY;
      p.heading = at.heading;
      poseRider(r, p, dt);
      return;
  }
  p.mode = 'foot';
  p.x = at.x;
  p.y = at.y;
  p.z = at.z;
  p.heading = at.heading;
  p.speed = at.speed;
  p.hop = Math.max(0, at.hop);
  poseRider(r, p, dt);
}

export function createPlacement(): RiderPlacement {
  return { mode: 0, x: 0, y: 0, z: 0, heading: 0, speed: 0, hop: 0, sinceThrown: 0, thrownOnFoot: false, landY: 0, won: false };
}

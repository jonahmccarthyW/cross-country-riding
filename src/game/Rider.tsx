// The rider: a person built from smooth shapes (no model file), dressed in the player's choice of
// silks, helmet and breeches. Seated, the rider is placed on the horse's saddle (or behind it, riding
// double) every frame; on foot it walks and runs by itself; thrown, it falls and lies on the ground.
// Posed through RiderRig, with no React state per frame.
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { WeaponId } from '../../shared/kit';
import { FALL_OUT } from '../sim/race';
import { seatOf, type HorseRig } from './Horse';
import { clamp01, ease } from '../sim/math';
import { ARM, BELT, BREECHES, face, FOOT, FOREARM, HAIR, HAIR_BACK, SHIN_SHAPE, SHIRT, THIGH_SHAPE } from './body';
import { edge, egg, joinMeshes, loft, paint, type Ring } from './lowpoly';
import { shine } from './shine';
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
  /** `m`: a colour, for cloth. */
  add: (on: THREE.Object3D, m: THREE.Material | string, geo: THREE.BufferGeometry, at?: [number, number, number]) => THREE.Mesh;
  pivot: (parent: THREE.Object3D, at: [number, number, number]) => THREE.Group;
}

/** The body protector's outside, over the shirt: padded in bands, each drawn in where it meets the next. */
const PROTECTOR: Ring[] = [];
{
  const across = [[-0.05, 0.17, 0.134], [0.03, 0.162, 0.13], [0.11, 0.161, 0.13], [0.19, 0.17, 0.134], [0.27, 0.179, 0.137], [0.35, 0.176, 0.132], [0.415, 0.15, 0.116]];
  across.forEach(([y, x, z], i) => {
    if (i) PROTECTOR.push([y - 0.009, x, z]);
    PROTECTOR.push(i && i < across.length - 1 ? [y, x - 0.006, z - 0.006] : [y, x, z]);
    if (i < across.length - 1) PROTECTOR.push([y + 0.009, x, z]);
  });
  PROTECTOR.push([-0.056, 0.15, 0.114], [0.436, 0.128, 0.104], [0.44, 0.1, 0.08]);
}

/** The binding round an edge of it. */
const binding = ([y, x, z]: Ring) => loft([[y - 0.009, x - 0.006, z - 0.006], [y - 0.006, x + 0.005, z + 0.005], [y + 0.006, x + 0.005, z + 0.005], [y + 0.009, x - 0.006, z - 0.006]], 2.5, 24, 1);

const DARK = '#1b1c20';
/** Every rider's clothes are made of these two, in colours painted on, so there's little to draw. */
const CLOTH = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 });
const GLOSS = shine(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32 }));

/** `dress`: puts something else on in place of the riding clothes and hair. */
export function buildRider(choice: RiderChoice, shadows = true, dress?: (on: RiderParts) => void): RiderRig {
  const main = RIDER_COLOURS[choice.silks];
  const accent = RIDER_COLOURS[choice.accent];
  const breeches = RIDER_COLOURS[choice.breeches];
  const silks = dress ? null : silksTexture(main, accent, choice.pattern);
  const silksMat = silks && new THREE.MeshStandardMaterial({ map: silks, roughness: 0.7 });
  const skin = SKINS[choice.skin];
  const hair = HAIR_COLOURS[choice.hair];
  const leather = '#1d1916';

  const O: [number, number, number] = [0, 0, 0];
  const add: RiderParts['add'] = (on, m, geo, at = O) => {
    const mesh = typeof m === 'string' ? new THREE.Mesh(paint(geo, m), CLOTH) : new THREE.Mesh(geo, m);
    mesh.position.set(...at);
    mesh.castShadow = shadows;
    on.add(mesh);
    return mesh;
  };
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

  const gloss = (on: THREE.Object3D, colour: string, geo: THREE.BufferGeometry, at = O) => add(on, GLOSS, paint(geo, colour), at);

  // Hips at the origin (the saddle's seat).
  add(scaled, breeches, loft(BREECHES, 2.4, 18, 1));
  add(scaled, leather, loft(BELT, 2.4, 20, 1));
  const torso = pivot(scaled, [0, 0.12, 0]);
  add(torso, main, loft(SHIRT, 2.4, 20, 1));
  add(torso, accent, loft([[0.455, 0.08, 0.062], [0.482, 0.072, 0.07], [0.517, 0.06, 0.064, 0.004], [0.523, 0.052, 0.055, 0.004]], 2.2, 20, 1)); // collar
  if (!dress) {
    // The body protector, in the silks' pattern: bound at the edges, straps over the shoulders, a zip, laced at the sides.
    if (silksMat) add(torso, silksMat, loft(PROTECTOR, 2.5, 24, 1));
    else add(torso, main, loft(PROTECTOR, 2.5, 24, 1));
    add(torso, accent, binding([-0.05, 0.168, 0.132]));
    add(torso, accent, binding([0.432, 0.131, 0.105]));
    add(torso, DARK, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-0.045, 0.133], [0.1, 0.1305], [0.27, 0.1375], [0.36, 0.13], [0.425, 0.109]].map(([y, z]) => new THREE.Vector3(0, y, z))), 10, 0.0055, 4));
    for (const s of [-1, 1]) {
      add(torso, DARK, new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[0.325, 0.112], [0.345, 0.124], [0.4, 0.113], [0.438, 0.068], [0.448, 0], [0.438, -0.068], [0.4, -0.113], [0.345, -0.124], [0.325, -0.112]].map(([y, z]) => new THREE.Vector3(0, y, z))), 14, 0.0075, 6).scale(4, 1, 1), [s * 0.112, 0, 0]);
      add(torso, DARK, egg([0.07, 0.29, 0.125], 12), [s * 0.137, 0.1, 0]);
      for (let i = 0; i < 4; i++) add(torso, accent, egg([0.024, 0.012, 0.075], 6), [s * 0.1615, 0.025 + i * 0.05, 0]);
    }
  }
  add(torso, skin, loft([[0.46, 0.052, 0.052], [0.53, 0.047, 0.05, 0.004], [0.6, 0.046, 0.054, 0.004]], 2, 14, 1));

  const head = pivot(torso, [0, TORSO + 0.05, 0.01]);
  for (const { colour, geo } of face(skin, hair)) add(head, colour, geo);
  if (!dress) {
    const hat = RIDER_COLOURS[choice.helmet];
    // The hat: a deep shell, lower behind, with its silk in panels, a binding, a peak and a bobble on top.
    const shell = new THREE.SphereGeometry(1, 24, 10, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.112, 0.122, 0.133).rotateX(-0.1);
    gloss(head, hat, shell, [0, 0.143, -0.006]);
    const over = (turn: number, colour: string, thick: number, wide: number) => gloss(head, colour, new THREE.TorusGeometry(1, thick, 4, 20, Math.PI).scale(0.132, 0.121, wide).rotateY(Math.PI / 2 + turn).scale(turn ? 0.95 : 1, 1, 1).rotateX(-0.1), [0, 0.143, -0.006]);
    over(0, accent, 0.045, 0.32);
    gloss(head, DARK, edge(0.111, 1, 1.19, 0.0065, 5, 24).rotateX(-0.1), [0, 0.127, -0.004]);
    add(head, accent, egg([0.036, 0.026, 0.036], 10), [0, 0.268, -0.018]);
    gloss(head, hat, loft([[-0.004, 0.07, 0.03, 0.095], [0.002, 0.086, 0.07, 0.106], [0.01, 0.084, 0.066, 0.104], [0.016, 0.07, 0.04, 0.095]], 2.2, 16, 1).rotateX(0.12), [0, 0.146, 0.004]);
    // Its harness: down in front of the ears and behind them, to a cup under the chin.
    const strap = (points: number[][], along: number) => add(head, DARK, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z))), along, 0.0045, 4));
    const side = (s: number) => [[0.092, 0.135, 0.03], [0.079, 0.07, 0.034], [0.056, 0.012, 0.044]].map(([x, y, z]) => [s * x, y, z]);
    strap([...side(1), [0, -0.017, 0.058], ...side(-1).reverse()], 16);
    for (const s of [-1, 1]) strap([[s * 0.088, 0.125, -0.05], [s * 0.083, 0.075, -0.01], [s * 0.073, 0.05, 0.036]], 5);
    add(head, DARK, egg([0.046, 0.018, 0.03], 8), [0, -0.014, 0.056]);
    // Hair: the back of the head, and what hangs from it.
    add(head, hair, loft(HAIR_BACK));
    const { locks, tie } = HAIR[choice.hairStyle];
    for (const lock of locks) add(head, hair, loft(lock, 2, 10));
    if (tie) add(head, accent, egg([tie[2] * 2.2, tie[2] * 1.2, tie[2] * 2.2], 10), [0, tie[0], tie[1]]);
  }

  const shoulders: THREE.Group[] = [];
  const elbows: THREE.Group[] = [];
  for (const s of [1, -1]) {
    const sh = pivot(torso, [s * 0.21, TORSO - 0.05, 0]);
    add(sh, main, loft(ARM(s), 2, 16, 1));
    const el = pivot(sh, [0, -0.27, 0]);
    add(el, main, loft(FOREARM, 2, 14, 1));
    add(el, accent, loft([[-0.178, 0.033, 0.034], [-0.184, 0.04, 0.041], [-0.208, 0.038, 0.039], [-0.214, 0.03, 0.031]], 2, 14, 1)); // cuff
    // Gloves, closed on the reins: palm, four fingers curled in, and a thumb. (Armour has its own.)
    if (!dress) {
      add(el, leather, loft([[-0.2, 0.024, 0.026], [-0.23, 0.025, 0.034], [-0.262, 0.025, 0.04, 0.003], [-0.285, 0.018, 0.036, 0.003]], 2.3, 12, 1));
      for (let f = 0; f < 4; f++) {
        const z = 0.031 - f * 0.0185;
        add(el, leather, egg([0.028, 0.044, 0.0195], 7), [-s * 0.008, -0.287, z]);
        add(el, leather, egg([0.036, 0.022, 0.0185], 6), [-s * 0.026, -0.297 + f * 0.001, z]);
      }
      add(el, leather, egg([0.021, 0.052, 0.022], 8), [-s * 0.024, -0.258, 0.036]).rotation.z = -s * 0.35;
    }
    shoulders.push(sh);
    elbows.push(el);
  }

  const hips: THREE.Group[] = [];
  const knees: THREE.Group[] = [];
  for (const s of [1, -1]) {
    const hip = pivot(scaled, [s * 0.09, 0.04, 0]);
    add(hip, breeches, loft(THIGH_SHAPE, 2, 18, 1));
    const knee = pivot(hip, [0, -THIGH, 0]);
    // Long boots with brown tops, creased at the ankle, with a spur strap, a heel and a sole.
    gloss(knee, leather, loft(SHIN_SHAPE, 2, 16, 1));
    gloss(knee, '#7d4a2a', loft([[0.034, 0.05, 0.056], [0.03, 0.06, 0.067], [-0.022, 0.062, 0.068, -0.002], [-0.027, 0.056, 0.062, -0.002]], 2, 14, 1));
    gloss(knee, leather, loft(FOOT, 2, 12).rotateX(Math.PI / 2), [0, -SHIN + 0.002, 0]);
    gloss(knee, '#3b2a20', edge(0.041, 1, 1.25, 0.005, 4, 14).rotateX(0.35), [0, -SHIN + 0.045, 0.004]);
    const flat = (rings: Ring[]) => loft(rings, 2.4, 12, 1).rotateX(Math.PI / 2);
    gloss(knee, '#3b2a20', flat([[-0.06, 0.028, 0.006], [0, 0.034, 0.006], [0.08, 0.045, 0.006], [0.14, 0.041, 0.006], [0.172, 0.018, 0.006]]), [0, -SHIN - 0.037, 0]);
    gloss(knee, '#3b2a20', flat([[-0.056, 0.026, 0.012], [-0.045, 0.033, 0.012], [0.0, 0.034, 0.012]]), [0, -SHIN - 0.046, 0]);
    hips.push(hip);
    knees.push(knee);
  }
  dress?.({ add, pivot, torso, head, shoulders, elbows, hips, knees });
  joinMeshes(root);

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
      silksMat?.dispose();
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
        const lean = 0.12 + gallop * 0.45 + air * 0.4 + 0.035 * Math.sin(p.cycle * Math.PI * 2 + 0.6) * clamp01((p.speed - 5) / 4) * (1 - air);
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
  out.x = x + Math.cos(heading) * FALL_OUT;
  out.z = z - Math.sin(heading) * FALL_OUT;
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

// ---------- Using a weapon ----------

/** The right arm over time: seconds, shoulder, elbow, how far out (−) it is, and how far the weapon is tipped forward in the hand. */
type Move = [t: number, shoulder: number, elbow: number, out: number, tip: number];
const MOVES: Record<WeaponId, Move[]> = {
  sword: [[0, -0.35, -1.15, -0.1, 0], [0.1, -2.6, -0.9, -0.5, 0], [0.24, -1, -0.25, -0.9, 0.5], [0.4, -0.7, -0.2, -0.5, 0.5], [0.8, -0.35, -1.15, -0.1, 0]],
  lance: [[0, -0.3, -1.1, -0.1, 0], [0.18, -0.9, -0.6, -0.12, 1.5], [0.7, -0.9, -0.6, -0.12, 1.5], [1.2, -0.3, -1.1, -0.1, 0]],
  book: [[0, -0.6, -0.95, 0.1, 0], [0.2, -1.2, -0.5, 0, 0], [0.6, -1.2, -0.5, 0, 0], [1, -0.6, -0.95, 0.1, 0]],
  lasso: [[0, -0.3, -1, -0.1, 0], [0.1, -2.8, -0.4, -0.2, 0], [0.36, -2.8, -0.4, -0.2, 0], [0.48, -1.5, -0.1, -0.1, 0], [1.2, -1.3, -0.4, -0.1, 0], [1.6, -0.3, -1, -0.1, 0]],
};

/** In the saddle: the weapon arm. */
function wield(r: RiderRig, { weapon, sinceAttack, won }: RiderPlacement): void {
  if (!weapon || won) return;
  const moves = MOVES[weapon];
  const next = moves.findIndex((m) => m[0] > sinceAttack);
  const b = next < 0 ? moves[0] : moves[next];
  const a = next < 1 ? b : moves[next - 1];
  const f = a === b ? 0 : THREE.MathUtils.smoothstep(sinceAttack, a[0], b[0]);
  const at = (k: 1 | 2 | 3 | 4) => a[k] + (b[k] - a[k]) * f;
  r.shoulders[1].rotation.set(at(1) - r.torso.rotation.x, 0, at(3));
  r.elbows[1].rotation.set(at(2), 0, 0);
  for (const held of r.elbows[1].children) if (!(held instanceof THREE.Mesh)) held.rotation.x = at(4);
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
  /** What they carry, and seconds since they last used it. */
  weapon: WeaponId | null;
  sinceAttack: number;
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
      wield(r, at);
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
      wield(r, at);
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
  return { mode: 0, x: 0, y: 0, z: 0, heading: 0, speed: 0, hop: 0, sinceThrown: 0, thrownOnFoot: false, landY: 0, won: false, weapon: null, sinceAttack: Infinity };
}

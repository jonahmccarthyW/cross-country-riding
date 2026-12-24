// The rider: a person built from rounded shapes (no model file), dressed in the player's choice of
// silks, helmet and breeches. Seated, the rider is placed on the horse's saddle (or behind it, riding
// double) every frame; on foot it walks and runs by itself; thrown, it falls and lies on the ground.
// Posed through RiderRig, with no React state per frame.
import { useLayoutEffect, useMemo } from 'react';
import * as THREE from 'three';
import { seatOf, type HorseRig } from './Horse';
import { ease } from '../sim/math';
import { egg, soft } from './lowpoly';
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

/** Jacket texture: the main colour with the pattern in the accent colour. `sharp`: finely drawn, for big things (a shield, a banner). */
export function silksTexture(main: string, accent: string, pattern: Pattern, sharp = false): THREE.Texture | null {
  const key = `${main}${accent}${pattern}${sharp}`;
  const hit = silksCache.get(key);
  if (hit) return hit;
  if (typeof document === 'undefined') return null;
  const S = 64;
  const c = document.createElement('canvas');
  c.width = c.height = sharp ? S * 8 : S;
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
  if (!sharp) tex.magFilter = THREE.NearestFilter;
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

/** `dress`: puts something else on in place of the riding hat and hair. */
export function buildRider(choice: RiderChoice, shadows = true, dress?: (on: RiderParts) => void): RiderRig {
  const geos: THREE.BufferGeometry[] = [];
  const mats = new Map<string, THREE.Material>();
  const mat = (colour: string) => {
    let m = mats.get(colour);
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color: colour });
      mats.set(colour, m);
    }
    return m;
  };
  const silks = silksTexture(RIDER_COLOURS[choice.silks], RIDER_COLOURS[choice.accent], choice.pattern);
  const silksMat = silks ? new THREE.MeshLambertMaterial({ map: silks }) : mat(RIDER_COLOURS[choice.silks]);
  const sleeveMat = mat(RIDER_COLOURS[choice.silks]);
  const skin = SKINS[choice.skin];
  const hair = HAIR_COLOURS[choice.hair];
  const boots = '#1a1714';

  const part = (parent: THREE.Object3D, size: [number, number, number], m: THREE.Material | string, at: [number, number, number], geo: THREE.BufferGeometry = soft(size)) => {
    geos.push(geo);
    const mesh = new THREE.Mesh(geo, typeof m === 'string' ? mat(m) : m);
    mesh.position.set(...at);
    mesh.castShadow = shadows;
    parent.add(mesh);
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
  const body = pivot(root, [0, 0, 0]);
  const scaled = pivot(body, [0, 0, 0]);
  scaled.scale.set(h * w, h, h * (0.5 + w / 2));

  // Hips at the origin (the saddle's seat).
  part(scaled, [0.31, 0.2, 0.24], RIDER_COLOURS[choice.breeches], [0, 0.05, -0.01]);
  const torso = pivot(scaled, [0, 0.12, 0]);
  part(torso, [0.33, TORSO + 0.04, 0.21], silksMat, [0, TORSO / 2, 0], soft([0.33, TORSO + 0.04, 0.21], 1.14, 0.84));
  part(torso, [0.1, 0.14, 0.1], skin, [0, TORSO + 0.03, 0.01]);
  const head = pivot(torso, [0, TORSO + 0.05, 0.01]);
  part(head, [0, 0, 0], skin, [0, 0.11, 0.005], egg([0.18, 0.235, 0.205]));
  part(head, [0, 0, 0], skin, [0, 0.095, 0.108], egg([0.03, 0.045, 0.035])); // nose
  for (const s of [-1, 1]) part(head, [0, 0, 0], '#221a14', [s * 0.038, 0.118, 0.092], egg([0.022, 0.026, 0.016]));
  if (!dress) {
    // Helmet with a peak, in the helmet colour.
    part(head, [0, 0, 0], RIDER_COLOURS[choice.helmet], [0, 0.15, 0], new THREE.SphereGeometry(0.128, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.55));
    part(head, [0.17, 0.022, 0.11], RIDER_COLOURS[choice.helmet], [0, 0.152, 0.125]).rotation.x = 0.14;
    // Hair (below the helmet at the back).
    switch (choice.hairStyle) {
      case 'short':
        part(head, [0.19, 0.08, 0.05], hair, [0, 0.1, -0.095]);
        break;
      case 'ponytail':
        part(head, [0.19, 0.08, 0.05], hair, [0, 0.1, -0.095]);
        part(head, [0, 0, 0], hair, [0, 0.0, -0.15], soft([0.075, 0.24, 0.075], 1, 0.45)).rotation.x = 0.35;
        break;
      case 'plait':
        part(head, [0.19, 0.08, 0.05], hair, [0, 0.1, -0.095]);
        part(head, [0, 0, 0], hair, [0, -0.07, -0.13], soft([0.065, 0.34, 0.065], 1, 0.55)).rotation.x = 0.15;
        break;
      case 'bun':
        part(head, [0.19, 0.08, 0.05], hair, [0, 0.1, -0.095]);
        part(head, [0, 0, 0], hair, [0, 0.07, -0.14], egg([0.12, 0.12, 0.11]));
        break;
      case 'long':
        part(head, [0.21, 0.3, 0.06], hair, [0, 0.0, -0.1]);
        break;
    }
  }

  const shoulders: THREE.Group[] = [];
  const elbows: THREE.Group[] = [];
  for (const s of [1, -1]) {
    const sh = pivot(torso, [s * 0.21, TORSO - 0.05, 0]);
    part(sh, [0, 0, 0], sleeveMat, [0, -0.115, 0], soft([0.1, 0.33, 0.105], 1.12, 0.85));
    const el = pivot(sh, [0, -0.27, 0]);
    part(el, [0, 0, 0], sleeveMat, [0, -0.1, 0], soft([0.085, 0.27, 0.085], 1, 0.75));
    part(el, [0, 0, 0], boots, [0, -0.255, 0.005], egg([0.075, 0.1, 0.085])); // gloves
    shoulders.push(sh);
    elbows.push(el);
  }

  const hips: THREE.Group[] = [];
  const knees: THREE.Group[] = [];
  for (const s of [1, -1]) {
    const hip = pivot(scaled, [s * 0.09, 0.04, 0]);
    part(hip, [0, 0, 0], RIDER_COLOURS[choice.breeches], [0, -THIGH / 2, 0], soft([0.14, THIGH + 0.1, 0.155], 1.15, 0.78));
    const knee = pivot(hip, [0, -THIGH, 0]);
    part(knee, [0, 0, 0], boots, [0, -SHIN / 2, 0], soft([0.115, SHIN + 0.06, 0.125], 1.02, 0.72)); // long boots
    part(knee, [0.09, 0.075, 0.24], boots, [0, -SHIN, 0.05]);
    hips.push(hip);
    knees.push(knee);
  }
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
      geos.forEach((g) => g.dispose());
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

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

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

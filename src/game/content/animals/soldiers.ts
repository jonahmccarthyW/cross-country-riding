// The soldiers on foot in The Siege: the crowd's bodies and walk, dressed for war (crowd.ts), with their arms and what
// they hold moved here by what they're doing.
import * as THREE from 'three';
import type { Animal } from '../../../sim/content/animals';
import { dressBones, SHIRT_MARK, SKIN_MARK } from '../../crowd';
import { box, build, cone, cyl, type Part } from '../../lowpoly';
import { SKIN_COLOURS } from '../props';
import type { AnimalLook } from './types';

type Way = [x: number, y: number, z: number];

/** Which way each arm and what's held point (the soldier faces +z, their right is −x). */
interface Stance {
  /** Upper arm and forearm. */
  right: [Way, Way];
  left: [Way, Way];
  held: Way;
  /** How far they lean forward (radians). */
  lean?: number;
}

interface Soldier {
  outfit: 'raider' | 'soldier' | 'shieldman' | 'archer';
  shirt: string;
  /** In the right hand, pointing along +z; the archer's bow is in the left. */
  held(): THREE.Object3D;
  inLeft?: boolean;
  shield?(): THREE.Object3D;
  rest: Stance;
  windup: Stance;
  strike: Stance;
}

const SPREAD = new THREE.MeshLambertMaterial({ vertexColors: true });
const made = (parts: Part[]) => new THREE.Mesh(build(parts, 0.04), SPREAD);

const STEEL = '#c3c9d2';
const WOOD = '#6e4a2c';

function spear(): THREE.Object3D {
  return made([
    { geo: cyl(0.02, 0.02, 2.3, 6), color: WOOD, at: [0, 0, 0.25], rotX: Math.PI / 2 },
    { geo: cone(0.05, 0.3, 4), color: STEEL, at: [0, 0, 1.52], rotX: Math.PI / 2, scale: [1, 1, 0.4] },
    { geo: box(0.02, 0.2, 0.34), color: '#a3242b', at: [0, -0.1, 1.18] },
  ]);
}

function sword(): THREE.Object3D {
  return made([
    { geo: cyl(0.018, 0.018, 0.16, 6), color: '#3a2618', at: [0, 0, 0], rotX: Math.PI / 2 },
    { geo: box(0.2, 0.03, 0.03), color: '#e0a83c', at: [0, 0, 0.1] },
    { geo: box(0.055, 0.014, 0.66), color: STEEL, at: [0, 0, 0.44] },
    { geo: cone(0.039, 0.12, 4), color: STEEL, at: [0, 0, 0.83], rotX: Math.PI / 2, rotZ: 0, scale: [1, 1, 0.25] },
  ]);
}

const FLAMES = 'flames';
function torch(): THREE.Object3D {
  const root = new THREE.Group();
  const flames = new THREE.Group();
  flames.name = FLAMES;
  const lit = (color: string, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
  flames.add(new THREE.Mesh(cone(0.13, 0.5, 7).translate(0, 0.22, 0), lit('#ff7a1a', 0.85)), new THREE.Mesh(cone(0.07, 0.3, 7).translate(0, 0.14, 0), lit('#ffe08a', 0.95)));
  flames.position.z = 0.5;
  root.add(made([{ geo: cyl(0.03, 0.022, 0.7, 6), color: WOOD, at: [0, 0, 0.15], rotX: Math.PI / 2 }, { geo: cyl(0.06, 0.045, 0.16, 8), color: '#2a211c', at: [0, 0, 0.48], rotX: Math.PI / 2 }]), flames);
  return root;
}

function bow(): THREE.Object3D {
  const bend = new THREE.CatmullRomCurve3([[0.72, -0.2], [0.5, -0.02], [0.18, 0.05], [0, 0.02], [-0.18, 0.05], [-0.5, -0.02], [-0.72, -0.2]].map(([y, z]) => new THREE.Vector3(0, y, z)));
  return made([
    { geo: new THREE.TubeGeometry(bend, 20, 0.018, 5), color: WOOD, at: [0, 0, 0] },
    { geo: cyl(0.004, 0.004, 1.42, 4), color: '#efe6d2', at: [0, 0, -0.2] },
    { geo: cyl(0.008, 0.008, 0.8, 4), color: '#c9a566', at: [0, 0, 0.12], rotX: Math.PI / 2 },
    { geo: cone(0.022, 0.08, 4), color: STEEL, at: [0, 0, 0.55], rotX: Math.PI / 2 },
  ]);
}

/** A round one, or a long one with a point at its foot; its face to +z. */
function shield(long: boolean, colour: string, mark: string): THREE.Object3D {
  const s = new THREE.Shape();
  if (long) s.moveTo(-0.36, 0.42).quadraticCurveTo(0, 0.62, 0.36, 0.42).bezierCurveTo(0.42, -0.1, 0.24, -0.5, 0, -0.78).bezierCurveTo(-0.24, -0.5, -0.42, -0.1, -0.36, 0.42);
  else s.absarc(0, 0, 0.34, 0, Math.PI * 2);
  const plate = (k: number, deep: number, z: number) => new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: false, curveSegments: 12 }).scale(k, k, 1).translate(0, 0, z);
  return made([
    { geo: plate(1.07, 0.04, -0.03), color: STEEL, at: [0, 0, 0] },
    { geo: plate(1, 0.035, 0), color: colour, at: [0, 0, 0] },
    { geo: box(0.11, long ? 1.1 : 0.62, 0.02), color: mark, at: [0, long ? -0.08 : 0, 0.04] },
    { geo: box(long ? 0.66 : 0.62, 0.11, 0.02), color: mark, at: [0, long ? 0.12 : 0, 0.041] },
    { geo: new THREE.SphereGeometry(0.09, 10, 6), color: STEEL, at: [0, long ? 0.12 : 0, 0.05], scale: [1, 1, 0.6] },
  ]);
}

/** Behind a shield. */
const GUARD: [Way, Way] = [[0.3, -0.75, 0.55], [-0.55, 0.1, 0.8]];
const LOOSE: [Way, Way] = [[0.25, -0.95, 0.05], [0.05, -0.8, 0.55]];

const KINDS: Record<string, Soldier> = {
  soldier: {
    outfit: 'soldier', shirt: '#8d939c', held: spear, shield: () => shield(false, '#a3242b', '#e0a83c'),
    rest: { right: [[-0.3, -0.9, 0.1], [0, 0.05, 1]], left: GUARD, held: [0, 0.75, 0.65] },
    windup: { right: [[-0.45, -0.35, -0.8], [0, 0.1, 1]], left: GUARD, held: [0.05, 0.12, 1], lean: -0.1 },
    strike: { right: [[-0.1, -0.1, 1], [0.05, 0.05, 1]], left: GUARD, held: [0.03, 0.1, 1], lean: 0.32 },
  },
  shieldman: {
    outfit: 'shieldman', shirt: '#6b707a', held: sword, shield: () => shield(true, '#1f1d26', '#c0262c'),
    rest: { right: [[-0.4, -0.9, -0.1], [0, 0.1, 1]], left: GUARD, held: [0, 0.7, 0.7] },
    windup: { right: [[-0.5, 0.5, -0.4], [0.1, 0.9, -0.3]], left: GUARD, held: [0, 0.4, -0.9], lean: 0.05 },
    strike: { right: [[-0.1, -0.1, 1], [0.2, -0.3, 1]], left: [[0.2, -0.3, 0.95], [-0.45, 0.1, 0.9]], held: [0.2, -0.2, 1], lean: 0.35 },
  },
  raider: {
    outfit: 'raider', shirt: '#5d4632', held: torch,
    rest: { right: [[-0.6, -0.3, 0.4], [-0.1, 0.95, 0.25]], left: LOOSE, held: [0, 0.98, 0.2] },
    windup: { right: [[-0.5, 0.65, -0.3], [0.1, 0.95, -0.25]], left: [[0.6, -0.2, 0.6], [0, 0.4, 0.9]], held: [0, 0.7, -0.6], lean: -0.12 },
    strike: { right: [[-0.1, 0.15, 1], [0.05, 0.1, 1]], left: LOOSE, held: [0, 0.5, 0.9], lean: 0.3 },
  },
  archer: {
    outfit: 'archer', shirt: '#4c6b3c', held: bow, inLeft: true,
    rest: { right: [[-0.25, -0.95, 0.05], [0, -0.7, 0.6]], left: [[0.3, -0.8, 0.5], [0, -0.3, 0.95]], held: [0, -0.35, 1] },
    windup: { right: [[-0.95, 0.05, -0.15], [0.75, 0.15, 0.6]], left: [[0.15, 0.12, 1], [0, 0.14, 1]], held: [0, 0.22, 1] },
    strike: { right: [[-0.95, 0.05, -0.4], [-0.3, 0.3, 0.5]], left: [[0.15, 0.12, 1], [0, 0.14, 1]], held: [0, 0.22, 1] },
  },
};

// ---------- Moving their arms ----------

const _from = new THREE.Vector3();
const _to = new THREE.Vector3();
const _want = new THREE.Vector3();
const _turn = new THREE.Quaternion();
const _whole = new THREE.Quaternion();
const _on = new THREE.Quaternion();
const FORWARD = new THREE.Vector3(0, 0, 1);

/** Turn a bone so that the next one along lies this way from it, whichever way the model's own bones are set. `way`: in the model. */
function point(bone: THREE.Object3D, next: THREE.Object3D, way: THREE.Vector3): void {
  _from.setFromMatrixPosition(bone.matrixWorld);
  _to.setFromMatrixPosition(next.matrixWorld).sub(_from).normalize();
  _turn.setFromUnitVectors(_to, _want.copy(way).applyQuaternion(_whole).normalize());
  bone.parent!.getWorldQuaternion(_on);
  // As turned in the world, seen from the bone it hangs from.
  bone.quaternion.premultiply(_on).premultiply(_turn).premultiply(_on.invert());
  bone.updateWorldMatrix(false, true);
}

interface Arms {
  bones: Record<'armR' | 'foreR' | 'handR' | 'armL' | 'foreL' | 'handL' | 'waist', THREE.Object3D>;
  held: THREE.Object3D;
  shield?: THREE.Object3D;
  ropes: THREE.Object3D;
  flames?: THREE.Object3D;
  /** Where each points now: it eases to where it should. */
  ways: THREE.Vector3[];
  lean: number;
}

const HELD = 'held';
const SHIELD = 'shield';
const ROPES = 'ropes';
const _waysOf = (s: Stance): Way[] => [...s.right, ...s.left, s.held];

function armsOf(model: THREE.Object3D, rest: Stance): Arms {
  const find = (name: string) => model.getObjectByName(name)!;
  return (model.userData.arms ??= {
    bones: { armR: find('UpperArmR'), foreR: find('LowerArmR'), handR: find('PalmR'), armL: find('UpperArmL'), foreL: find('LowerArmL'), handL: find('PalmL'), waist: find('Torso') },
    held: find(HELD),
    shield: model.getObjectByName(SHIELD),
    ropes: find(ROPES),
    flames: model.getObjectByName(FLAMES),
    ways: _waysOf(rest).map((w) => new THREE.Vector3(...w)),
    lean: 0,
  } satisfies Arms);
}

/** Roped: arms at their sides. */
const BOUND: Stance = { right: [[-0.12, -1, 0.05], [0.1, -0.95, 0.3]], left: [[0.12, -1, 0.05], [-0.1, -0.95, 0.3]], held: [0, -0.7, 0.7] };

function arms(model: THREE.Object3D, a: Animal, kind: Soldier, t: number, dt: number): void {
  const m = armsOf(model, kind.rest);
  const { bones: b, ways } = m;
  const to = a.mode === 'held' ? BOUND : a.mode === 'windup' ? kind.windup : a.mode === 'strike' ? kind.strike : kind.rest;
  const ease = Math.min(1, dt * (a.mode === 'strike' ? 24 : 11));
  _waysOf(to).forEach((w, i) => void ways[i].lerp(_to.set(...w).normalize(), ease));
  m.lean += ((a.mode === 'held' ? 0.12 * Math.sin(t * 13 + a.id) : (to.lean ?? 0)) - m.lean) * ease;
  model.updateWorldMatrix(true, true);
  model.getWorldQuaternion(_whole);
  b.waist.rotateX(m.lean);
  b.waist.updateWorldMatrix(false, true);
  const [upperR, foreR, upperL, foreL, held] = ways;
  point(b.armR, b.foreR, upperR);
  point(b.foreR, b.handR, foreR);
  point(b.armL, b.foreL, upperL);
  point(b.foreL, b.handL, foreL);
  const hold = (o: THREE.Object3D, hand: THREE.Object3D) => model.worldToLocal(hand.getWorldPosition(o.position));
  hold(m.held, kind.inLeft ? b.handL : b.handR);
  m.held.quaternion.setFromUnitVectors(FORWARD, _to.copy(held).normalize());
  if (m.shield) {
    hold(m.shield, b.handL);
    m.shield.position.z += 0.1;
    m.shield.rotation.set(m.lean, 0.12, 0);
  }
  if (m.flames) {
    // Flames stand up, however the torch is held.
    m.flames.quaternion.copy(m.held.quaternion).invert();
    m.flames.scale.set(1, 1 + 0.25 * Math.sin(t * 17 + a.id), 1);
  }
  m.ropes.visible = a.mode === 'held';
}

/** The rope round one that's been lassoed. */
function ropes(): THREE.Object3D {
  const g = new THREE.Group();
  g.name = ROPES;
  g.visible = false;
  const rope = new THREE.MeshLambertMaterial({ color: '#d8b878' });
  for (const y of [1.02, 1.12, 1.22]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.025, 6, 20).rotateX(Math.PI / 2).scale(1, 1, 0.75), rope);
    loop.position.y = y;
    g.add(loop);
  }
  return g;
}

const [SHIRT, SKIN] = [SHIRT_MARK, SKIN_MARK].map((c) => new THREE.Color(c));
const named = (o: THREE.Object3D, name: string) => Object.assign(o, { name });

/** `fallen`: how anyone on foot lies once knocked down. */
export const soldierLooks = (fallen: NonNullable<AnimalLook['pose']>): Record<string, AnimalLook> =>
  Object.fromEntries(
    Object.entries(KINDS).map(([id, kind]) => [
      id,
      {
        model: 'man',
        finish: 'none',
        size: 1.86,
        walkAt: 1.4,
        runAt: 4.5,
        variants: SKIN_COLOURS.length,
        rebuild: (m) => dressBones(m, kind.outfit),
        extras: () => [named(kind.held(), HELD), ...(kind.shield ? [named(kind.shield(), SHIELD)] : []), ropes()],
        pose: fallen,
        after: (model, a, t, dt) => arms(model, a, kind, t, dt),
        recolour(c, _x, _y, _z, variant) {
          if (c.equals(SHIRT)) c.set(kind.shirt);
          else if (c.equals(SKIN)) c.copy(SKIN_COLOURS[variant]);
        },
      } satisfies AnimalLook,
    ]),
  );

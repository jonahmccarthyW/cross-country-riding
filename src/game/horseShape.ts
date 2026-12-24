// A breed's shape: its muscles and profile, the thickness of its neck and legs, and its ears. (Its size and
// the lengths of its legs, neck and body come from scaling the model and its bones: see Horse.tsx.)
import * as THREE from 'three';
import type { Breed, MuscleId } from '../../shared/horses';
import { smoothstep } from '../sim/math';
import { OFF_CREST, UP_NECK, WITHERS } from './horseSkin';

type V3 = [number, number, number];

/** Where each is on the left (or in the middle) of the horse at rest, and how far it spreads (m). */
const SPOTS: Record<MuscleId, [at: V3, spread: V3]> = {
  withers: [[0, 1.56, 0.4], [0.12, 0.12, 0.16]],
  croup: [[0, 1.48, -0.52], [0.2, 0.14, 0.24]],
  rump: [[0.2, 1.24, -0.68], [0.2, 0.24, 0.22]],
  gaskin: [[0.18, 0.82, -0.6], [0.1, 0.14, 0.14]],
  forearm: [[0.17, 0.82, 0.62], [0.1, 0.16, 0.13]],
  chest: [[0, 1.12, 0.8], [0.24, 0.2, 0.17]],
  shoulder: [[0.2, 1.25, 0.58], [0.14, 0.22, 0.18]],
  belly: [[0, 0.95, 0], [0.3, 0.18, 0.5]],
  crest: [[0, 1.82, 0.8], [0.09, 0.16, 0.3]],
  throat: [[0, 1.42, 0.95], [0.12, 0.16, 0.17]],
  jowl: [[0.07, 1.72, 1.26], [0.07, 0.1, 0.1]],
  brow: [[0, 1.88, 1.36], [0.09, 0.07, 0.07]],
  nose: [[0, 1.71, 1.48], [0.06, 0.09, 0.08]],
  muzzle: [[0, 1.53, 1.48], [0.1, 0.09, 0.1]],
};

/** Down the middle of the left legs, front and back, from the top (m, at rest). */
const FRONT: V3[] = [[0.2, 0.94, 0.62], [0.15, 0.52, 0.6], [0.15, 0.22, 0.56], [0.15, 0.1, 0.6], [0.15, 0, 0.62]];
const BACK: V3[] = [[0.2, 0.92, -0.49], [0.2, 0.53, -0.73], [0.2, 0.16, -0.77], [0.2, 0.08, -0.74], [0.2, 0, -0.72]];

/** The middle of a left leg at this height: across, and along the horse. */
export function legAt(front: boolean, y: number): [x: number, z: number] {
  const leg = front ? FRONT : BACK;
  const i = Math.max(1, leg.findIndex((p) => p[1] <= y));
  const [a, b] = [leg[i - 1], leg[i]];
  const t = Math.min(1, Math.max(0, (a[1] - y) / (a[1] - b[1])));
  return [a[0] + (b[0] - a[0]) * t, a[2] + (b[2] - a[2]) * t];
}

const between = (from: number, to: number, v: number) => smoothstep((v - from) / (to - from));
/** The middle of the neck is this far under its crest line (m). */
const NECK_DEEP = 0.17;
const EAR = new THREE.Vector3(0.08, 1.94, 1.26);
const _p = new THREE.Vector3();
const _off = new THREE.Vector3();

/** A copy of these points in this breed's shape. `hair`: goes with the skin under it. */
export function shaped(geometry: THREE.BufferGeometry, { muscle, build }: Breed, hair = false): THREE.BufferAttribute {
  const from = geometry.getAttribute('position');
  const facing = geometry.getAttribute('normal');
  const out = new THREE.BufferAttribute(new Float32Array(from.count * 3), 3);
  const spots = Object.entries(muscle).map(([id, much]) => ({ much, at: SPOTS[id as MuscleId][0], spread: SPOTS[id as MuscleId][1] }));
  for (let i = 0; i < from.count; i++) {
    _p.fromBufferAttribute(from, i);
    const side = Math.sign(_p.x);
    let by = 0;
    for (const { much, at, spread } of spots) by += much * Math.exp(-(((Math.abs(_p.x) - at[0]) / spread[0]) ** 2 + ((_p.y - at[1]) / spread[1]) ** 2 + ((_p.z - at[2]) / spread[2]) ** 2));
    // The neck, about its middle; not the head or the chest.
    _off.copy(_p).sub(WITHERS);
    const along = _off.dot(UP_NECK);
    const deep = _off.dot(OFF_CREST) + NECK_DEEP;
    const neck = _p.z > 0.35 ? (build.neckThick - 1) * between(0, 0.25, along) * (1 - between(0.5, 0.72, along)) * between(-0.38, -0.2, deep) : 0;
    // The legs, round their own middles, and the hooves with them.
    if (!hair && _p.y < 0.95) {
      const [x, z] = legAt(_p.z > 0, _p.y);
      const thick = (build.bone - 1) * (1 - between(0.62, 0.95, _p.y));
      _p.x += (_p.x - side * x) * thick;
      _p.z += (_p.z - z) * thick;
    }
    if (!hair && _p.y > 1.94 && Math.abs(_p.x) > 0.035) {
      const longer = (build.ears - 1) * between(1.94, 1.98, _p.y);
      _p.x += (_p.x - side * EAR.x) * longer;
      _p.y += (_p.y - EAR.y) * longer;
      _p.z += (_p.z - EAR.z) * longer;
    }
    _p.x *= 1 + neck;
    _p.addScaledVector(OFF_CREST, neck * deep);
    out.setXYZ(i, _p.x + facing.getX(i) * by, _p.y + facing.getY(i) * by, _p.z + facing.getZ(i) * by);
  }
  return out;
}

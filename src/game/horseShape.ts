// A breed's muscles and curves: the horse's skin pushed out here and drawn in there.
import * as THREE from 'three';
import type { Muscle, MuscleId } from '../../shared/horses';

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
  nose: [[0, 1.7, 1.5], [0.06, 0.13, 0.11]],
};

/** A copy of these points, each moved the way it faces. The horse's hair goes with its skin. */
export function shaped(geometry: THREE.BufferGeometry, muscle: Muscle): THREE.BufferAttribute {
  const from = geometry.getAttribute('position');
  const facing = geometry.getAttribute('normal');
  const out = new THREE.BufferAttribute(new Float32Array(from.count * 3), 3);
  const spots = Object.entries(muscle).map(([id, much]) => ({ much, at: SPOTS[id as MuscleId][0], spread: SPOTS[id as MuscleId][1] }));
  for (let i = 0; i < from.count; i++) {
    const [x, y, z] = [from.getX(i), from.getY(i), from.getZ(i)];
    let by = 0;
    for (const { much, at, spread } of spots) by += much * Math.exp(-(((Math.abs(x) - at[0]) / spread[0]) ** 2 + ((y - at[1]) / spread[1]) ** 2 + ((z - at[2]) / spread[2]) ** 2));
    out.setXYZ(i, x + facing.getX(i) * by, y + facing.getY(i) * by, z + facing.getZ(i) * by);
  }
  return out;
}

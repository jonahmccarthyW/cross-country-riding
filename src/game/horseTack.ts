// Saddle, saddle cloth, girth, bridle and reins. All but the saddle's seat and the reins are cut from the
// horse's own skin (horseSkin.ts), so they fit it.
import * as THREE from 'three';
import { cut, fix, partOf, wear, type Piece } from './horseSkin';
import { soft } from './lowpoly';

const onBack = (_x: number, y: number, z: number) => y > 0.7 && Math.abs(z + 0.02) < 0.42;

const CLOTH: Piece = { off: 0.01, mask: 'min(p.y - 1.13, 0.06 - length(vec2(max(abs(p.z + 0.06) - 0.27, 0.0), max(1.19 - p.y, 0.0))))', near: onBack };
const FLAP: Piece = { off: 0.026, mask: 'min(p.y - 1.17, 0.17 - abs(p.z - 0.01 - 0.3 * (1.42 - p.y)))', height: '0.004 * smoothstep(0.02, 0.05, inside)', near: onBack };
const GIRTH: Piece = { off: 0.014, mask: 'min(min(0.035 - abs(p.z - 0.09), 1.2 - p.y), p.y - 0.78)', near: onBack };
const BRIDLE: Piece = {
  off: 0.007,
  // Behind the ears, across the brow, down the cheeks to the bit, round the nose, and under the throat.
  mask: `min(p.z - 0.95, max(max(max(
    min(0.011 - abs(face - 0.012), min(front + 0.03, 0.1 - front)),
    min(0.01 - abs(face - 0.118), front + 0.02)),
    max(min(0.009 - abs(front + 0.01 + 0.09 * face), min(face - 0.005, 0.52 - face)), min(0.012 - abs(face - 0.41), front + 0.2))),
    max(min(0.007 - abs(face - 0.012 + 0.95 * (front + 0.02)), min(-0.02 - front, front + 0.24)), 0.006 - abs(length(vec2(face - 0.53, front + 0.057)) - 0.02))))`,
  near: (_x, _y, z) => z > 0.9,
};

/** A rein from the bit to the withers, on the left (1) or right (−1). */
function rein(mesh: THREE.SkinnedMesh, side: number): THREE.BufferGeometry {
  const line = new THREE.CatmullRomCurve3([[0.06, 1.49, 1.405], [0.11, 1.52, 1.17], [0.15, 1.59, 0.85], [0.12, 1.68, 0.5], [0.05, 1.7, 0.3]].map(([x, y, z]) => new THREE.Vector3(side * x, y, z)));
  const g = new THREE.TubeGeometry(line, 14, 0.006, 5);
  const [head, back] = ['head', 'spine_3'].map((name) => mesh.skeleton.bones.findIndex((b) => b.name === name));
  const pos = g.getAttribute('position');
  const index: number[] = [];
  const weight: number[] = [];
  for (let i = 0; i < pos.count; i++) {
    const w = THREE.MathUtils.clamp((pos.getZ(i) - 0.3) / 1.01, 0, 1);
    index.push(head, back, 0, 0);
    weight.push(w, 1 - w, 0, 0);
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(index, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(weight, 4));
  return g;
}

export interface Tack {
  /** Saddle cloth, in the rider's colour. */
  cloth: THREE.MeshStandardMaterial;
  dispose: () => void;
}

/** Puts it all on a horse standing at rest. */
export function tackUp(mesh: THREE.SkinnedMesh): Tack {
  const cloth = new THREE.MeshStandardMaterial({ roughness: 0.9 });
  const strap = () => new THREE.MeshStandardMaterial({ color: '#3a2114', roughness: 0.5 });
  const saddle = new THREE.MeshStandardMaterial({ color: '#4a2a17', roughness: 0.42 });
  const flap = saddle.clone();
  const [girth, bridle, reins] = [strap(), strap(), strap()];
  const geometries: THREE.BufferGeometry[] = [];
  const own = (g: THREE.BufferGeometry) => {
    geometries.push(g);
    return g;
  };
  const piping = new THREE.Color('#f3ecdc');
  const stitching = new THREE.Color('#2a160c');
  for (const [piece, material, edge] of [[CLOTH, cloth, piping], [GIRTH, girth, girth.color], [FLAP, flap, stitching], [BRIDLE, bridle, bridle.color]] as const) {
    wear(mesh, own(partOf(mesh.geometry, piece.near!)), cut(material, piece, edge), false);
  }
  for (const side of [1, -1]) wear(mesh, own(rein(mesh, side)), reins, false);
  // The seat: dipped in the middle, up at the pommel and cantle.
  const parts: [size: [number, number, number], at: [number, number, number], tilt: number][] = [
    [[0.25, 0.075, 0.42], [0, 1.525, -0.05], 0],
    [[0.2, 0.085, 0.13], [0, 1.555, 0.13], -0.35],
    [[0.29, 0.08, 0.13], [0, 1.56, -0.235], 0.5],
  ];
  for (const [size, at, tilt] of parts) {
    const o = new THREE.Mesh(own(soft(size)), saddle);
    o.position.set(...at);
    o.rotation.x = tilt;
    o.castShadow = true;
    fix(mesh, 'spine_2', o);
  }
  return {
    cloth,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      [cloth, saddle, flap, girth, bridle, reins].forEach((m) => m.dispose());
    },
  };
}

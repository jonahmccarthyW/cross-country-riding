// Shapes and cloth that outfits share.
import * as THREE from 'three';
import type { ArmourId } from '../../../shared/kit';
import { HAIR_COLOURS, type RiderChoice } from '../../../shared/riders';
import { HAIR, HAIR_BACK } from '../body';
import { loft } from '../lowpoly';
import type { RiderParts } from '../Rider';

/** Puts an outfit on a rider, and returns the materials made for it, to be disposed of. */
export type Outfit = (on: RiderParts, choice: RiderChoice, armour: ArmourId) => THREE.Material[];

export const GOLD = '#e0a83c';
export const LEATHER = '#6e4426';
export const DARK_LEATHER = '#43291a';

export const mix = (colour: string, to: string, by: number) => `#${new THREE.Color(colour).lerp(new THREE.Color(to), by).getHexString()}`;

/** A five-pointed star, `r` to its points, facing +z. */
export function starShape(r: number, thick: number): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5 + Math.PI / 2;
    const d = i % 2 ? r * 0.45 : r;
    if (i) s.lineTo(Math.cos(a) * d, Math.sin(a) * d);
    else s.moveTo(Math.cos(a) * d, Math.sin(a) * d);
  }
  return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false });
}

/** Their own hair, under whatever hat it is. */
export function hairOn({ add, head }: RiderParts, choice: RiderChoice): void {
  const hair = HAIR_COLOURS[choice.hair];
  add(head, hair, loft(HAIR_BACK));
  for (const lock of HAIR[choice.hairStyle].locks) add(head, hair, loft(lock, 2, 10));
}

/** A brim: a flat ring that dips and curls. `curl`: how far its sides turn up (m); `dip`: front and back turn down. */
export function brim(inner: number, outer: number, curl: number, dip: number): THREE.BufferGeometry {
  const ring = new THREE.RingGeometry(inner, outer, 36, 5).rotateX(-Math.PI / 2);
  const pos = ring.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    const out = ((r - inner) / (outer - inner)) ** 2;
    const side = (x / r) ** 2;
    pos.setY(i, out * (curl * side - dip * (1 - side)));
  }
  ring.computeVertexNormals();
  return ring;
}

/** Cloth with two sides to it, seen from above and below. */
export const twoSided = (colour: string) => new THREE.MeshStandardMaterial({ color: colour, roughness: 0.85, side: THREE.DoubleSide });

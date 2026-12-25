import * as THREE from 'three';
import { RIDER_COLOURS } from '../../../shared/riders';
import { THIGH } from '../body';
import { box, egg, loft, type Ring } from '../lowpoly';
import { brim, DARK_LEATHER, GOLD, hairOn, LEATHER, type Outfit, starShape, twoSided } from './sewing';

/** A wide hat, a bandana, a waistcoat with a star, and leather chaps. */
export const cowboy: Outfit = (on, choice) => {
  const { add, torso, head, hips, knees } = on;
  const accent = RIDER_COLOURS[choice.accent === 'white' ? 'red' : choice.accent];
  const felt = twoSided('#8a5f38');

  // Waistcoat, open down the front over the shirt.
  const half: Ring[] = [[-0.03, 0.168, 0.133], [0.1, 0.164, 0.131], [0.25, 0.18, 0.138], [0.36, 0.172, 0.13], [0.43, 0.132, 0.104], [0.445, 0.11, 0.09]];
  add(torso, LEATHER, loft(half, 2.4, 28, 2));
  add(torso, RIDER_COLOURS[choice.silks], loft([[-0.028, 0.036, 0.02, 0.116], [0.1, 0.03, 0.02, 0.114], [0.25, 0.042, 0.02, 0.122], [0.36, 0.058, 0.02, 0.113], [0.43, 0.062, 0.02, 0.088]], 3, 16, 2)); // the shirt between
  for (let i = 0; i < 4; i++) add(torso, '#f2f0ea', egg([0.013, 0.013, 0.008], 8), [0, 0.03 + i * 0.085, 0.137 + (i === 2 ? 0.006 : 0)]);
  add(torso, GOLD, starShape(0.03, 0.008), [0.095, 0.29, 0.118]).rotation.y = 0.45;
  // Belt and buckle.
  add(torso, DARK_LEATHER, loft([[-0.066, 0.17, 0.134], [-0.06, 0.178, 0.142], [-0.028, 0.178, 0.142], [-0.022, 0.17, 0.134]], 2.4, 24, 1));
  add(torso, GOLD, egg([0.07, 0.048, 0.024]), [0, -0.044, 0.14]);
  // Bandana: rolled round the neck, its point down in front.
  add(torso, accent, new THREE.TorusGeometry(0.083, 0.024, 8, 24).rotateX(Math.PI / 2 + 0.2).scale(1, 1, 0.95), [0, 0.482, 0.006]);
  add(torso, accent, new THREE.ConeGeometry(0.085, 0.13, 3).rotateX(Math.PI).scale(1, 1, 0.24), [0, 0.405, 0.115]).rotation.x = 0.35;
  add(torso, accent, egg([0.04, 0.05, 0.034], 10), [0.02, 0.482, -0.095]);

  // Chaps: over the thigh and shin, with a fringe down the outside.
  hips.forEach((hip, i) => {
    const s = i === 0 ? 1 : -1;
    add(hip, LEATHER, loft([[-0.03, 0.094, 0.1], [-0.16, 0.096, 0.104], [-0.3, 0.084, 0.092], [-THIGH + 0.01, 0.078, 0.088]], 2.1, 18, 2));
    add(knees[i], LEATHER, loft([[0.03, 0.074, 0.084], [-0.1, 0.078, 0.088], [-0.24, 0.076, 0.086], [-0.32, 0.084, 0.098]], 2.1, 18, 2));
    // Each lace hangs down, close to its neighbours, from a seam along the outside.
    const fringe = (on: THREE.Object3D, x: number, top: number, long: number) => {
      const laces = Math.round(long / 0.021);
      for (let k = 0; k < laces; k++) add(on, k % 2 ? LEATHER : DARK_LEATHER, box(0.007, 0.055, 0.016), [s * (x + 0.007), top - k * 0.021, -0.012 + (k % 3) * 0.006]).rotation.z = s * 0.28;
    };
    fringe(hip, 0.094, -0.07, 0.3);
    fringe(knees[i], 0.078, -0.03, 0.27);
  });

  hairOn(on, choice);
  // The hat: pinched crown, a band, sides of the brim curled up.
  const crown = loft([[0.135, 0.112, 0.13, -0.008], [0.2, 0.104, 0.122, -0.008], [0.262, 0.092, 0.112, -0.006], [0.285, 0.066, 0.09, -0.004], [0.29, 0.03, 0.05, -0.004]], 2.2, 28, 3);
  const pos = crown.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const top = THREE.MathUtils.smoothstep(y, 0.2, 0.28);
    pos.setX(i, x * (1 - 0.28 * top * THREE.MathUtils.smoothstep(z, 0, 0.09))); // pinched in front
    pos.setY(i, y - 0.03 * top * Math.exp(-((x / 0.03) ** 2))); // and creased along the top
  }
  crown.computeVertexNormals();
  add(head, felt, crown);
  add(head, felt, brim(0.1, 0.235, 0.075, 0.02), [0, 0.148, -0.004]).rotation.x = -0.06;
  add(head, DARK_LEATHER, loft([[0.15, 0.113, 0.131, -0.008], [0.154, 0.117, 0.135, -0.008], [0.176, 0.115, 0.132, -0.008], [0.18, 0.11, 0.128, -0.008]], 2.2, 28, 1));
  on.hands(DARK_LEATHER);
  return [felt];
};

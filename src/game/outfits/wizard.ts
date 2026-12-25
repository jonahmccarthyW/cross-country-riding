import * as THREE from 'three';
import { HAIR_COLOURS, RIDER_COLOURS, SKINS } from '../../../shared/riders';
import { SHIN, THIGH } from '../body';
import { edge, egg, loft } from '../lowpoly';
import { silksTexture } from '../Rider';
import { brim, GOLD, hairOn, mix, type Outfit, starShape, twoSided } from './sewing';

/** A robe with stars on it, wide sleeves, a cape, and a tall bent hat. Returns its own materials. */
export const wizard: Outfit = (on, choice) => {
  const { add, pivot, torso, head, elbows, hips, knees } = on;
  const main = RIDER_COLOURS[choice.silks];
  const accent = RIDER_COLOURS[choice.accent];
  const deep = mix(main, '#120c28', 0.45);
  const starry = silksTexture(main, accent, 'stars');
  const cloth = new THREE.MeshStandardMaterial({ map: starry, color: starry ? '#ffffff' : main, roughness: 0.8 });
  const cape = twoSided(deep);
  const hat = twoSided(mix(main, '#120c28', 0.25));

  add(torso, cloth, loft([[-0.06, 0.185, 0.15], [0.06, 0.172, 0.138], [0.2, 0.178, 0.14], [0.33, 0.18, 0.136], [0.42, 0.14, 0.11], [0.448, 0.1, 0.082]], 2.3, 28, 2));
  add(torso, GOLD, loft([[0.0, 0.178, 0.143], [0.012, 0.186, 0.151], [0.04, 0.184, 0.149], [0.052, 0.176, 0.141]], 2.3, 28, 1)); // belt
  add(torso, GOLD, egg([0.055, 0.05, 0.03]), [0, 0.026, 0.15]);
  // A stiff collar, higher behind.
  const collar = new THREE.CylinderGeometry(0.15, 0.09, 0.13, 24, 1, true, Math.PI * 0.32, Math.PI * 1.36);
  add(torso, cape, collar, [0, 0.505, -0.005]);

  // The cape hangs behind and spreads over the horse's back.
  const back = pivot(torso, [0, 0.462, -0.115]);
  const sheet = new THREE.PlaneGeometry(1, 1, 24, 14).translate(0, -0.5, 0);
  const pos = sheet.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const down = -pos.getY(i);
    const across = pos.getX(i);
    const x = across * (0.36 + 0.5 * down);
    const fold = 0.022 * Math.cos(across * 30) * Math.min(1, down * 1.6);
    // Down his back, then out over the horse's.
    pos.setXYZ(i, x, -0.6 * Math.sin(down * 1.25), -0.03 - 0.1 * down - 0.34 * down ** 2.6 - fold + across * across * 0.32);
  }
  sheet.computeVertexNormals();
  add(back, cape, sheet);

  // Skirts over each leg, so it can sit astride.
  for (const hip of hips) {
    add(hip, cloth, loft([[0.05, 0.1, 0.115], [-0.08, 0.112, 0.125], [-0.22, 0.118, 0.13], [-THIGH + 0.02, 0.13, 0.14]], 2.2, 20, 2));
  }
  for (const knee of knees) {
    add(knee, cloth, loft([[0.07, 0.115, 0.12], [0.02, 0.132, 0.142], [-0.12, 0.122, 0.142], [-SHIN + 0.09, 0.128, 0.165, -0.01]], 2.2, 22, 3));
    add(knee, GOLD, loft([[-SHIN + 0.082, 0.124, 0.161, -0.01], [-SHIN + 0.086, 0.134, 0.171, -0.01], [-SHIN + 0.108, 0.132, 0.168, -0.01], [-SHIN + 0.112, 0.122, 0.158, -0.01]], 2.2, 22, 1));
  }
  // Sleeves that open wide at the wrist.
  for (const el of elbows) {
    add(el, cape, new THREE.CylinderGeometry(0.052, 0.105, 0.21, 20, 1, true).scale(0.85, 1, 1.15), [0, -0.105, -0.012]);
    add(el, GOLD, edge(0.105, 0.85, 1.15, 0.007, 6, 22), [0, -0.21, -0.012]);
  }

  hairOn(on, choice);
  // The hat: a wide brim, a band with a buckle, and a cone that flops over behind.
  add(head, hat, brim(0.1, 0.25, -0.02, 0.035), [0, 0.165, -0.01]).rotation.x = -0.1;
  add(head, hat, loft([[0.15, 0.115, 0.128, -0.01], [0.24, 0.092, 0.1, -0.02], [0.33, 0.066, 0.07, -0.04], [0.41, 0.045, 0.047, -0.075], [0.47, 0.028, 0.03, -0.125], [0.495, 0.007, 0.008, -0.175]], 2, 24, 3));
  add(head, GOLD, loft([[0.168, 0.113, 0.126, -0.011], [0.174, 0.12, 0.133, -0.011], [0.202, 0.112, 0.124, -0.014], [0.208, 0.104, 0.115, -0.014]], 2, 24, 1));
  add(head, accent, starShape(0.034, 0.008), [0, 0.255, 0.078]).rotation.x = -0.22;
  add(head, GOLD, egg([0.032, 0.032, 0.032], 10), [0, 0.492, -0.18]);
  // Older heads have the beard for it.
  if (choice.hair === 'grey') add(head, HAIR_COLOURS.grey, loft([[0.035, 0.06, 0.03, 0.065], [-0.03, 0.058, 0.034, 0.07], [-0.12, 0.042, 0.026, 0.075], [-0.2, 0.012, 0.01, 0.07]], 2, 14, 2));
  on.hands(SKINS[choice.skin]);
  return [cloth, cape, hat];
};

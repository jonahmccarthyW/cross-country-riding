// The shapes people are made of, shared by the riders and the crowd. Each hangs from its joint: the hips,
// the bottom of the back, the shoulder, the elbow, the top of the leg, the knee and the ankle.
import * as THREE from 'three';
import type { RiderChoice } from '../../shared/riders';
import { egg, loft, type Ring } from './lowpoly';

export const BREECHES: Ring[] = [[-0.075, 0.03, 0.045], [-0.05, 0.1, 0.084], [0.0, 0.15, 0.11], [0.045, 0.148, 0.114], [0.09, 0.126, 0.096]];
export const BELT: Ring[] = [[0.052, 0.14, 0.104], [0.056, 0.152, 0.117], [0.08, 0.144, 0.11], [0.084, 0.13, 0.096]];
/** Waist, chest and sloping shoulders, up to the neck. */
export const SHIRT: Ring[] = [[-0.05, 0.128, 0.098], [0.02, 0.138, 0.104], [0.1, 0.136, 0.101], [0.22, 0.158, 0.111, 0.004], [0.33, 0.182, 0.118, 0.004], [0.385, 0.188, 0.102], [0.418, 0.165, 0.088], [0.45, 0.115, 0.076], [0.48, 0.074, 0.068], [0.5, 0.058, 0.058]];
/** `s`: 1 for the left, −1 for the right. */
export const ARM = (s: number): Ring[] => [[-0.004, 0.02, 0.026, 0, -s * 0.062], [-0.018, 0.043, 0.047, 0, -s * 0.043], [-0.045, 0.056, 0.058, 0, -s * 0.024], [-0.095, 0.055, 0.059, 0, -s * 0.009], [-0.16, 0.05, 0.053], [-0.25, 0.046, 0.049], [-0.295, 0.036, 0.038], [-0.31, 0.012, 0.014]];
export const FOREARM: Ring[] = [[0.035, 0.014, 0.016], [0.018, 0.04, 0.043], [-0.04, 0.047, 0.049], [-0.12, 0.041, 0.043], [-0.19, 0.035, 0.036], [-0.205, 0.028, 0.029]];
/** Hip to knee, and knee to ankle (m, medium height). */
export const THIGH = 0.42;
export const SHIN = 0.41;

export const THIGH_SHAPE: Ring[] = [[0.07, 0.03, 0.04], [0.045, 0.066, 0.084], [-0.03, 0.084, 0.1], [-0.13, 0.081, 0.092], [-0.25, 0.068, 0.075], [-0.35, 0.057, 0.064], [-0.42, 0.055, 0.062, 0.003], [-0.46, 0.042, 0.048], [-0.475, 0.014, 0.018]];
/** The lower leg in a long boot. */
export const SHIN_SHAPE: Ring[] = [[0.02, 0.05, 0.056], [-0.05, 0.057, 0.063, -0.003], [-0.13, 0.059, 0.067, -0.009], [-0.22, 0.05, 0.057, -0.007], [-0.3, 0.04, 0.045], [-0.335, 0.041, 0.047, 0.001], [-0.35, 0.037, 0.043, 0.002], [-0.366, 0.041, 0.048, 0.003], [-0.41, 0.036, 0.048, 0.004], [-0.43, 0.034, 0.046, 0.004]];
/** Heel to toe (it stands on end: turn it a quarter about x). */
export const FOOT: Ring[] = [[-0.058, 0.014, 0.016], [-0.045, 0.034, 0.032], [0.01, 0.037, 0.04], [0.07, 0.043, 0.034, 0.006], [0.12, 0.043, 0.027, 0.013], [0.155, 0.034, 0.021, 0.018], [0.172, 0.012, 0.01, 0.02]];
export const HEAD: Ring[] = [[-0.014, 0.014, 0.014, 0.058], [-0.004, 0.033, 0.03, 0.052], [0.018, 0.051, 0.054, 0.034], [0.045, 0.063, 0.073, 0.018], [0.075, 0.071, 0.086, 0.008], [0.11, 0.076, 0.093, 0.002], [0.15, 0.079, 0.098, -0.004], [0.185, 0.071, 0.088, -0.008], [0.212, 0.048, 0.06, -0.008], [0.224, 0.014, 0.018, -0.008]];

/** Hair on the back of the head. */
export const HAIR_BACK: Ring[] = [[0.15, 0.084, 0.07, -0.038], [0.1, 0.086, 0.072, -0.04], [0.05, 0.072, 0.056, -0.044], [0.018, 0.045, 0.03, -0.05]];
/** Below the hat: the hair that hangs, for each style (tied where there's a tie). */
export const HAIR: Record<RiderChoice['hairStyle'], { locks: Ring[][]; tie?: [y: number, z: number, size: number] }> = {
  short: { locks: [] },
  // Three hanks, not quite together.
  ponytail: {
    locks: [[0, -0.19, 1], [-0.014, -0.15, 0.8], [0.013, -0.165, 0.8]].map(([x, end, thick]) => [[0.078, 0.01, 0.01, -0.1, x * 0.3], [0.058, 0.023 * thick, 0.024 * thick, -0.128, x * 0.5], [-0.01, 0.027 * thick, 0.03 * thick, -0.152, x], [-0.08, 0.024 * thick, 0.026 * thick, -0.158, x * 1.3], [end + 0.03, 0.013 * thick, 0.014 * thick, -0.15, x * 1.1], [end, 0.003, 0.003, -0.138, x * 0.8]]),
    tie: [0.066, -0.112, 0.022],
  },
  plait: { locks: [0, 1, 2, 3, 4, 5].map((i) => [[0.05 - i * 0.045, 0.006, 0.006, -0.112], [0.03 - i * 0.045, 0.029 - i * 0.0025, 0.024, -0.118, i % 2 ? 0.007 : -0.007], [-0.012 - i * 0.045, 0.006, 0.006, -0.112]]), tie: [-0.24, -0.112, 0.012] },
  bun: { locks: [[[0.12, 0.012, 0.01, -0.125], [0.1, 0.045, 0.036, -0.135], [0.06, 0.055, 0.044, -0.138], [0.02, 0.042, 0.034, -0.13], [0.0, 0.012, 0.01, -0.12]]] },
  long: { locks: [[[0.11, 0.08, 0.05, -0.055], [0.02, 0.09, 0.048, -0.075], [-0.08, 0.088, 0.036, -0.095], [-0.16, 0.07, 0.024, -0.105], [-0.2, 0.03, 0.01, -0.105]]] },
};

/** A face and the head it's on, chin at the bottom. */
export function face(skin: string, hair: string): { colour: string; geo: THREE.BufferGeometry }[] {
  const mix = (colour: string, to: string, by: number) => `#${new THREE.Color(colour).lerp(new THREE.Color(to), by).getHexString()}`;
  const out: { colour: string; geo: THREE.BufferGeometry }[] = [];
  const put = (colour: string, geo: THREE.BufferGeometry, x: number, y: number, z: number) => void out.push({ colour, geo: geo.translate(x, y, z) });
  put(skin, loft(HEAD, 2.1, 20), 0, 0, 0);
  put(skin, loft([[0.132, 0.007, 0.01, 0.09], [0.1, 0.0095, 0.013, 0.098], [0.082, 0.0145, 0.016, 0.104], [0.07, 0.013, 0.01, 0.099]], 2, 10), 0, 0, 0); // nose
  const lips = mix(skin, '#9c3f3a', 0.4);
  put(lips, egg([0.042, 0.008, 0.014], 8), 0, 0.0425, 0.0875);
  put(lips, egg([0.034, 0.01, 0.015], 8), 0, 0.0345, 0.0855);
  for (const s of [-1, 1]) {
    put('#ece7dd', egg([0.028, 0.0145, 0.016], 10), s * 0.032, 0.1125, 0.0845);
    put('#2f2118', egg([0.0145, 0.0145, 0.01], 8), s * 0.0315, 0.1125, 0.0895);
    put(mix(skin, '#1c0f0a', 0.45), egg([0.032, 0.0065, 0.018], 8).rotateZ(-s * 0.08), s * 0.0325, 0.1195, 0.0855); // eyelid
    put(mix(hair, '#1c0f0a', 0.3), egg([0.034, 0.0065, 0.013], 8).rotateZ(-s * 0.12), s * 0.034, 0.133, 0.0885); // eyebrow
    put(skin, egg([0.018, 0.044, 0.03], 8).rotateY(s * 0.35), s * 0.076, 0.1, -0.004); // ear
  }
  return out;
}

/** 0 below 0, 1 above 1, a smooth S between. */
export function smoothstep(t: number): number {
  const c = Math.min(1, Math.max(0, t));
  return c * c * (3 - 2 * c);
}

/** Angle into −π..π. */
export function wrapAngle(a: number): number {
  return a - Math.PI * 2 * Math.round(a / (Math.PI * 2));
}

/** A horse's body is three circles, their middles this far along its heading (m). */
export const BODY_POINTS = [-0.8, 0, 0.8];

// What a prop is (trees, rocks, bushes, people...): its size and how the horse feels it.
// One file per kind of prop in this folder; index.ts lists them all.

export interface PropDef {
  id: string;
  /** Collision radius at scale 1 (m). */
  radius: number;
  /** Height at scale 1 (m): a horse jumping higher than this above the ground passes over. */
  height: number;
  /** Solid props stop the horse. Soft ones let it through (see maxSpeed, slippery). */
  solid: boolean;
  /** Soft props: the horse can't go faster than this while in one (m/s). */
  maxSpeed?: number;
  /** Soft props: ice. Turning is weaker and the pace can't be changed. */
  slippery?: boolean;
}

/** One placed prop. Look-only details (colour) come from `shade`. */
export interface Prop {
  type: string;
  x: number;
  /** Ground height at the prop. */
  y: number;
  z: number;
  /** Size multiplier. */
  s: number;
  /** Turn about the vertical (radians). */
  rot: number;
  /** Collision radius (radius × s). */
  r: number;
  /** −1..1: a little lighter or darker, for variety. */
  shade: number;
}

import type { Obstacle } from '../../course';
import { smoothstep } from '../../math';
import type { ObstacleDef } from './types';

/** Ramp up to a drop fence: rises DROP_HEIGHT over DROP_RAMP metres before the log. */
export const DROP_RAMP = 18;
export const DROP_HEIGHT = 1.2;
/** The ramp has sloped sides this wide outside the flags. */
export const DROP_SIDE = 3;

/**
 * Height of a drop fence's run-up above its base at (dx from centre, z). Rises along the ramp to
 * DROP_HEIGHT at the log; the sides slope away over DROP_SIDE. Zero outside. Shared by the sim and
 * the 3D model.
 */
export function dropMoundHeight(o: Obstacle, dx: number, z: number): number {
  if (z < o.z - DROP_RAMP || z > o.z + o.depth) return 0;
  const along = z >= o.z ? 1 : smoothstep((z - (o.z - DROP_RAMP)) / DROP_RAMP);
  const side = 1 - smoothstep((Math.abs(dx) - o.width / 2) / DROP_SIDE);
  return DROP_HEIGHT * along * side;
}

/** Up a long ramp, over a log at the top, and down a big drop. */
export const drop: ObstacleDef = {
  type: 'drop',
  depth: 0.5,
  height: 0.45,
  kinds: ['xc'],
  runUp: DROP_RAMP,
  padSpread: DROP_SIDE,
  groundSpread: DROP_SIDE,
  solid: (o) => ({ z0: o.z, z1: o.z + o.depth, top: o.base + DROP_HEIGHT + o.height }),
  ground: (o, dx, z) => {
    const h = dropMoundHeight(o, dx, z);
    return h > 0 ? o.base + h : null;
  },
};

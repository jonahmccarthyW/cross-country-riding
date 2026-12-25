// Wind up the gate: hit the winch on each side of it till both are up.
import { BARRIER } from '../../../shared/coop.ts';
import type { MakeGoal } from './types.ts';

const AT = { x: 18, z: BARRIER - 14 };

export const gate: MakeGoal = (f) => {
  const winches = [-1, 1].map((s) => f.spawn('winch', s * AT.x, AT.z)!);
  return {
    step(dt) {
      f.keep('wolf', f.riders.length, 6, dt);
      if (winches.every((w) => w.mode === 'dead')) f.done();
    },
    score: () => ({ part: winches.reduce((s, w) => s + (1 - Math.max(0, w.health) / w.most) / winches.length, 0) }),
  };
};

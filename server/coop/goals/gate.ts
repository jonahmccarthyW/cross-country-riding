// Wind up the gate: hit the winch on each side of it. Left alone they slip, and both have to be up together.
import { BARRIER } from '../../../shared/coop.ts';
import { together } from './together.ts';
import type { MakeGoal } from './types.ts';

const AT = { x: 18, z: BARRIER - 14 };
const WAITS = 6; // s one stays up for the other
const SLIPS = 1 / 22; // of it lost a second...
const SLIPS_AFTER = 2.5; // ...this long (s) after the last hit

export const gate: MakeGoal = (f) => {
  const winches = [-1, 1].map((s) => f.spawn('winch', s * AT.x, AT.z)!);
  return {
    step(dt) {
      f.keep('wolf', 1 + f.riders.length, 3.2, dt);
      for (const w of winches) if (w.mode !== 'dead' && f.time - w.lastAt > SLIPS_AFTER) w.health = Math.min(w.most, w.health + w.most * SLIPS * dt);
      if (together(f, 'winch', WAITS)) f.done();
    },
    score: () => ({ part: winches.reduce((s, w) => s + (1 - Math.max(0, w.health) / w.most) / winches.length, 0) }),
  };
};

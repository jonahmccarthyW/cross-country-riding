// Haul the gate up: someone has to hold the rope, and the wolves know it.
import { GATE_POST, GRAB_REACH, ROPE } from '../../../shared/coop.ts';
import { away, clamp, LAG_REACH } from '../fight.ts';
import type { MakeGoal } from './types.ts';

const HOLD_FOR = 26; // s of holding it takes
const SLIP = 1 / 80; // of it lost a second with nobody holding

export const gate: MakeGoal = (f) => {
  let up = 0;
  const held = () => f.riders.some((r) => r.state === ROPE);
  return {
    step(dt) {
      f.keep('wolf', 1 + f.riders.length, 3.5, dt);
      up = clamp(up + (held() ? dt / HOLD_FOR : -dt * SLIP), 0, 1);
      if (up === 1) f.done();
    },
    grab(r) {
      if (!held() && away(r, GATE_POST) <= GRAB_REACH + LAG_REACH) f.take(r, ROPE);
    },
    score: () => ({ part: up }),
  };
};

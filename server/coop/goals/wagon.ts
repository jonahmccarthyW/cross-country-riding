// Pull the wagon to the end before the crocodiles break it.
import { BARRIER, GRAB_REACH, PULL, WAGON_START } from '../../../shared/coop.ts';
import { away, LAG_REACH } from '../fight.ts';
import { tow } from './tow.ts';
import type { MakeGoal } from './types.ts';

export const wagon: MakeGoal = (f) => {
  const w = { x: 0, z: WAGON_START, heading: 0, health: 1 };
  f.wards = [w];
  const puller = () => f.riders.find((r) => r.state === PULL);
  return {
    lost: () => w.health <= 0 && 'The crocodiles broke the wagon.',
    step(dt) {
      f.keep('crocodile', 1 + f.riders.length, 4, dt);
      const r = puller();
      if (r) tow(f, r, w, dt);
      if (w.z > BARRIER - 14) f.done();
    },
    grab(r) {
      if (!puller() && away(r, w) <= GRAB_REACH + LAG_REACH) f.take(r, PULL);
    },
    score: () => ({ part: Math.max(0, w.health) }),
  };
};

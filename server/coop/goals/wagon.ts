// Pull the wagon to the end before the crocodiles break it.
import { BARRIER, GRAB_REACH, PULL, WAGON_START } from '../../../shared/coop.ts';
import { away, LAG_REACH } from '../fight.ts';
import type { MakeGoal } from './types.ts';

const HEALTH = 100;
const ROPE_LONG = 6; // m
const SNAPS = 20; // m: too far off to be pulling it
const SPEED = 5; // m/s at most

export const wagon: MakeGoal = (f) => {
  const w = (f.ward = { x: 0, z: WAGON_START, heading: 0, health: HEALTH });
  const puller = () => f.riders.find((r) => r.state === PULL);
  return {
    broken: 'The crocodiles broke the wagon.',
    step(dt) {
      f.keep('crocodile', 1 + f.riders.length, 4, dt);
      const r = puller();
      if (r) {
        const d = away(r, w);
        if (d > SNAPS) f.letGo(r);
        else if (d > ROPE_LONG) {
          const go = Math.min(d - ROPE_LONG, SPEED * dt) / d;
          w.x += (r.x - w.x) * go;
          w.z += (r.z - w.z) * go;
          w.heading = Math.atan2(r.x - w.x, r.z - w.z);
        }
      }
      if (w.z > BARRIER - 14) f.done();
    },
    grab(r) {
      if (!puller() && away(r, w) <= GRAB_REACH + LAG_REACH) f.take(r, PULL);
    },
    score: () => ({ part: Math.max(0, w.health / HEALTH) }),
  };
};

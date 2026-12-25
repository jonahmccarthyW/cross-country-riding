// Beat the Great Bear. It calls wolves at two thirds of its health, and at one third.
import { BARRIER } from '../../../shared/coop.ts';
import type { MakeGoal } from './types.ts';

const CALLS = 2;

export const boss: MakeGoal = (f) => {
  let here = false;
  let called = 0;
  let part = 1;
  return {
    step() {
      if (!here) here = f.spawn('bear', 0, BARRIER - 40) !== null;
      const bear = f.alive('bear')[0];
      if (!bear) return f.done();
      part = Math.max(0, bear.health / bear.most);
      if (called < CALLS && part < (CALLS - called) / (CALLS + 1)) {
        called++;
        for (let i = 0; i <= f.riders.length; i++) f.spawn('wolf');
      }
    },
    score: () => ({ part }),
  };
};

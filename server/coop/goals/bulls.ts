// Beat the bulls, each of them held by one rider while the others hit it.
import { GRAB_REACH } from '../../../shared/coop.ts';
import { away, LAG_REACH } from '../fight.ts';
import type { MakeGoal } from './types.ts';

export const bulls: MakeGoal = (f) => {
  let of = 0;
  let toCome = 0;
  const left = () => toCome + f.alive('bull').length;
  return {
    step(dt) {
      // One each and one more, as riders come and go.
      const more = f.riders.length + 1 - of;
      toCome = Math.max(0, toCome + more);
      of += more;
      if (toCome > 0 && f.keep('bull', Math.ceil(f.riders.length / 2), 2, dt)) toCome--;
      if (left() === 0) f.done();
    },
    grab(r) {
      const near = f.alive('bull').filter((m) => m.mode !== 'held').sort((a, b) => away(a, r) - away(b, r))[0];
      if (near && away(near, r) <= GRAB_REACH + LAG_REACH) f.rope(r, near);
    },
    score: () => ({ part: 0, n: left(), of: Math.max(of, left()) }),
  };
};

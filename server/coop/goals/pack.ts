// Beat every wave of wolves.
import type { MakeGoal } from './types.ts';

const WAVES = 3;

export const pack: MakeGoal = (f) => {
  let wave = 0;
  let toCome = 0;
  return {
    step(dt) {
      if (toCome > 0) {
        if (f.keep('wolf', 16, 0.5, dt)) toCome--;
      } else if (f.alive('wolf').length === 0) {
        if (wave === WAVES) return f.done();
        wave++;
        toCome = 1 + wave + f.riders.length * (wave === WAVES ? 2 : 1);
      }
    },
    score: () => ({ part: 0, n: wave, of: WAVES }),
  };
};

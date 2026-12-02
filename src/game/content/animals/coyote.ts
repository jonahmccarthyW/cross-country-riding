import { lie, quadruped } from './quadruped';
import type { AnimalLook } from './types';

const LEG = 0.4;

export const coyote: AnimalLook = {
  stride: 1.4,
  build: () =>
    quadruped({
      body: [0.28, 0.3, 0.85],
      legLength: LEG,
      legThick: 0.08,
      head: [0.22, 0.22, 0.26],
      snout: [0.11, 0.1, 0.2],
      ears: [0.07, 0.13, 0.04],
      tail: [0.09, 0.09, 0.4],
      headUp: 0.1,
      colour: '#b4936a',
      light: '#e3d2b4',
      dark: '#7d6346',
    }),
  pose(model, a) {
    if (a.mode === 'idle' && a.speed < 0.2) lie(model, LEG, 1);
  },
};

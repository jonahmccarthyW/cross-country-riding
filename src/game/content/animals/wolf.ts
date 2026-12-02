import { lie, quadruped } from './quadruped';
import type { AnimalLook } from './types';

const LEG = 0.45;

export const wolf: AnimalLook = {
  stride: 1.6,
  build: () =>
    quadruped({
      body: [0.32, 0.36, 1.0],
      legLength: LEG,
      legThick: 0.1,
      head: [0.26, 0.26, 0.3],
      snout: [0.14, 0.12, 0.2],
      ears: [0.07, 0.12, 0.05],
      tail: [0.1, 0.1, 0.45],
      headUp: 0.12,
      colour: '#7d7a74',
      light: '#c9c3b6',
      dark: '#55524d',
    }),
  pose(model, a) {
    // Idle wolves lie in the grass; resting ones trot home.
    if (a.mode === 'idle' && a.speed < 0.2) lie(model, LEG, 1);
  },
};

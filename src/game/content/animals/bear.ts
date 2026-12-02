import { quadruped } from './quadruped';
import type { AnimalLook } from './types';

export const bear: AnimalLook = {
  stride: 2.2,
  build: () =>
    quadruped({
      body: [0.95, 0.95, 1.8],
      legLength: 0.6,
      legThick: 0.26,
      head: [0.55, 0.5, 0.5],
      snout: [0.26, 0.22, 0.25],
      ears: [0.14, 0.14, 0.08],
      tail: [0.14, 0.14, 0.12],
      headUp: 0.05,
      colour: '#5a3c22',
      light: '#8a6a48',
      dark: '#3e2914',
    }),
  pose(model, a, t) {
    // Rears up on its hind legs before it charges; sways its head while it stands.
    if (a.mode === 'rear') model.rotation.x = -1.0;
    const neck = model.getObjectByName('neck');
    if (neck) neck.rotation.y = a.mode === 'idle' ? Math.sin(t * 0.8 + a.id) * 0.3 : 0;
  },
};

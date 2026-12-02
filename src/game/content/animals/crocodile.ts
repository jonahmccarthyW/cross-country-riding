import * as THREE from 'three';
import { quadruped } from './quadruped';
import type { AnimalLook } from './types';

export const crocodile: AnimalLook = {
  stride: 0.9,
  lift: 0.12,
  build: () => {
    const g = quadruped({
      body: [0.6, 0.3, 2.2],
      legLength: 0.14,
      legThick: 0.12,
      head: [0.42, 0.2, 0.55],
      snout: [0.3, 0.12, 0.6],
      tail: [0.3, 0.2, 1.5],
      headUp: -0.1,
      colour: '#4f6a3a',
      light: '#a7a774',
      dark: '#3b5129',
    });
    const tail = g.getObjectByName('tail');
    if (tail) tail.rotation.x = 0.05;
    // Eyes that show above the water.
    for (const s of [-1, 1]) {
      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.08), new THREE.MeshLambertMaterial({ color: '#d8c64a' }));
      eye.position.set(s * 0.14, 0.12, 0.3);
      g.getObjectByName('neck')?.add(eye);
    }
    return g;
  },
  pose(model, a) {
    const neck = model.getObjectByName('neck');
    // Hidden low in the water; jaws up when it goes for you.
    if (a.mode === 'idle' || a.mode === 'back') model.position.y -= 0.2;
    if (neck) neck.rotation.x = a.mode === 'windup' || a.mode === 'lunge' ? -0.45 : 0;
  },
};

import * as THREE from 'three';
import { quadruped } from './quadruped';
import type { AnimalLook } from './types';

export const deer: AnimalLook = {
  stride: 1.9,
  build: () => {
    const g = quadruped({
      body: [0.34, 0.42, 1.05],
      legLength: 0.75,
      legThick: 0.07,
      head: [0.2, 0.22, 0.32],
      snout: [0.1, 0.1, 0.12],
      ears: [0.06, 0.16, 0.04],
      tail: [0.1, 0.12, 0.08],
      headUp: 0.45,
      colour: '#9a6b3f',
      light: '#e9dcc5',
      dark: '#6e4a2a',
    });
    // Antlers
    const neck = g.getObjectByName('neck');
    for (const s of [-1, 1]) {
      const antler = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.3, 0.03), new THREE.MeshLambertMaterial({ color: '#e0d3b8' }));
      antler.position.set(s * 0.07, 0.75, 0.1);
      antler.rotation.z = s * -0.4;
      neck?.add(antler);
    }
    return g;
  },
  pose(model, a, t) {
    // Grazing: head down now and then.
    const neck = model.getObjectByName('neck');
    if (neck) neck.rotation.x = a.mode === 'idle' && a.speed < 0.2 ? 0.6 + Math.sin(t * 0.7 + a.id * 2) * 0.5 : 0;
  },
};

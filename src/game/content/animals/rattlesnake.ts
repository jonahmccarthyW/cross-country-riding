import * as THREE from 'three';
import type { AnimalLook } from './types';

const mat = (color: string) => new THREE.MeshLambertMaterial({ color, flatShading: true });

export const rattlesnake: AnimalLook = {
  stride: 1,
  build: () => {
    const g = new THREE.Group();
    // Coiled body: two stacked rings.
    for (const [r, y] of [
      [0.28, 0.06],
      [0.19, 0.16],
    ] as const) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.06, 5, 12), mat('#9c7b4a'));
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      ring.castShadow = true;
      g.add(ring);
    }
    // Head on a neck that rises to strike.
    const neck = new THREE.Group();
    neck.name = 'neck';
    neck.position.set(0, 0.2, 0.05);
    const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 0.3, 5), mat('#9c7b4a'));
    stalk.position.y = 0.15;
    neck.add(stalk);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.07, 0.16), mat('#6e5532'));
    head.position.set(0, 0.32, 0.05);
    neck.add(head);
    g.add(neck);
    const rattle = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.16, 5), mat('#d9c9a0'));
    rattle.name = 'rattle';
    rattle.position.set(0.28, 0.12, -0.05);
    g.add(rattle);
    return g;
  },
  pose(model, a, t) {
    const neck = model.getObjectByName('neck');
    if (neck) neck.rotation.x = a.mode === 'struck' ? 0.6 : Math.sin(t * 2 + a.id) * 0.1;
    const rattle = model.getObjectByName('rattle');
    if (rattle) rattle.rotation.z = Math.sin(t * 60) * 0.3;
  },
};

// Draws the race's animals (race.animals), moving with the sim. Each kind's model is built once and
// cloned; legs swing with speed.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { groundY } from '../sim/course';
import type { RaceState } from '../sim/race';
import { ANIMAL_LOOKS } from './content/animals';
import type { QualitySettings } from './quality';

interface Drawn {
  race: RaceState;
  models: (THREE.Group | null)[];
  legs: THREE.Object3D[][];
  phase: number[];
}

/** Only animals this close to the camera are drawn. */
const DRAW_RANGE = 160;

export function Animals({ raceRef, quality }: { raceRef: RefObject<RaceState>; quality: QualitySettings }) {
  const group = useRef<THREE.Group>(null);
  const drawn = useRef<Drawn | null>(null);
  const templates = useMemo(() => new Map<string, THREE.Group>(), []);

  useFrame(({ camera }, delta) => {
    const race = raceRef.current;
    const g = group.current;
    if (!g) return;
    let d = drawn.current;
    if (!d || d.race !== race) {
      g.clear();
      d = { race, models: [], legs: [], phase: [] };
      for (const a of race.animals) {
        const look = ANIMAL_LOOKS[a.type];
        if (!look) {
          d.models.push(null);
          d.legs.push([]);
          d.phase.push(0);
          continue;
        }
        let t = templates.get(a.type);
        if (!t) {
          t = look.build();
          t.traverse((o) => {
            if (o instanceof THREE.Mesh) o.castShadow = quality.shadows;
          });
          templates.set(a.type, t);
        }
        const m = t.clone(true);
        m.rotation.order = 'YXZ'; // pitch (rearing) about its own sideways axis
        g.add(m);
        d.models.push(m);
        d.legs.push([0, 1, 2, 3].map((i) => m.getObjectByName(`leg${i}`)).filter((l): l is THREE.Object3D => !!l));
        d.phase.push(a.id * 1.7);
      }
      drawn.current = d;
    }
    const dt = Math.min(delta, 0.1);
    race.animals.forEach((a, i) => {
      const m = d.models[i];
      if (!m) return;
      const far = Math.abs(a.z - camera.position.z) > DRAW_RANGE;
      m.visible = !far;
      if (far) return;
      const look = ANIMAL_LOOKS[a.type];
      m.position.set(a.x, groundY(race.course, a.x, a.z) + (look.lift ?? 0), a.z);
      m.rotation.set(0, a.heading, 0);
      d.phase[i] += ((a.speed * dt) / look.stride) * Math.PI * 2;
      const swing = Math.min(1, a.speed / 3) * 0.7;
      d.legs[i].forEach((leg, k) => {
        // Front and back pairs out of step, like a gallop.
        leg.rotation.x = Math.sin(d.phase[i] + (k % 2) * Math.PI + (k >= 2 ? 0.8 : 0)) * swing;
      });
      look.pose?.(m, a, race.time);
    });
  });

  return <group ref={group} />;
}

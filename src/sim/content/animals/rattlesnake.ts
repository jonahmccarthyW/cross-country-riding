// Rattlesnakes lie coiled on or by the lane in the desert. It rattles when you're near; pass too close and the horse rears up and
// stops for a moment. They never throw you.
import { centerX } from '../../course';
import { nearFence } from '../../props';
import { range } from '../../rng';
import { distToBody } from './behaviour';
import type { AnimalDef, SpawnSpot } from './types';

const STRIKE = 2.5;
/** It rattles a warning from this far (m). */
const RATTLE = 13;

export const rattlesnake: AnimalDef = {
  id: 'rattlesnake',
  tough: true,
  radius: 0.3,
  solid: false,
  spawn(course, rng, perKm) {
    const out: SpawnSpot[] = [];
    const n = Math.round((perKm * course.length) / 1000);
    for (let k = 0; k < n; k++) {
      const z = range(rng, 150, course.length - 110);
      const x = centerX(course, z) + range(rng, -4, 4);
      if (nearFence(course, x, z, 10)) continue;
      out.push({ x, z, heading: range(rng, -Math.PI, Math.PI), group: k });
    }
    return out;
  },
  calm() {}, // stays where it is; one that has struck stays done
  comesRound: (a) => void (a.mode = 'struck'), // no more trouble
  update(a, w) {
    const me = w.horses[0];
    if (a.mode === 'idle' && !me.down && distToBody(a, me) < RATTLE) {
      a.mode = 'rattle';
      w.alert('RATTLESNAKE AHEAD!');
    }
    if (a.mode === 'rattle' && !me.down && distToBody(a, me) < STRIKE) {
      a.mode = 'struck'; // once each
      w.rear('SNAKE');
      w.alert('SNAKE!');
    }
  },
};

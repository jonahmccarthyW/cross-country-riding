// Keep the houses from burning: raiders come for all of them at once, in waves.
import { FIGHT_FROM } from '../../../shared/coop.ts';
import type { MakeGoal } from './types.ts';

const HOUSES = [{ x: -15, z: FIGHT_FROM + 40 }, { x: 14, z: FIGHT_FROM + 110 }, { x: -14, z: FIGHT_FROM + 180 }];
const WAVES = 3;
const LOSE = 2; // houses

export const raid: MakeGoal = (f) => {
  f.wards = HOUSES.map((h) => ({ ...h, heading: h.x > 0 ? -Math.PI / 2 : Math.PI / 2, health: 1 }));
  let wave = 0;
  let toCome = 0;
  const standing = () => f.wards.filter((w) => w.health > 0);
  return {
    lost: () => HOUSES.length - standing().length >= LOSE && 'Two houses burnt down.',
    step(dt) {
      if (wave > 1) f.keep('soldier', Math.ceil(f.riders.length / 2), 5, dt);
      if (toCome > 0) {
        // Every house in turn, from its own side of the field.
        const prey = toCome % HOUSES.length;
        const house = f.wards[prey];
        const m = f.spawn('raider', Math.sign(house.x) * 24, house.z + (f.random() - 0.5) * 40);
        if (!m) return;
        m.prey = prey;
        toCome--;
      } else if (f.alive('raider').length === 0) {
        if (wave === WAVES) return f.done();
        wave++;
        toCome = Math.min(14, 1 + wave + f.riders.length);
      }
    },
    score: () => ({ part: f.wards.reduce((s, w) => s + w.health, 0) / HOUSES.length, n: wave, of: WAVES }),
  };
};

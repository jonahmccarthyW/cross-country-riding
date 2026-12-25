// Get the ram to the gate and through it. It rolls while a rider is by it and nobody with a shield is in its way.
import { BARRIER, WAGON_START } from '../../../shared/coop.ts';
import { away } from '../fight.ts';
import type { MakeGoal } from './types.ts';

const NEAR = 10; // m
const IN_THE_WAY = 8; // m
const ROLLS = 3.4; // m/s with one rider by it...
const EACH = 0.5; // ...and this much more with each other, up to three
const GATE = BARRIER - 7;
const BLOWS = 3;
const SWINGS = 2.6; // s a blow
const ROLLING = 0.8; // of the job; the rest is breaking the gate

export const ram: MakeGoal = (f) => {
  const w = { x: 0, z: WAGON_START, heading: 0, health: 1 };
  f.wards = [w];
  let blows = 0;
  let swing = 0;
  let archers = 0;
  let shields = 0;
  return {
    lost: () => w.health <= 0 && 'They burnt the ram.',
    step(dt) {
      f.keep('raider', 1 + Math.ceil(f.riders.length / 2), 4, dt);
      archers -= dt;
      if (archers <= 0 && f.alive('archer').length < 2 + Math.floor(f.riders.length / 3)) {
        archers = 7;
        // Up ahead, on one side and then the other.
        const m = f.spawn('archer', (f.random() < 0.5 ? -1 : 1) * 19, Math.min(w.z + 25 + f.random() * 25, BARRIER - 8));
        if (m) m.prey = 0;
      }
      shields -= dt;
      const guards = f.alive('shieldman');
      if (shields <= 0 && guards.length < Math.ceil(f.riders.length / 2)) {
        shields = 11;
        f.spawn('shieldman', (f.random() - 0.5) * 6, Math.min(w.z + 40, BARRIER - 6));
      }
      // They stand in its road.
      guards.forEach((m, i) => {
        m.homeX = (i - (guards.length - 1) / 2) * 3;
        m.homeZ = Math.min(w.z + 7, BARRIER - 3);
      });
      const by = f.standing().filter((r) => away(r, w) < NEAR).length;
      if (!by || guards.some((m) => away(m, w) < IN_THE_WAY)) return;
      if (w.z < GATE) {
        w.z += (ROLLS + EACH * Math.min(3, by - 1)) * dt;
        return;
      }
      swing += dt;
      if (swing < SWINGS) return;
      swing = 0;
      if (++blows === BLOWS) f.done();
    },
    score: () => ({ part: Math.min(1, (w.z - WAGON_START) / (GATE - WAGON_START)) * ROLLING + (blows / BLOWS) * (1 - ROLLING), n: w.z < GATE ? 0 : BLOWS - blows, of: BLOWS }),
  };
};

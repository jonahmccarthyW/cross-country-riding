// The Two Champions chase whoever hit them last. Near each other nothing can hurt them (goals/champions.ts).
import { joust } from './joust.ts';
import type { MobDef } from './types.ts';

const CALM = { warns: 0.9, gallop: 19, hurt: 24, dazed: 2.2, runs: 1 };
/** Once the other has fallen. */
const ANGRY = { warns: 0.65, gallop: 22, hurt: 24, dazed: 2.2, runs: 2 };

export const champion: MobDef = {
  health: (riders) => 12 + 11 * riders,
  radius: 0.8,
  room: 1.6,
  push: 0,
  recover: 1,
  big: true,
  act: (f, m, dt) => joust(f, m, m.rage ? ANGRY : CALM, dt),
};

// Ride Together's soldiers, knights and things to hit. The server moves them; here they're only something to bump into.
import type { AnimalDef } from './types';

const foe = (id: string, radius: number, solid = true): AnimalDef => ({ id, radius, solid, spawn: () => [], update: () => {}, tough: true });

/** On foot they fall and stay down; a horse brushes past them. */
const onFoot = (id: string): AnimalDef => ({ ...foe(id, 0.35, false), staysDown: true });

export const FOES: AnimalDef[] = [
  ...['raider', 'soldier', 'shieldman', 'archer'].map(onFoot),
  // A knight in mid-charge has to be able to go through you; the server says who's hit.
  ...['champion', 'blackknight'].map((id) => foe(id, 0.8, false)),
  foe('winch', 0.8),
  foe('catapult', 1.7),
  foe('banner', 0.35),
];

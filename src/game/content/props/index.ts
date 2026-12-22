// How each kind of prop looks: which of the scenery models (scenery/models.ts) stand for it. To add one,
// add it to this list. Props without a look (flag posts, building blocks) are drawn by something else.
import * as THREE from 'three';
import type { Prop } from '../../../sim/content/props';
import type { Placed } from '../../scenery/Scatter';

export interface PropLook {
  /** Each prop is one of these. */
  models: string[];
  /** Fits the models to the size the horse bumps into (width, height, length). */
  scale?: [number, number, number];
  tint?: string;
  /** Has a shirt and skin colour of its own. */
  person?: boolean;
}

export const PROP_LOOKS: Record<string, PropLook> = {
  oak: { models: ['oak1', 'oak2', 'oak3'] },
  pine: { models: ['pine1', 'pine2'] },
  birch: { models: ['birch1', 'birch2'] },
  snowpine: { models: ['pine1', 'pine2'] },
  deadtree: { models: ['dead1', 'dead2'] },
  cactus: { models: ['cactus1', 'cactus2'] },
  rock: { models: ['rock1', 'rock2', 'rock3'], scale: [1.1, 0.5, 1.1] },
  boulder: { models: ['rock1', 'rock2', 'rock3'], scale: [1.8, 1.25, 1.8] },
  redrock: { models: ['redrock'], scale: [1, 0.85, 1] },
  bush: { models: ['bush1', 'bush2'] },
  drybush: { models: ['bush1'], scale: [0.8, 0.7, 0.8], tint: '#e8b878' },
  reeds: { models: ['reeds'] },
  spectator: { models: ['person1', 'person2', 'person3', 'person4'], person: true },
  flower: { models: ['flowers'] },
  fern: { models: ['fern'] },
  mushroom: { models: ['mushrooms'] },
  longgrass: { models: ['grass'], scale: [1.4, 1, 1.4] },
  drygrass: { models: ['grass'], scale: [1.4, 0.8, 1.4], tint: '#ffb068' },
  fence: { models: ['fence'], scale: [1, 1.5, 1] },
};

export const SHIRT_COLOURS = ['#d33b3b', '#2f6fd1', '#f2c230', '#2e9e5b', '#ffffff', '#ef7d2d', '#7b4fc9', '#1f2a44', '#e85d9a', '#9bd3e8'].map((c) => new THREE.Color(c));
export const SKIN_COLOURS = ['#f1c9a5', '#e0ac85', '#c68b62', '#8d5a3b', '#f5d6bd'].map((c) => new THREE.Color(c));

const pick = <T>(list: T[], n: number): T => list[Math.floor(n) % list.length];

/** Where and how to draw a prop, or null if it isn't drawn as a model. Its variety comes from `shade` (−1..1). */
export function placeProp(p: Prop): Placed | null {
  const look = PROP_LOOKS[p.type];
  if (!look) return null;
  const n = Math.abs(p.shade) * 9973; // any number, the same every time for this prop
  const [sx, sy, sz] = look.scale ?? [1, 1, 1];
  const color = new THREE.Color(look.tint ?? '#ffffff');
  if (!look.person) color.multiplyScalar(1 + p.shade * 0.14);
  return {
    model: pick(look.models, n),
    x: p.x,
    y: p.y,
    z: p.z,
    rot: p.rot,
    scale: [sx * p.s, sy * p.s, sz * p.s],
    color,
    roles: look.person ? { shirt: pick(SHIRT_COLOURS, n / 7), skin: pick(SKIN_COLOURS, n / 13) } : undefined,
  };
}

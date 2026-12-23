// Horse breeds and coats players pick in the lobby. Shared by client and
// server (runtime code, no imports, erasable TypeScript only).

export type BreedId = 'tbx' | 'ish' | 'warmblood' | 'angloarab' | 'connemara' | 'welshd' | 'welshmtn';
export type CoatId = 'bay' | 'darkbay' | 'chestnut' | 'grey' | 'black' | 'palomino' | 'pink';

export interface HorseChoice {
  breed: BreedId;
  coat: CoatId;
}

/** Body shape, relative to the original horse (1 = same). */
export interface BreedBuild {
  /** Overall size. */
  scale: number;
  legLength: number;
  bodyLength: number;
  /** Barrel / chest width and depth. */
  girth: number;
  neckLength: number;
  neckThick: number;
  headSize: number;
  /** Narrower, finer muzzle (Arab blood). */
  refined: number;
  /** Extra tail carriage in radians. */
  tailLift: number;
  /** Bone thickness of the legs. */
  bone: number;
}

export interface Breed {
  id: BreedId;
  name: string;
  build: BreedBuild;
}

export const BREEDS: Breed[] = [
  {
    id: 'tbx',
    name: 'Thoroughbred Cross',
    build: { scale: 1, legLength: 1.06, bodyLength: 1.04, girth: 0.92, neckLength: 1.08, neckThick: 0.9, headSize: 1, refined: 0.15, tailLift: 0, bone: 0.9 },
  },
  {
    id: 'ish',
    name: 'Irish Sport Horse',
    build: { scale: 1.04, legLength: 1, bodyLength: 1, girth: 1.08, neckLength: 1, neckThick: 1.1, headSize: 1.05, refined: 0, tailLift: 0, bone: 1.12 },
  },
  {
    id: 'warmblood',
    name: 'Light Warmblood',
    build: { scale: 1.09, legLength: 1.02, bodyLength: 0.98, girth: 1.12, neckLength: 1.04, neckThick: 1.15, headSize: 1.08, refined: 0, tailLift: 0.05, bone: 1.15 },
  },
  {
    id: 'angloarab',
    name: 'Anglo-Arabian',
    build: { scale: 0.92, legLength: 1, bodyLength: 0.94, girth: 0.9, neckLength: 0.96, neckThick: 0.88, headSize: 0.86, refined: 1, tailLift: 0.45, bone: 0.85 },
  },
  {
    id: 'connemara',
    name: 'Connemara Cross',
    build: { scale: 0.88, legLength: 0.95, bodyLength: 0.95, girth: 1.05, neckLength: 0.92, neckThick: 1.05, headSize: 0.92, refined: 0.3, tailLift: 0.1, bone: 1.05 },
  },
  {
    id: 'welshd',
    name: 'Welsh Section D',
    build: { scale: 0.85, legLength: 0.9, bodyLength: 0.96, girth: 1.15, neckLength: 0.9, neckThick: 1.2, headSize: 0.92, refined: 0.4, tailLift: 0.3, bone: 1.15 },
  },
  {
    id: 'welshmtn',
    name: 'Welsh Mountain Pony',
    build: { scale: 0.72, legLength: 0.88, bodyLength: 0.92, girth: 1.1, neckLength: 0.85, neckThick: 1.1, headSize: 0.9, refined: 0.9, tailLift: 0.35, bone: 1 },
  },
];

export interface Coat {
  id: CoatId;
  name: string;
  body: string;
  /** Mane, tail and lower legs. */
  points: string;
  /** Lower legs (bays and blacks have black points; others match the body). */
  legs: string;
}

export const COATS: Coat[] = [
  { id: 'bay', name: 'Bay', body: '#7a4a2a', points: '#1e140e', legs: '#1e140e' },
  { id: 'darkbay', name: 'Dark bay', body: '#4a2b19', points: '#140d09', legs: '#140d09' },
  { id: 'chestnut', name: 'Chestnut', body: '#a8572b', points: '#8c4520', legs: '#9c4e26' },
  { id: 'grey', name: 'Grey', body: '#c9c7c2', points: '#eeede9', legs: '#8f8c86' },
  { id: 'black', name: 'Black', body: '#1f1b19', points: '#0d0b0a', legs: '#0d0b0a' },
  { id: 'palomino', name: 'Palomino', body: '#d6a85a', points: '#f4ead0', legs: '#c9994c' },
  { id: 'pink', name: 'Pink', body: '#e88bb4', points: '#f7d3e4', legs: '#d9779f' },
];

/** The horses players choose from: one of each breed. They only look different: every horse rides the same. */
export const HORSE_PRESETS: HorseChoice[] = [
  { breed: 'tbx', coat: 'bay' },
  { breed: 'ish', coat: 'darkbay' },
  { breed: 'warmblood', coat: 'black' },
  { breed: 'angloarab', coat: 'chestnut' },
  { breed: 'connemara', coat: 'grey' },
  { breed: 'welshd', coat: 'palomino' },
  { breed: 'welshmtn', coat: 'pink' },
];
export const DEFAULT_HORSE = HORSE_PRESETS[0];

export function breedOf(id: BreedId): Breed {
  return BREEDS.find((b) => b.id === id) ?? BREEDS[0];
}

export function coatOf(id: CoatId): Coat {
  return COATS.find((c) => c.id === id) ?? COATS[0];
}

/** Makes any input (e.g. from the network or storage) into a valid choice. */
export function clampHorse(raw: unknown): HorseChoice {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof HorseChoice, unknown>>;
  const breed = BREEDS.find((b) => b.id === r.breed)?.id ?? DEFAULT_HORSE.breed;
  const coat = COATS.find((c) => c.id === r.coat)?.id ?? DEFAULT_HORSE.coat;
  return { breed, coat };
}

/** Multipliers the race sim applies. Every breed uses NO_MODIFIERS (all ride the same); kept for later, e.g. power-ups. */
export interface HorseModifiers {
  /** Gait speeds. */
  speed: number;
  /** Stamina drain (lower = lasts longer). */
  drain: number;
  /** Take-off vertical speed. Never below 1, so every fence stays clearable. */
  jump: number;
  /** Turning and acceleration. */
  agility: number;
}

export const NO_MODIFIERS: HorseModifiers = { speed: 1, drain: 1, jump: 1, agility: 1 };

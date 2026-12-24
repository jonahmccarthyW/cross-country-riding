// Horse breeds and coats players pick in the lobby. Shared by client and
// server (runtime code, no imports, erasable TypeScript only).

export type BreedId = 'tbx' | 'ish' | 'warmblood' | 'angloarab' | 'connemara' | 'welshd' | 'welshmtn' | 'arab' | 'friesian' | 'andalusian' | 'quarter' | 'shire' | 'shetland' | 'clydesdale' | 'percheron' | 'akhalteke' | 'fjord' | 'icelandic' | 'mustang' | 'haflinger';
export type CoatId = 'bay' | 'darkbay' | 'chestnut' | 'grey' | 'black' | 'palomino' | 'pink' | 'liver' | 'flaxen' | 'buckskin' | 'dun' | 'silver' | 'blueroan' | 'redroan' | 'cremello' | 'white' | 'red' | 'gold' | 'green' | 'blue' | 'purple' | 'dapplegrey' | 'baypinto' | 'blackpinto' | 'leopard' | 'blanket' | 'bald';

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

/** Hair, 0 (short) .. 1 (long). */
export interface BreedHair {
  mane: number;
  /** Long hair round the feet. */
  feather: number;
  /** The mane stands up. */
  upright?: boolean;
}

export type MuscleId = 'withers' | 'croup' | 'rump' | 'gaskin' | 'forearm' | 'chest' | 'shoulder' | 'belly' | 'crest' | 'throat' | 'jowl' | 'nose';
/** How far each stands out (m); less than 0 is drawn in. */
export type Muscle = Partial<Record<MuscleId, number>>;

export interface Breed {
  id: BreedId;
  name: string;
  build: BreedBuild;
  /** A short mane and clean legs unless it says. */
  hair?: BreedHair;
  muscle: Muscle;
}

/** Any breed goes with any coat. They only look different: every horse rides the same. */
export const BREEDS: Breed[] = [
  {
    id: 'tbx',
    name: 'Thoroughbred Cross',
    build: { scale: 1, legLength: 1.06, bodyLength: 1.04, girth: 0.92, neckLength: 1.08, neckThick: 0.9, headSize: 1, refined: 0.15, tailLift: 0, bone: 0.9 },
    muscle: { withers: 0.018, rump: 0.008, belly: -0.03, crest: -0.006, throat: -0.012, chest: 0.01 },
  },
  {
    id: 'ish',
    name: 'Irish Sport Horse',
    build: { scale: 1.04, legLength: 1, bodyLength: 1, girth: 1.08, neckLength: 1, neckThick: 1.1, headSize: 1.05, refined: 0, tailLift: 0, bone: 1.12 },
    muscle: { rump: 0.022, croup: 0.012, gaskin: 0.012, forearm: 0.012, chest: 0.02, shoulder: 0.015, crest: 0.008 },
  },
  {
    id: 'warmblood',
    name: 'Light Warmblood',
    build: { scale: 1.09, legLength: 1.02, bodyLength: 0.98, girth: 1.12, neckLength: 1.04, neckThick: 1.15, headSize: 1.08, refined: 0, tailLift: 0.05, bone: 1.15 },
    muscle: { withers: 0.014, rump: 0.03, croup: 0.018, gaskin: 0.014, forearm: 0.012, chest: 0.022, shoulder: 0.02, crest: 0.018 },
  },
  {
    id: 'angloarab',
    name: 'Anglo-Arabian',
    build: { scale: 0.92, legLength: 1, bodyLength: 0.94, girth: 0.9, neckLength: 0.96, neckThick: 0.88, headSize: 0.86, refined: 1, tailLift: 0.45, bone: 0.85 },
    muscle: { withers: 0.01, belly: -0.022, throat: -0.016, nose: -0.014, jowl: 0.008 },
  },
  {
    id: 'connemara',
    name: 'Connemara Cross',
    build: { scale: 0.88, legLength: 0.95, bodyLength: 0.95, girth: 1.05, neckLength: 0.92, neckThick: 1.05, headSize: 0.92, refined: 0.3, tailLift: 0.1, bone: 1.05 },
    hair: { mane: 0.6, feather: 0 },
    muscle: { croup: 0.01, rump: 0.012, belly: 0.012, chest: 0.012, crest: 0.01 },
  },
  {
    id: 'welshd',
    name: 'Welsh Section D',
    build: { scale: 0.85, legLength: 0.9, bodyLength: 0.96, girth: 1.15, neckLength: 0.9, neckThick: 1.2, headSize: 0.92, refined: 0.4, tailLift: 0.3, bone: 1.15 },
    hair: { mane: 0.65, feather: 0.35 },
    muscle: { crest: 0.03, croup: 0.016, rump: 0.028, chest: 0.026, shoulder: 0.018, belly: 0.012, nose: -0.008 },
  },
  {
    id: 'welshmtn',
    name: 'Welsh Mountain Pony',
    build: { scale: 0.72, legLength: 0.88, bodyLength: 0.92, girth: 1.1, neckLength: 0.85, neckThick: 1.1, headSize: 0.9, refined: 0.9, tailLift: 0.35, bone: 1 },
    hair: { mane: 0.7, feather: 0 },
    muscle: { crest: 0.014, belly: 0.024, croup: 0.012, nose: -0.016, jowl: 0.01 },
  },
  {
    id: 'arab',
    name: 'Arabian',
    build: { scale: 0.9, legLength: 1, bodyLength: 0.92, girth: 0.92, neckLength: 1, neckThick: 0.9, headSize: 0.84, refined: 1, tailLift: 0.5, bone: 0.85 },
    muscle: { crest: 0.012, throat: -0.018, nose: -0.02, jowl: 0.014, belly: -0.014, croup: 0.008 },
  },
  {
    id: 'friesian',
    name: 'Friesian',
    build: { scale: 1.04, legLength: 1, bodyLength: 0.97, girth: 1.14, neckLength: 1.08, neckThick: 1.2, headSize: 1.02, refined: 0.1, tailLift: 0.3, bone: 1.12 },
    hair: { mane: 1, feather: 0.8 },
    muscle: { crest: 0.04, chest: 0.032, shoulder: 0.02, croup: 0.02, rump: 0.03, belly: 0.012 },
  },
  {
    id: 'andalusian',
    name: 'Andalusian',
    build: { scale: 1, legLength: 0.98, bodyLength: 0.95, girth: 1.12, neckLength: 1.02, neckThick: 1.2, headSize: 0.98, refined: 0.2, tailLift: 0.2, bone: 1.05 },
    hair: { mane: 0.95, feather: 0 },
    muscle: { crest: 0.042, chest: 0.034, shoulder: 0.02, croup: 0.026, rump: 0.03, belly: 0.016, nose: 0.012 },
  },
  {
    id: 'quarter',
    name: 'Quarter Horse',
    build: { scale: 0.97, legLength: 0.94, bodyLength: 1.03, girth: 1.16, neckLength: 0.95, neckThick: 1.1, headSize: 0.95, refined: 0.2, tailLift: 0, bone: 1.1 },
    muscle: { rump: 0.06, gaskin: 0.036, croup: 0.018, forearm: 0.028, chest: 0.048, shoulder: 0.028, jowl: 0.016, withers: -0.01 },
  },
  {
    id: 'shire',
    name: 'Shire',
    build: { scale: 1.12, legLength: 1.02, bodyLength: 1.03, girth: 1.1, neckLength: 1.05, neckThick: 1.25, headSize: 1.12, refined: 0, tailLift: 0, bone: 1.35 },
    hair: { mane: 0.6, feather: 1 },
    muscle: { crest: 0.03, chest: 0.05, shoulder: 0.035, rump: 0.05, croup: 0.03, gaskin: 0.03, forearm: 0.03, belly: 0.03, nose: 0.02 },
  },
  {
    id: 'shetland',
    name: 'Shetland Pony',
    build: { scale: 0.7, legLength: 0.82, bodyLength: 0.95, girth: 1.2, neckLength: 0.82, neckThick: 1.2, headSize: 0.98, refined: 0.2, tailLift: 0.1, bone: 1.15 },
    hair: { mane: 1, feather: 0.3 },
    muscle: { belly: 0.055, crest: 0.03, throat: 0.022, chest: 0.026, rump: 0.02, croup: 0.016 },
  },
  {
    id: 'clydesdale',
    name: 'Clydesdale',
    build: { scale: 1.1, legLength: 1.05, bodyLength: 1, girth: 1.08, neckLength: 1.06, neckThick: 1.2, headSize: 1.08, refined: 0, tailLift: 0.05, bone: 1.35 },
    hair: { mane: 0.6, feather: 1 },
    muscle: { crest: 0.026, chest: 0.045, shoulder: 0.03, rump: 0.045, croup: 0.026, gaskin: 0.026, forearm: 0.026, belly: 0.022, nose: 0.014 },
  },
  {
    id: 'percheron',
    name: 'Percheron',
    build: { scale: 1.1, legLength: 0.98, bodyLength: 1.02, girth: 1.16, neckLength: 1, neckThick: 1.25, headSize: 1.05, refined: 0.1, tailLift: 0.1, bone: 1.3 },
    hair: { mane: 0.7, feather: 0.2 },
    muscle: { crest: 0.036, chest: 0.055, shoulder: 0.036, rump: 0.055, croup: 0.034, gaskin: 0.032, forearm: 0.03, belly: 0.03 },
  },
  {
    id: 'akhalteke',
    name: 'Akhal-Teke',
    build: { scale: 0.98, legLength: 1.09, bodyLength: 1.05, girth: 0.84, neckLength: 1.12, neckThick: 0.82, headSize: 0.92, refined: 0.8, tailLift: 0.1, bone: 0.8 },
    hair: { mane: 0, feather: 0 },
    muscle: { withers: 0.022, belly: -0.045, crest: -0.012, throat: -0.018, rump: -0.008, nose: -0.006 },
  },
  {
    id: 'fjord',
    name: 'Fjord',
    build: { scale: 0.86, legLength: 0.92, bodyLength: 0.97, girth: 1.16, neckLength: 0.9, neckThick: 1.25, headSize: 0.98, refined: 0.2, tailLift: 0.1, bone: 1.15 },
    hair: { mane: 0.3, feather: 0.2, upright: true },
    muscle: { crest: 0.036, belly: 0.034, chest: 0.026, rump: 0.026, croup: 0.018, throat: 0.016 },
  },
  {
    id: 'icelandic',
    name: 'Icelandic',
    build: { scale: 0.8, legLength: 0.9, bodyLength: 0.98, girth: 1.12, neckLength: 0.9, neckThick: 1.15, headSize: 1, refined: 0.1, tailLift: 0.15, bone: 1.1 },
    hair: { mane: 1, feather: 0.4 },
    muscle: { belly: 0.036, crest: 0.02, throat: 0.016, chest: 0.016, croup: 0.01 },
  },
  {
    id: 'mustang',
    name: 'Mustang',
    build: { scale: 0.92, legLength: 0.98, bodyLength: 0.97, girth: 1, neckLength: 0.95, neckThick: 1, headSize: 0.98, refined: 0.2, tailLift: 0.1, bone: 1 },
    hair: { mane: 0.75, feather: 0 },
    muscle: { belly: 0.024, crest: 0.008, throat: 0.012, nose: 0.008, chest: 0.012, croup: -0.01 },
  },
  {
    id: 'haflinger',
    name: 'Haflinger',
    build: { scale: 0.85, legLength: 0.93, bodyLength: 0.97, girth: 1.15, neckLength: 0.92, neckThick: 1.15, headSize: 0.92, refined: 0.4, tailLift: 0.15, bone: 1.1 },
    hair: { mane: 0.9, feather: 0.25 },
    muscle: { belly: 0.026, crest: 0.022, chest: 0.026, rump: 0.03, croup: 0.02, nose: -0.006 },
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
  marks?: Marks;
}

/** Dapples, big white patches, spots all over, spots on a white rump, white hairs all through, a dark line down the back. */
export type CoatPattern = 'dapple' | 'patches' | 'leopard' | 'blanket' | 'roan' | 'dorsal';

/** White markings and patterns. */
export interface Marks {
  face?: 'star' | 'stripe' | 'blaze';
  /** How far up each leg is white (m): front left, front right, back left, back right. */
  socks?: [number, number, number, number];
  pattern?: CoatPattern;
}

export const COATS: Coat[] = [
  { id: 'bay', name: 'Bay', body: '#7a4a2a', points: '#1e140e', legs: '#1e140e', marks: { face: 'star', socks: [0, 0, 0.2, 0] } },
  { id: 'darkbay', name: 'Dark bay', body: '#4a2b19', points: '#140d09', legs: '#140d09', marks: { face: 'stripe' } },
  { id: 'chestnut', name: 'Chestnut', body: '#a8572b', points: '#8c4520', legs: '#9c4e26', marks: { face: 'blaze', socks: [0, 0, 0.36, 0.3] } },
  { id: 'grey', name: 'Grey', body: '#c9c7c2', points: '#eeede9', legs: '#8f8c86' },
  { id: 'black', name: 'Black', body: '#1f1b19', points: '#0d0b0a', legs: '#0d0b0a', marks: { face: 'star' } },
  { id: 'palomino', name: 'Palomino', body: '#d6a85a', points: '#f4ead0', legs: '#c9994c', marks: { face: 'stripe', socks: [0.2, 0, 0.3, 0.3] } },
  { id: 'liver', name: 'Liver chestnut', body: '#5e2f1c', points: '#4a2415', legs: '#54291a', marks: { face: 'star', socks: [0, 0.2, 0, 0] } },
  { id: 'flaxen', name: 'Flaxen chestnut', body: '#a3532a', points: '#ecd3a0', legs: '#984c26', marks: { face: 'blaze', socks: [0.3, 0.3, 0.4, 0.4] } },
  { id: 'buckskin', name: 'Buckskin', body: '#c99a55', points: '#1e1610', legs: '#1e1610', marks: { pattern: 'dorsal' } },
  { id: 'dun', name: 'Dun', body: '#b08a62', points: '#33241a', legs: '#3d2b1f', marks: { pattern: 'dorsal' } },
  { id: 'silver', name: 'Silver dapple', body: '#4a3630', points: '#d9d3c8', legs: '#5a453c', marks: { pattern: 'dapple' } },
  { id: 'blueroan', name: 'Blue roan', body: '#77808c', points: '#1b1c20', legs: '#1b1c20', marks: { pattern: 'roan' } },
  { id: 'redroan', name: 'Strawberry roan', body: '#c4897a', points: '#7d3b2a', legs: '#8a4431', marks: { face: 'star', pattern: 'roan' } },
  { id: 'cremello', name: 'Cremello', body: '#f0dfc0', points: '#fbf4e4', legs: '#ecd9b8' },
  { id: 'white', name: 'White', body: '#f4f2ee', points: '#ffffff', legs: '#ebe8e2' },
  { id: 'dapplegrey', name: 'Dapple grey', body: '#8d9096', points: '#dcdad5', legs: '#55575c', marks: { pattern: 'dapple' } },
  { id: 'baypinto', name: 'Bay pinto', body: '#83492a', points: '#1e140e', legs: '#1e140e', marks: { face: 'blaze', pattern: 'patches' } },
  { id: 'blackpinto', name: 'Black pinto', body: '#1f1b19', points: '#0d0b0a', legs: '#0d0b0a', marks: { face: 'blaze', pattern: 'patches' } },
  { id: 'leopard', name: 'Leopard spotted', body: '#3a241a', points: '#cfc4b2', legs: '#3a241a', marks: { pattern: 'leopard' } },
  { id: 'blanket', name: 'Spotted blanket', body: '#6d3a22', points: '#24150e', legs: '#2a1810', marks: { face: 'star', pattern: 'blanket' } },
  { id: 'bald', name: 'Bright bay with white', body: '#9a5a30', points: '#1a110c', legs: '#1e140e', marks: { face: 'blaze', socks: [0.42, 0.42, 0.5, 0.5] } },
  // Made-up colours, last.
  { id: 'pink', name: 'Pink', body: '#e88bb4', points: '#f7d3e4', legs: '#d9779f' },
  { id: 'red', name: 'Red', body: '#c8322b', points: '#5a1512', legs: '#8f211c' },
  { id: 'gold', name: 'Gold', body: '#e0a81e', points: '#fff0b0', legs: '#b98514' },
  { id: 'green', name: 'Green', body: '#4fa565', points: '#d2f0c4', legs: '#37804b' },
  { id: 'blue', name: 'Blue', body: '#3f78cf', points: '#c9e2ff', legs: '#2c58a0' },
  { id: 'purple', name: 'Purple', body: '#8250c0', points: '#e0c8ff', legs: '#623a97' },
];

export const DEFAULT_HORSE: HorseChoice = { breed: 'tbx', coat: 'bay' };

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

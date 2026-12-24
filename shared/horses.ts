// Horse breeds and coats players pick in the lobby. Shared by client and
// server (runtime code, no imports, erasable TypeScript only).

export type BreedId = 'tbx' | 'ish' | 'warmblood' | 'angloarab' | 'connemara' | 'welshd' | 'welshmtn' | 'arab' | 'friesian' | 'andalusian' | 'lipizzaner' | 'quarter' | 'shire' | 'shetland' | 'clydesdale' | 'percheron' | 'akhalteke' | 'fjord' | 'icelandic' | 'mustang' | 'haflinger';
export type CoatId = 'bay' | 'darkbay' | 'chestnut' | 'grey' | 'black' | 'palomino' | 'pink' | 'liver' | 'flaxen' | 'buckskin' | 'dun' | 'silver' | 'blueroan' | 'redroan' | 'cremello' | 'white' | 'red' | 'gold' | 'green' | 'blue' | 'purple' | 'dapplegrey' | 'baypinto' | 'blackpinto' | 'leopard' | 'blanket' | 'bald' | 'blackwhite';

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
  /** Extra tail carriage in radians. */
  tailLift: number;
  /** Thickness of the legs, and size of the hooves. */
  bone: number;
  ears: number;
}

/** Hair, 0 (short) .. 1 (long). */
export interface BreedHair {
  mane: number;
  /** Long hair round the feet. */
  feather: number;
  /** The mane stands up, dark down the middle. */
  upright?: boolean;
  wavy?: boolean;
}

export type MuscleId = 'withers' | 'croup' | 'rump' | 'gaskin' | 'forearm' | 'chest' | 'shoulder' | 'belly' | 'crest' | 'throat' | 'jowl' | 'brow' | 'nose' | 'muzzle';
/** How far each stands out (m); less than 0 is drawn in. */
export type Muscle = Partial<Record<MuscleId, number>>;

export interface Breed {
  id: BreedId;
  name: string;
  build: BreedBuild;
  hair: BreedHair;
  muscle: Muscle;
  /** The coat it's best known in: what it's shown in, and comes in until you pick another. */
  coat: CoatId;
  /** Its coat gleams like metal. */
  gleam?: boolean;
}

/**
 * Shaped after the real breeds, and as tall (at the withers). Any breed goes with any coat. They only look
 * different: every horse rides the same.
 */
export const BREEDS: Breed[] = [
  {
    id: 'tbx',
    name: 'Thoroughbred Cross',
    coat: 'bay',
    build: { scale: 0.978, legLength: 1.06, bodyLength: 1.04, girth: 0.92, neckLength: 1.08, neckThick: 0.9, headSize: 0.98, tailLift: 0, bone: 0.9, ears: 1 },
    hair: { mane: 0.25, feather: 0 },
    muscle: { withers: 0.022, rump: 0.012, belly: -0.036, crest: -0.006, throat: -0.012, chest: 0.01, croup: 0.004 },
  },
  {
    id: 'ish',
    name: 'Irish Sport Horse',
    coat: 'dapplegrey',
    build: { scale: 1.032, legLength: 1.01, bodyLength: 1, girth: 1.08, neckLength: 1, neckThick: 1.1, headSize: 1.04, tailLift: 0, bone: 1.12, ears: 1.04 },
    hair: { mane: 0.25, feather: 0 },
    muscle: { withers: 0.01, rump: 0.026, croup: 0.014, gaskin: 0.014, forearm: 0.014, chest: 0.024, shoulder: 0.016, nose: 0.006 },
  },
  {
    id: 'warmblood',
    name: 'Light Warmblood',
    coat: 'darkbay',
    build: { scale: 1.045, legLength: 1.03, bodyLength: 1, girth: 1.08, neckLength: 1.07, neckThick: 1.12, headSize: 1.03, tailLift: 0.05, bone: 1.08, ears: 1 },
    hair: { mane: 0.2, feather: 0 },
    muscle: { withers: 0.014, rump: 0.036, croup: 0.018, gaskin: 0.018, forearm: 0.014, chest: 0.024, shoulder: 0.022, crest: 0.018 },
  },
  {
    id: 'angloarab',
    name: 'Anglo-Arabian',
    coat: 'bay',
    build: { scale: 0.978, legLength: 1.04, bodyLength: 0.99, girth: 0.92, neckLength: 1.04, neckThick: 0.9, headSize: 0.93, tailLift: 0.25, bone: 0.88, ears: 0.95 },
    hair: { mane: 0.35, feather: 0 },
    muscle: { withers: 0.014, belly: -0.028, throat: -0.016, nose: -0.012, muzzle: -0.008, brow: 0.005, jowl: 0.008, rump: 0.008 },
  },
  {
    id: 'connemara',
    name: 'Connemara Cross',
    coat: 'buckskin',
    build: { scale: 0.94, legLength: 0.96, bodyLength: 0.98, girth: 1.07, neckLength: 0.97, neckThick: 1.06, headSize: 0.96, tailLift: 0.08, bone: 1.08, ears: 0.92 },
    hair: { mane: 0.65, feather: 0 },
    muscle: { croup: 0.012, rump: 0.018, belly: 0.016, chest: 0.016, crest: 0.01, shoulder: 0.012, muzzle: -0.004 },
  },
  {
    id: 'welshd',
    name: 'Welsh Section D',
    coat: 'bald',
    build: { scale: 0.985, legLength: 0.93, bodyLength: 0.95, girth: 1.14, neckLength: 0.98, neckThick: 1.24, headSize: 0.93, tailLift: 0.3, bone: 1.16, ears: 0.84 },
    hair: { mane: 0.65, feather: 0.4 },
    muscle: { crest: 0.036, croup: 0.022, rump: 0.04, gaskin: 0.02, chest: 0.036, shoulder: 0.024, belly: 0.014, nose: -0.01, muzzle: -0.01, jowl: 0.01 },
  },
  {
    id: 'welshmtn',
    name: 'Welsh Mountain Pony',
    coat: 'white',
    build: { scale: 0.819, legLength: 0.9, bodyLength: 0.92, girth: 1.12, neckLength: 0.94, neckThick: 1.1, headSize: 0.97, tailLift: 0.35, bone: 1, ears: 0.8 },
    hair: { mane: 0.75, feather: 0.1 },
    muscle: { crest: 0.014, belly: 0.03, croup: 0.014, rump: 0.012, nose: -0.022, muzzle: -0.018, brow: 0.012, jowl: 0.014 },
  },
  {
    id: 'arab',
    name: 'Arabian',
    coat: 'grey',
    build: { scale: 0.938, legLength: 1.02, bodyLength: 0.91, girth: 0.95, neckLength: 1.05, neckThick: 0.94, headSize: 0.9, tailLift: 0.6, bone: 0.86, ears: 0.82 },
    hair: { mane: 0.6, feather: 0 },
    muscle: { crest: 0.02, throat: -0.024, brow: 0.016, nose: -0.03, muzzle: -0.018, jowl: 0.02, belly: -0.014, croup: 0.016, chest: 0.01 },
  },
  {
    id: 'friesian',
    name: 'Friesian',
    coat: 'black',
    build: { scale: 1.011, legLength: 1, bodyLength: 0.97, girth: 1.1, neckLength: 1.1, neckThick: 1.26, headSize: 1.04, tailLift: 0.2, bone: 1.14, ears: 0.88 },
    hair: { mane: 1.05, feather: 0.75, wavy: true },
    muscle: { crest: 0.045, chest: 0.036, shoulder: 0.022, croup: 0.02, rump: 0.034, belly: 0.012, gaskin: 0.014 },
  },
  {
    id: 'andalusian',
    name: 'Andalusian',
    coat: 'grey',
    build: { scale: 1.014, legLength: 0.98, bodyLength: 0.94, girth: 1.12, neckLength: 1.02, neckThick: 1.27, headSize: 1, tailLift: 0.1, bone: 1.04, ears: 0.95 },
    hair: { mane: 1, feather: 0, wavy: true },
    muscle: { crest: 0.05, chest: 0.04, shoulder: 0.024, croup: 0.03, rump: 0.034, belly: 0.016, nose: 0.016, brow: 0.004 },
  },
  {
    // Compact and deep, on short strong legs: low withers, a high arched neck, a long head with a Roman nose, small ears.
    id: 'lipizzaner',
    name: 'Lipizzaner',
    coat: 'white',
    build: { scale: 1.039, legLength: 0.93, bodyLength: 0.98, girth: 1.17, neckLength: 0.98, neckThick: 1.24, headSize: 1.05, tailLift: 0.14, bone: 1.08, ears: 0.84 },
    hair: { mane: 0.7, feather: 0 },
    muscle: { withers: -0.006, crest: 0.046, chest: 0.034, shoulder: 0.026, croup: 0.022, rump: 0.04, gaskin: 0.012, belly: 0.02, jowl: 0.008, nose: 0.024 },
  },
  {
    id: 'quarter',
    name: 'Quarter Horse',
    coat: 'chestnut',
    build: { scale: 1.013, legLength: 0.94, bodyLength: 1.04, girth: 1.14, neckLength: 0.95, neckThick: 1.08, headSize: 0.9, tailLift: 0, bone: 1.04, ears: 0.86 },
    hair: { mane: 0.4, feather: 0 },
    muscle: { rump: 0.075, gaskin: 0.046, croup: 0.02, forearm: 0.034, chest: 0.055, shoulder: 0.032, jowl: 0.024, muzzle: -0.012, withers: -0.01, belly: -0.006 },
  },
  {
    id: 'shire',
    name: 'Shire',
    coat: 'blackwhite',
    build: { scale: 1.091, legLength: 1.05, bodyLength: 1.03, girth: 1.16, neckLength: 1.06, neckThick: 1.3, headSize: 1.12, tailLift: 0, bone: 1.62, ears: 1.14 },
    hair: { mane: 0.6, feather: 1 },
    muscle: { crest: 0.034, chest: 0.06, shoulder: 0.042, rump: 0.06, croup: 0.034, gaskin: 0.04, forearm: 0.04, belly: 0.034, nose: 0.03, muzzle: 0.012 },
  },
  {
    id: 'shetland',
    name: 'Shetland Pony',
    coat: 'baypinto',
    build: { scale: 0.772, legLength: 0.78, bodyLength: 1, girth: 1.24, neckLength: 0.84, neckThick: 1.36, headSize: 1.12, tailLift: 0, bone: 1.38, ears: 0.66 },
    hair: { mane: 1.15, feather: 0.45 },
    muscle: { belly: 0.075, crest: 0.036, throat: 0.034, chest: 0.036, rump: 0.03, croup: 0.02, jowl: 0.012, forearm: 0.02, gaskin: 0.02, withers: -0.014 },
  },
  {
    id: 'clydesdale',
    name: 'Clydesdale',
    coat: 'bald',
    build: { scale: 1.028, legLength: 1.08, bodyLength: 0.99, girth: 1.1, neckLength: 1.08, neckThick: 1.22, headSize: 1.08, tailLift: 0.05, bone: 1.5, ears: 1.14 },
    hair: { mane: 0.55, feather: 1 },
    muscle: { withers: 0.012, crest: 0.028, chest: 0.05, shoulder: 0.034, rump: 0.048, croup: 0.026, gaskin: 0.032, forearm: 0.032, belly: 0.02, nose: 0.014, muzzle: 0.012 },
  },
  {
    id: 'percheron',
    name: 'Percheron',
    coat: 'dapplegrey',
    build: { scale: 1.08, legLength: 0.98, bodyLength: 1.02, girth: 1.2, neckLength: 1, neckThick: 1.32, headSize: 1.02, tailLift: 0.08, bone: 1.42, ears: 0.98 },
    hair: { mane: 0.7, feather: 0.15 },
    muscle: { crest: 0.04, chest: 0.066, shoulder: 0.044, rump: 0.072, croup: 0.038, gaskin: 0.044, forearm: 0.042, belly: 0.036, muzzle: -0.004 },
  },
  {
    id: 'akhalteke',
    name: 'Akhal-Teke',
    coat: 'buckskin',
    build: { scale: 0.914, legLength: 1.11, bodyLength: 1.06, girth: 0.82, neckLength: 1.14, neckThick: 0.78, headSize: 0.95, tailLift: 0, bone: 0.84, ears: 1.18 },
    hair: { mane: 0, feather: 0 },
    muscle: { withers: 0.028, belly: -0.055, crest: -0.012, throat: -0.02, rump: -0.01, croup: -0.004, shoulder: -0.008, chest: -0.014, muzzle: -0.012 },
    gleam: true,
  },
  {
    id: 'fjord',
    name: 'Fjord',
    coat: 'dun',
    build: { scale: 0.959, legLength: 0.91, bodyLength: 0.99, girth: 1.18, neckLength: 0.92, neckThick: 1.34, headSize: 1.02, tailLift: 0, bone: 1.24, ears: 0.78 },
    hair: { mane: 0.55, feather: 0.25, upright: true },
    muscle: { crest: 0.04, belly: 0.045, chest: 0.036, rump: 0.036, croup: 0.022, throat: 0.024, forearm: 0.016, gaskin: 0.016, nose: -0.006, muzzle: 0.004 },
  },
  {
    id: 'icelandic',
    name: 'Icelandic',
    coat: 'silver',
    build: { scale: 0.946, legLength: 0.9, bodyLength: 1.02, girth: 1.12, neckLength: 0.92, neckThick: 1.16, headSize: 1.08, tailLift: 0.05, bone: 1.18, ears: 0.86 },
    hair: { mane: 1.15, feather: 0.4 },
    muscle: { belly: 0.044, crest: 0.018, throat: 0.022, chest: 0.018, croup: -0.004, rump: 0.012, withers: -0.008 },
  },
  {
    id: 'mustang',
    name: 'Mustang',
    coat: 'redroan',
    build: { scale: 0.947, legLength: 0.97, bodyLength: 0.98, girth: 1.04, neckLength: 0.95, neckThick: 1.02, headSize: 1.05, tailLift: 0, bone: 1.08, ears: 0.95 },
    hair: { mane: 0.85, feather: 0 },
    muscle: { belly: 0.026, crest: 0.004, throat: 0.012, nose: 0.012, chest: 0.012, croup: -0.012, rump: -0.004, withers: 0.008 },
  },
  {
    id: 'haflinger',
    name: 'Haflinger',
    coat: 'flaxen',
    build: { scale: 0.96, legLength: 0.93, bodyLength: 0.99, girth: 1.15, neckLength: 0.96, neckThick: 1.18, headSize: 0.96, tailLift: 0.1, bone: 1.18, ears: 0.84 },
    hair: { mane: 1, feather: 0.3 },
    muscle: { belly: 0.032, crest: 0.026, chest: 0.036, rump: 0.044, croup: 0.024, forearm: 0.018, gaskin: 0.02, nose: -0.012, muzzle: -0.01 },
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
  { id: 'blackwhite', name: 'Black with white', body: '#1f1b19', points: '#0d0b0a', legs: '#0d0b0a', marks: { face: 'blaze', socks: [0.46, 0.46, 0.54, 0.54] } },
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

// The riders players pick from: colours, skin, hair and body. Shared by client and server (runtime code,
// no imports, erasable TypeScript only).

/** Colours for silks, helmet cover, breeches and saddle cloth. */
export const RIDER_COLOURS = {
  red: '#d33a2f',
  orange: '#ec8a1c',
  yellow: '#f2cf2a',
  green: '#2f9e4f',
  teal: '#1fa8a0',
  blue: '#2f6fd3',
  navy: '#1d2b55',
  purple: '#7d46c2',
  pink: '#e65a9d',
  white: '#f2f0ea',
  grey: '#8b8d91',
  black: '#1c1c1f',
  brown: '#6b4428',
  beige: '#d9c7a1',
} as const;
export type RiderColour = keyof typeof RIDER_COLOURS;

export const SKINS = {
  s1: '#f6d7c3',
  s2: '#eab894',
  s3: '#d39a6e',
  s4: '#b0764b',
  s5: '#8a5634',
  s6: '#5e3a22',
} as const;
type SkinId = keyof typeof SKINS;

export const HAIR_COLOURS = {
  blonde: '#e3c27a',
  red: '#b5532a',
  brown: '#6a4327',
  dark: '#2e1f16',
  black: '#121010',
  grey: '#b9b6b0',
  pink: '#e77fb2',
  blue: '#4f7fe0',
} as const;
type HairColour = keyof typeof HAIR_COLOURS;

type HairStyle = 'short' | 'ponytail' | 'plait' | 'bun' | 'long';

/** Pattern on the silks (the jacket), in the second colour. */
export type Pattern = 'plain' | 'hoops' | 'stripes' | 'quartered' | 'diamond' | 'stars' | 'sash' | 'spots';

export const HEIGHT_SCALE = { short: 0.9, medium: 1, tall: 1.08 };

export const BUILD_SCALE = { slim: 0.88, medium: 1, broad: 1.15 };

export interface RiderChoice {
  /** Silks: main colour, pattern and pattern colour. */
  silks: RiderColour;
  pattern: Pattern;
  accent: RiderColour;
  helmet: RiderColour;
  breeches: RiderColour;
  /** Saddle cloth under the saddle. */
  cloth: RiderColour;
  skin: SkinId;
  hair: HairColour;
  hairStyle: HairStyle;
  height: keyof typeof HEIGHT_SCALE;
  build: keyof typeof BUILD_SCALE;
}

export const DEFAULT_RIDER: RiderChoice = {
  silks: 'blue',
  pattern: 'hoops',
  accent: 'white',
  helmet: 'navy',
  breeches: 'white',
  cloth: 'navy',
  skin: 's2',
  hair: 'brown',
  hairStyle: 'ponytail',
  height: 'medium',
  build: 'medium',
};

export type RiderId = 'classic' | 'racer' | 'eventer' | 'forest' | 'candy' | 'oldhand';

export const RIDERS: { id: RiderId; name: string; rider: RiderChoice }[] = [
  { id: 'classic', name: 'Classic', rider: DEFAULT_RIDER },
  {
    id: 'racer', name: 'Racer',
    rider: { silks: 'red', pattern: 'diamond', accent: 'yellow', helmet: 'red', breeches: 'white', cloth: 'black', skin: 's4', hair: 'black', hairStyle: 'short', height: 'short', build: 'slim' },
  },
  {
    id: 'eventer', name: 'Eventer',
    rider: { silks: 'navy', pattern: 'stars', accent: 'white', helmet: 'navy', breeches: 'beige', cloth: 'white', skin: 's1', hair: 'blonde', hairStyle: 'bun', height: 'medium', build: 'medium' },
  },
  {
    id: 'forest', name: 'Forest',
    rider: { silks: 'green', pattern: 'sash', accent: 'brown', helmet: 'black', breeches: 'beige', cloth: 'green', skin: 's5', hair: 'dark', hairStyle: 'plait', height: 'tall', build: 'medium' },
  },
  {
    id: 'candy', name: 'Candy',
    rider: { silks: 'pink', pattern: 'spots', accent: 'white', helmet: 'purple', breeches: 'white', cloth: 'pink', skin: 's3', hair: 'pink', hairStyle: 'long', height: 'medium', build: 'slim' },
  },
  {
    id: 'oldhand', name: 'Old hand',
    rider: { silks: 'brown', pattern: 'quartered', accent: 'orange', helmet: 'black', breeches: 'beige', cloth: 'brown', skin: 's2', hair: 'grey', hairStyle: 'short', height: 'tall', build: 'broad' },
  },
];

export const riderOf = (id: RiderId) => RIDERS.find((r) => r.id === id) ?? RIDERS[0];
export const lookOf = (id: RiderId): RiderChoice => riderOf(id).rider;

/** A rider there is, from anything. */
export const clampRider = (raw: unknown): RiderId => riderOf(raw as RiderId).id;

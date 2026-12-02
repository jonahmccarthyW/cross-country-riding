// The rider players pick: colours, skin, hair and body. Shared by client and server (runtime code, no
// imports, erasable TypeScript only). Every choice is an id from a fixed list, so the server can check it.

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
export const COLOUR_IDS = Object.keys(RIDER_COLOURS) as RiderColour[];

export const SKINS = {
  s1: '#f6d7c3',
  s2: '#eab894',
  s3: '#d39a6e',
  s4: '#b0764b',
  s5: '#8a5634',
  s6: '#5e3a22',
} as const;
export type SkinId = keyof typeof SKINS;
export const SKIN_IDS = Object.keys(SKINS) as SkinId[];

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
export type HairColour = keyof typeof HAIR_COLOURS;
export const HAIR_COLOUR_IDS = Object.keys(HAIR_COLOURS) as HairColour[];

export const HAIR_STYLES = ['short', 'ponytail', 'plait', 'bun', 'long'] as const;
export type HairStyle = (typeof HAIR_STYLES)[number];
export const HAIR_STYLE_NAMES: Record<HairStyle, string> = { short: 'Short', ponytail: 'Ponytail', plait: 'Plait', bun: 'Bun', long: 'Long' };

/** Pattern on the silks (the jacket), in the second colour. */
export const PATTERNS = ['plain', 'hoops', 'stripes', 'quartered', 'diamond', 'stars', 'sash', 'spots'] as const;
export type Pattern = (typeof PATTERNS)[number];
export const PATTERN_NAMES: Record<Pattern, string> = {
  plain: 'Plain',
  hoops: 'Hoops',
  stripes: 'Stripes',
  quartered: 'Quartered',
  diamond: 'Diamond',
  stars: 'Stars',
  sash: 'Sash',
  spots: 'Spots',
};

export const HEIGHTS = ['short', 'medium', 'tall'] as const;
export type RiderHeight = (typeof HEIGHTS)[number];
export const HEIGHT_SCALE: Record<RiderHeight, number> = { short: 0.9, medium: 1, tall: 1.08 };

export const BUILDS = ['slim', 'medium', 'broad'] as const;
export type RiderBuild = (typeof BUILDS)[number];
export const BUILD_SCALE: Record<RiderBuild, number> = { slim: 0.88, medium: 1, broad: 1.15 };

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
  height: RiderHeight;
  build: RiderBuild;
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

/** Ready-made riders. */
export const RIDER_PRESETS: { name: string; rider: RiderChoice }[] = [
  { name: 'Classic', rider: DEFAULT_RIDER },
  {
    name: 'Racer',
    rider: { silks: 'red', pattern: 'diamond', accent: 'yellow', helmet: 'red', breeches: 'white', cloth: 'black', skin: 's4', hair: 'black', hairStyle: 'short', height: 'short', build: 'slim' },
  },
  {
    name: 'Eventer',
    rider: { silks: 'navy', pattern: 'stars', accent: 'white', helmet: 'navy', breeches: 'beige', cloth: 'white', skin: 's1', hair: 'blonde', hairStyle: 'bun', height: 'medium', build: 'medium' },
  },
  {
    name: 'Forest',
    rider: { silks: 'green', pattern: 'sash', accent: 'brown', helmet: 'black', breeches: 'beige', cloth: 'green', skin: 's5', hair: 'dark', hairStyle: 'plait', height: 'tall', build: 'medium' },
  },
  {
    name: 'Candy',
    rider: { silks: 'pink', pattern: 'spots', accent: 'white', helmet: 'purple', breeches: 'white', cloth: 'pink', skin: 's3', hair: 'pink', hairStyle: 'long', height: 'medium', build: 'slim' },
  },
  {
    name: 'Old hand',
    rider: { silks: 'brown', pattern: 'quartered', accent: 'orange', helmet: 'black', breeches: 'beige', cloth: 'brown', skin: 's2', hair: 'grey', hairStyle: 'short', height: 'tall', build: 'broad' },
  },
];

function pick<T extends string>(v: unknown, list: readonly T[], fallback: T): T {
  return typeof v === 'string' && (list as readonly string[]).includes(v) ? (v as T) : fallback;
}

/** A valid rider from anything (bad or missing parts become the default). */
export function clampRider(raw: unknown): RiderChoice {
  const r = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Record<keyof RiderChoice, unknown>>;
  const d = DEFAULT_RIDER;
  return {
    silks: pick(r.silks, COLOUR_IDS, d.silks),
    pattern: pick(r.pattern, PATTERNS, d.pattern),
    accent: pick(r.accent, COLOUR_IDS, d.accent),
    helmet: pick(r.helmet, COLOUR_IDS, d.helmet),
    breeches: pick(r.breeches, COLOUR_IDS, d.breeches),
    cloth: pick(r.cloth, COLOUR_IDS, d.cloth),
    skin: pick(r.skin, SKIN_IDS, d.skin),
    hair: pick(r.hair, HAIR_COLOUR_IDS, d.hair),
    hairStyle: pick(r.hairStyle, HAIR_STYLES, d.hairStyle),
    height: pick(r.height, HEIGHTS, d.height),
    build: pick(r.build, BUILDS, d.build),
  };
}

export function sameRider(a: RiderChoice, b: RiderChoice): boolean {
  return (Object.keys(a) as (keyof RiderChoice)[]).every((k) => a[k] === b[k]);
}

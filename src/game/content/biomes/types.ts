import type { TextureName } from '../../textures';

type RGB = [number, number, number];

/** How a biome looks: ground, sky, light and the scenery beyond the field. */
export interface BiomeLook {
  /** Field texture, and the two shades (multiplying it) its patches blend between. */
  ground: TextureName;
  shadeA: RGB;
  shadeB: RGB;
  /** Mown lane stripes and its border (multiplying the ground texture). */
  laneLight: RGB;
  laneDark: RGB;
  laneBorder: RGB;
  /** Cliff face (multiplying the ground texture). */
  rock: RGB;
  /** Sky at the horizon (also the fog) and overhead; the far and near hill bands; cloud glow. */
  haze: string;
  zenith: string;
  farHills: string;
  nearHills: string;
  clouds: string;
  /** Light from the sky and bounced off the ground; the sun's colour. */
  skyLight: string;
  groundLight: string;
  sun: string;
  /** Fog starts and is full at these distances (m). */
  fog: [number, number];
  /** Scenery beyond the field (prop ids; repeat one to make it more common), and how much (× quality). */
  decorTrees: string[];
  decorBush: string | null;
  decorRock: string;
  decorAmount: number;
  /** Grass tufts on the field: colours, how many (× quality), and whether flowers grow. */
  grass: { root: string; tip: string; amount: number; flowers: boolean };
}

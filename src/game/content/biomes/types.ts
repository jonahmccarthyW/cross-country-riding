import type { GroundName } from '../../textures';

type RGB = [number, number, number];

/** How a biome looks: ground, sky, light and the scenery beyond the field. */
export interface BiomeLook {
  /** Field texture, and the two shades (multiplying it) its patches blend between. */
  ground: GroundName;
  shadeA: RGB;
  shadeB: RGB;
  /** Bare or worn ground showing through here and there. */
  shadeC: RGB;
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
  /** The hills beyond the field and on the skyline: how high (1 = gentle country), and round (0) to craggy (1). */
  hills: { height: number; jagged: number };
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
  /** Grass tufts on the field: colours, how many (× quality). */
  grass: { root: string; tip: string; amount: number };
  /** Other plants on the ground (looks in content/props), and how many per metre of course (× quality). */
  undergrowth: { type: string; perMetre: number }[];
  /** Plants set out at both ends of every fence (looks in content/props): how many each end, and their size. */
  dressing: { type: string; count: number; scale: [number, number] }[];
  /** Buildings and camps beyond the field: groups of scenery models (a rock is a whole crag), and how many groups per km. */
  landmarks: { groups: string[][]; perKm: number };
  /** Farm fences along stretches of the field's edge. */
  edgeFence?: boolean;
  /** Snow lies on everything. */
  snow: boolean;
}

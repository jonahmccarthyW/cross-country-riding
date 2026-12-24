// Time of day and weather: how each one changes a biome's sky, light and fog. To add one, add its id to
// SKY_IDS (shared/settings.ts) and its look here.
import * as THREE from 'three';
import type { SkyId } from '../../../shared/settings';
import type { Course } from '../../sim/course';
import { BIOME_LOOKS, type BiomeLook } from './biomes';

interface Sky {
  /** From the ground towards the sun or moon. The camera looks along +z. */
  sunDir: [number, number, number];
  /** Strength of the sun or moon, and of the light from the whole sky. */
  sunLight: number;
  skyLightLevel: number;
  /** How strong the glow round the sun is (0 = hidden). */
  glow: number;
  /** Brightness of things that take no light, such as dust and birds. */
  unlit: number;
  cloudColour: string;
  stars: boolean;
  rain: boolean;
  birds: boolean;
}

/** Everything about how a course looks: its biome, under its sky. */
export type CourseLook = BiomeLook & Sky;

const DAY: Sky = { sunDir: [0.45, 0.8, -0.4], sunLight: 2.7, skyLightLevel: 0.95, glow: 1, unlit: 1, cloudColour: '#ffffff', stars: false, rain: false, birds: true };

const mix = (a: string, b: string, t: number): string => `#${new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString()}`;

/** The biome's own colours, taken `t` of the way to these. */
const tint = (l: BiomeLook, t: number, to: { haze: string; zenith: string; hills: string; clouds: string }) => ({
  haze: mix(l.haze, to.haze, t),
  zenith: mix(l.zenith, to.zenith, t),
  farHills: mix(l.farHills, to.hills, t),
  nearHills: mix(l.nearHills, to.hills, t),
  clouds: mix(l.clouds, to.clouds, t),
});

const SKIES: Record<SkyId, (l: BiomeLook) => CourseLook> = {
  day: (l) => ({ ...l, ...DAY }),
  // Riding towards a low sun.
  sunset: (l) => ({
    ...l,
    ...DAY,
    ...tint(l, 0.85, { haze: '#f2a878', zenith: '#4d5c9c', hills: '#7d5a78', clouds: '#c96f62' }),
    sunDir: [0.5, 0.32, 0.8],
    sunLight: 2.6,
    sun: '#ffa257',
    skyLight: '#ffd2bd',
    groundLight: mix(l.groundLight, '#8a5a4a', 0.5),
    skyLightLevel: 1.5,
    unlit: 0.8,
    cloudColour: '#ffc9a6',
  }),
  // A bright moon, so the fences still show.
  night: (l) => ({
    ...l,
    ...DAY,
    ...tint(l, 0.95, { haze: '#1c2944', zenith: '#070d20', hills: '#111b30', clouds: '#141d33' }),
    sunDir: [0.4, 0.62, 0.55],
    sunLight: 1.1,
    sun: '#b4c8ff',
    skyLight: '#7d95d6',
    groundLight: '#2c3a55',
    skyLightLevel: 1.1,
    glow: 0.8,
    unlit: 0.3,
    cloudColour: '#5c6a8c',
    stars: true,
    birds: false,
  }),
  rain: (l) => ({
    ...l,
    ...DAY,
    ...tint(l, 0.85, { haze: '#98a3aa', zenith: '#5f6b75', hills: '#76838a', clouds: '#59626b' }),
    fog: [l.fog[0] * 0.5, l.fog[1] * 0.7],
    sun: '#dfe7ee',
    sunLight: 0.7,
    skyLight: '#cfdbe4',
    skyLightLevel: 1.7,
    glow: 0,
    unlit: 0.75,
    cloudColour: '#8b949c',
    rain: true,
    birds: false,
  }),
  // Thick enough that the next fence looms out of it, with time to see it at a gallop.
  fog: (l) => {
    const haze = mix(l.haze, '#c9d1d4', 0.8);
    return { ...l, ...DAY, haze, zenith: mix(haze, '#a9b6be', 0.5), farHills: haze, nearHills: haze, clouds: haze, fog: [10, 105], sun: '#fff6e6', sunLight: 0.8, skyLight: '#e6edf0', skyLightLevel: 1.8, glow: 0.25, unlit: 0.9, cloudColour: haze, birds: false };
  },
};

const made = new Map<string, CourseLook>();

/** How this course looks (the same object every time, so it's safe to build things from). */
export function courseLook(course: Pick<Course, 'biome' | 'sky'>): CourseLook {
  const key = `${course.biome}:${course.sky}`;
  let look = made.get(key);
  if (!look) made.set(key, (look = SKIES[course.sky](BIOME_LOOKS[course.biome])));
  return look;
}

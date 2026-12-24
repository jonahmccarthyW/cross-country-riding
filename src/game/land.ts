// The lie of the land as it looks: the sim's ground where you ride, and beyond that hills, rising on both
// sides and past both ends of the course. The horse never gets that far, so the sim doesn't know of them.
import { smoothstep } from '../sim/math';
import { centerX, terrainY, type Course } from '../sim/course';
import { BIOME_LOOKS } from './content/biomes';

/** The hills start this far outside the field (m), or past the end of the course, and take this long to rise. */
const FROM = 30;
const PAST_END = 130;
const RISE = 190;

export function landY(course: Course, x: number, z: number): number {
  const y = terrainY(course, x, z);
  const across = x - centerX(course, z);
  const side = smoothstep((Math.abs(across) - course.halfWidth - FROM) / RISE);
  const end = smoothstep((Math.max(z - course.length, -z) - PAST_END) / RISE);
  let up = 1 - (1 - side) * (1 - end);
  if (up === 0) return y;
  // Nothing rises beyond a cliff.
  if (course.cliffSide !== 0) up *= 1 - smoothstep((across * course.cliffSide + 10) / course.halfWidth);
  const { height, jagged } = BIOME_LOOKS[course.biome].hills;
  const s = course.seed % 100;
  const round = 0.5 + 0.28 * Math.sin(z * 0.017 + s + 1.3 * Math.sin(x * 0.011)) + 0.22 * Math.sin(x * 0.021 - z * 0.012 + s * 2);
  const ridge = (1 - Math.abs(Math.sin(z * 0.023 + x * 0.013 + s))) * (0.6 + 0.4 * Math.sin(z * 0.061 - x * 0.047));
  return y + up * height * (10 + 24 * (round + (ridge - round) * jagged * 0.7));
}

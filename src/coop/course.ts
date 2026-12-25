// The course for one stage of a mission: straight, with fences on the way in and out, and none where the fight is
// (a horse can't be refusing one with a friend pinned).
import { BARRIER, COOP_LENGTH, JUMPS_AT, poolOf, type Stage } from '../../shared/coop';
import { type Course, generateCourse, placeFence } from '../sim/course';
import { BIOMES } from '../sim/content/biomes';
import { MOB_LOOKS } from './mobs';

/** Trees and rocks stand this near the field's edge (m), clear of the mobs. */
const EDGE = 5;
/** Width of the fences (m): there's room to go round, if you must. */
const FENCE_WIDTH = 9;
/** The crowd only stands past the gate (m), out of the fight. */
const CROWD_FROM = BARRIER + 20;

export function stageCourse(seed: number, stage: Stage): Course {
  const { biome, sky, halfWidth, built } = stage;
  const { features } = BIOMES[biome];
  const course = generateCourse(
    seed,
    { kind: 'xc', length: COOP_LENGTH, obstacles: 1, curves: 0, hills: 1, biome, sky },
    {
      ...features,
      halfWidth,
      rivers: 0,
      patches: [],
      animals: [],
      props: built === 'castle' ? [] : features.props.map((p) => ({ ...p, perKm: p.perKm * 0.6, near: halfWidth - EDGE, far: halfWidth - 1 })),
    },
  );
  course.obstacles = JUMPS_AT.map((z, i) => placeFence(course, stage.jumps[i % stage.jumps.length], z, FENCE_WIDTH));
  course.checkpoints = [];
  course.animals = course.animals.filter((a) => a.z > CROWD_FROM);
  // First, so a mob's number is its place among the race's animals.
  course.animals.unshift(...poolOf(stage).map((type, i) => ({ type, x: 0, z: -50, heading: 0, group: -1 - i, remote: true, size: MOB_LOOKS[type].size })));
  return course;
}

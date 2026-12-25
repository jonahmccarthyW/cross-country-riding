// The course for one stage of a mission: straight, with room to fight and no fences (a horse can't be refusing one with a friend pinned).
import { COOP_LENGTH, poolOf, type Stage } from '../../shared/coop';
import { type Course, generateCourse } from '../sim/course';
import { BIOMES } from '../sim/content/biomes';
import { MOB_LOOKS } from './mobs';

/** Trees and rocks stand this near the field's edge (m), clear of the mobs. */
const EDGE = 5;

export function stageCourse(seed: number, stage: Stage): Course {
  const { biome, sky, halfWidth } = stage;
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
      props: features.props.map((p) => ({ ...p, perKm: p.perKm * 0.6, near: halfWidth - EDGE, far: halfWidth - 1 })),
    },
  );
  course.obstacles = [];
  course.checkpoints = [];
  // First, so a mob's number is its place among the race's animals.
  course.animals.unshift(...poolOf(stage).map((type, i) => ({ type, x: 0, z: -50, heading: 0, group: -1 - i, remote: true, size: MOB_LOOKS[type].size })));
  return course;
}

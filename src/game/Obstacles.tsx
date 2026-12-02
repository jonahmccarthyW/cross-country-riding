// Fences, each drawn by its look in content/obstacles. Sizes match the sim exactly.
import type { Course } from '../sim/course';
import { OBSTACLE_LOOKS } from './content/obstacles';
import { Flags, type Look } from './content/obstacles/parts';
import type { QualitySettings } from './quality';

export function Obstacles({ course, quality }: { course: Course; quality: QualitySettings }) {
  const xc = course.kind === 'xc';
  const look: Look = { shadows: quality.shadows };
  return (
    <group>
      {course.obstacles.map((o, i) => {
        const def = OBSTACLE_LOOKS[o.type];
        if (!def) return null;
        const mid = o.z + o.depth / 2;
        const w = xc ? o.width : o.width + 0.3;
        const top = def.top ? def.top(o) : Math.max(o.height, 0.5);
        return (
          <group key={i} position={[o.cx, o.base, mid]}>
            <def.Mesh o={o} w={w} look={look} />
            {xc && (
              <group position={[0, 0, -o.depth / 2]}>
                <Flags w={w} top={top} look={look} />
              </group>
            )}
          </group>
        );
      })}
    </group>
  );
}

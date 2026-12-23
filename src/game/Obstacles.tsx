// Fences, each drawn by its look in content/obstacles. Sizes match the sim exactly.
import { useMemo } from 'react';
import * as THREE from 'three';
import { OBSTACLES } from '../sim/content/obstacles';
import { terrainY, type Course } from '../sim/course';
import { OBSTACLE_LOOKS } from './content/obstacles';
import { Flags, type Look } from './content/obstacles/parts';
import type { QualitySettings } from './quality';

/**
 * Route choices: a white rope on the ground from the direct fence's flag out to the long way's, so
 * you can see they're two ways over the same fence.
 */
function routeRopes(course: Course): THREE.BufferGeometry | null {
  const positions: number[] = [];
  const indices: number[] = [];
  for (const long of course.obstacles) {
    if (long.option !== 'long') continue;
    const direct = course.obstacles.find((o) => o.group === long.group && o.option === 'direct');
    if (!direct) continue;
    const dir = Math.sign(long.cx - direct.cx);
    const x0 = direct.cx + dir * (direct.width / 2 + 0.35);
    const x1 = long.cx - dir * (long.width / 2 + 0.35);
    const z = long.z;
    const n = Math.max(2, Math.ceil(Math.abs(x1 - x0)));
    const first = positions.length / 3;
    for (let k = 0; k <= n; k++) {
      const x = x0 + ((x1 - x0) * k) / n;
      const y = terrainY(course, x, z) + 0.06;
      positions.push(x, y, z - 0.05, x, y, z + 0.05);
      if (k > 0) {
        const a = first + (k - 1) * 2;
        indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
      }
    }
  }
  if (positions.length === 0) return null;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function Obstacles({ course, quality }: { course: Course; quality: QualitySettings }) {
  const xc = course.kind === 'xc';
  const look: Look = { shadows: quality.shadows };
  const ropes = useMemo(() => routeRopes(course), [course]);
  return (
    <group>
      {ropes && (
        <mesh geometry={ropes}>
          <meshLambertMaterial color="#f4f4f0" side={THREE.DoubleSide} />
        </mesh>
      )}
      {course.obstacles.map((o, i) => {
        const def = OBSTACLE_LOOKS[o.type];
        if (!def) return null;
        const mid = o.z + o.depth / 2;
        const w = xc ? o.width : o.width + 0.3;
        const top = def.top ? def.top(o) : Math.max(o.height, 0.5);
        return (
          <group key={i} position={[o.cx, o.base, mid]}>
            <def.Mesh o={o} w={w} look={look} />
            {xc && OBSTACLES[o.type]?.flagged !== false && (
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

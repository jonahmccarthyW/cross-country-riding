// Fences, each drawn by its look in content/obstacles. Sizes match the sim exactly.
import { useMemo } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { OBSTACLES } from '../sim/content/obstacles';
import { acrossFence, fencePoint, groundY, type Course } from '../sim/course';
import { fenceCards, OBSTACLE_LOOKS } from './content/obstacles';
import { Flags, type Look } from './content/obstacles/parts';
import type { QualitySettings } from './quality';
import { tex } from './textures';
import { bandAcross, bandGeometry, GroundMaterial, patchGeometry } from './Track';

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
    const dir = Math.sign(acrossFence(direct, long.cx, long.z));
    const from = fencePoint(direct, dir * (direct.width / 2 + 0.35), direct.z + direct.depth / 2);
    const to = fencePoint(long, -dir * (long.width / 2 + 0.35), long.z + long.depth / 2);
    bandAcross(course, from, to, 0.1, positions, indices);
  }
  return positions.length > 0 ? bandGeometry(positions, indices) : null;
}

/** Bare earth where horses take off and land, at every cross-country fence. */
function wornEarth(course: Course): THREE.BufferGeometry | null {
  if (course.kind !== 'xc') return null;
  const patches = course.obstacles
    .filter((o) => OBSTACLES[o.type].flagged !== false)
    .flatMap((o) =>
      [o.z - 2.8, o.z + o.depth + 2.8].map((z) => {
        const at = fencePoint(o, 0, z);
        return patchGeometry(course, at.x, at.z, o.width * 0.4, 2.1, o.turn, groundY);
      }),
    );
  return patches.length > 0 ? mergeGeometries(patches) : null;
}

export function Obstacles({ course, quality }: { course: Course; quality: QualitySettings }) {
  const xc = course.kind === 'xc';
  const look: Look = { shadows: quality.shadows, simple: !quality.detail };
  const ropes = useMemo(() => routeRopes(course), [course]);
  const worn = useMemo(() => wornEarth(course), [course]);
  const cards = fenceCards(course);
  return (
    <group>
      {worn && (
        <mesh geometry={worn} receiveShadow={quality.shadows}>
          <GroundMaterial layer={2} map={tex('earth')} color="#d8c4a4" vertexColors transparent opacity={0.8} depthWrite={false} />
        </mesh>
      )}
      {ropes && (
        <mesh geometry={ropes}>
          <meshLambertMaterial color="#f4f4f0" side={THREE.DoubleSide} />
        </mesh>
      )}
      {course.obstacles.map((o, i) => {
        const def = OBSTACLE_LOOKS[o.type];
        const { Mesh } = cards[i].style;
        const mid = o.z + o.depth / 2;
        const w = xc ? o.width : o.width + 0.3;
        const top = def.top ? def.top(o) : Math.max(o.height, 0.5);
        return (
          <group key={i} position={[o.cx, o.base, mid]} rotation-y={o.turn}>
            <Mesh o={o} w={w} look={look} />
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

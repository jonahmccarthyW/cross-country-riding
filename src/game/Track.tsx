import { useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import type { ThreeElements } from '@react-three/fiber';
import * as THREE from 'three';
import { centerX, FINISH_HALF_WIDTH, terrainY, type Course } from '../sim/course';
import type { QualitySettings } from './quality';
import type { BiomeLook } from './content/biomes';
import { courseLook } from './content/skies';
import { PATCH_LOOKS } from './content/patches';
import { landY } from './land';
import { NOISE } from './noise';
import { tex, type GroundName } from './textures';
import { clamp01 } from '../sim/math';

const SAMPLE = 2; // metres between track samples
const POST_SPACING = 5;
const RAIL_GAP = 0.15; // steeplechase rails sit just outside the track edge

const Z_BEFORE = 40;
const Z_AFTER = 80;

/** Metres per repeat of the ground textures. */
export const GRASS_TILE = 3;
const DIRT_TILE = 3;

/**
 * Stops the ground repeating like tiles: it changes over, patch by patch, between the picture and the same
 * picture turned, with a bigger one mixed in further off; and it's lighter and darker over whole stretches.
 * With WORN, soil shows through where the turf has gone. SIMPLE leaves most of it out, for slower phones.
 */
function groundShader(this: THREE.Material, s: Parameters<THREE.Material['onBeforeCompile']>[0]): void {
  if (this.defines?.WORN !== undefined) s.uniforms.soil = { value: tex('dirt') };
  s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${NOISE}\nuniform sampler2D soil;`).replace(
    '#include <map_fragment>',
    `#ifdef USE_MAP
      #ifdef SIMPLE
        vec4 near = texture2D(map, vMapUv);
      #else
        vec4 turned = texture2D(map, mat2(0.6, 0.8, -0.8, 0.6) * vMapUv * 0.83 + 0.37);
        vec4 near = mix(texture2D(map, vMapUv), turned, smoothstep(0.42, 0.58, cloudy(vec3(vMapUv * 0.6, 3.0))));
      #endif
      vec4 broad = texture2D(map, mat2(0.8, 0.6, -0.6, 0.8) * vMapUv * 0.17);
      vec3 ground = mix(near, broad, 0.15 + 0.4 * smoothstep(12.0, 90.0, vViewPosition.z)).rgb;
      ground *= mix(vec3(0.84, 0.88, 0.86), vec3(1.16, 1.11, 1.0), cloudy(vec3(vMapUv * 0.09, 5.0)));
      #ifdef WORN
        float bare = cloudy(vec3(vMapUv * 0.22, 1.0)) + 0.35 * cloudy(vec3(vMapUv * 1.3, 2.0)) - 0.6 * dot(near.rgb, vec3(0.33));
        ground = mix(ground, texture2D(soil, vMapUv).rgb, smoothstep(0.86, 0.96, bare));
      #endif
      diffuseColor.rgb *= ground;
    #endif`,
  );
}

/** A ground's picture and, on High graphics, its bumps, to spread on a GroundMaterial. */
export const surface = (name: GroundName, quality: QualitySettings, rx = 1, ry = 1) => ({ map: tex(name, rx, ry), normalMap: quality.detail ? tex(`${name}Bumps`, rx, ry) : null, simple: !quality.detail });

/**
 * The material of every ground surface. `layer`: how many surfaces lie under it. Each layer is drawn as
 * if a touch nearer, so they never flicker through each other. `worn`: soil shows through here and there.
 * `simple`: quicker to draw.
 */
export function GroundMaterial({ layer = 0, worn = false, simple = false, ...props }: { layer?: number; worn?: boolean; simple?: boolean } & ThreeElements['meshLambertMaterial']) {
  const defines = simple ? { SIMPLE: '' } : worn ? { WORN: '' } : {};
  // A new material when they change: its shader is only made once.
  return <meshLambertMaterial key={Object.keys(defines).join()} onBeforeCompile={groundShader} defines={defines} polygonOffset={layer > 0} polygonOffsetFactor={-layer} polygonOffsetUnits={-layer * 4} {...props} />;
}

type Place = { x: number; z: number };

/** A thin band on the ground from one place to another across the course, `depth` wide. Adds to `positions` and `indices`. */
export function bandAcross(course: Course, from: Place, to: Place, depth: number, positions: number[], indices: number[]): void {
  const long = Math.hypot(to.x - from.x, to.z - from.z);
  const n = Math.max(2, Math.ceil(long));
  // Half its width, at right angles to it: along the course, whichever way round the ends are.
  const half = (Math.sign(to.x - from.x) * depth) / 2 / long;
  const ox = (from.z - to.z) * half;
  const oz = (to.x - from.x) * half;
  const first = positions.length / 3;
  for (let k = 0; k <= n; k++) {
    for (const side of [-1, 1]) {
      const x = from.x + ((to.x - from.x) * k) / n + ox * side;
      const z = from.z + ((to.z - from.z) * k) / n + oz * side;
      positions.push(x, terrainY(course, x, z) + 0.06, z);
    }
    if (k > 0) {
      const a = first + (k - 1) * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  }
}

export function bandGeometry(positions: number[], indices: number[]): THREE.BufferGeometry {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Strip along the centreline: one vertex per lateral offset per sample, each lifted `lift` above the
 * natural terrain. Each column has a colour and alpha (soft edges). UVs are in metres / tile.
 */
function strip(course: Course, columns: { off: number; color: [number, number, number]; alpha: number }[], lift: number, tile: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const cols = columns.length;
  let row = 0;
  for (let z = -Z_BEFORE; z <= course.length + Z_AFTER; z += SAMPLE) {
    const cx = centerX(course, z);
    for (const c of columns) {
      const x = cx + c.off;
      positions.push(x, terrainY(course, x, z) + lift, z);
      uvs.push(x / tile, z / tile);
      colors.push(...c.color, c.alpha);
    }
    if (row > 0) {
      for (let c = 0; c < cols - 1; c++) {
        const a = (row - 1) * cols + c;
        const b = a + cols;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    row++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Vertical rail plank at lateral offset `off`, from `y0` to `y1` above the terrain. UVs run along the rail. */
function rail(course: Course, off: number, y0: number, y1: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let n = 0;
  for (let z = -Z_BEFORE; z <= course.length + Z_AFTER; z += SAMPLE) {
    const x = centerX(course, z) + off;
    const g = terrainY(course, x, z);
    positions.push(x, g + y1, z, x, g + y0, z);
    uvs.push(z / 3, 1, z / 3, 0);
    if (n > 0) {
      const i = (n - 1) * 2;
      indices.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
    }
    n++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}


// Field columns (offsets from the route): fine near the lane, coarser further out. The lane's own
// columns are among them and rows are every SAMPLE metres, so the lane sits exactly on the field.
const FIELD_ENDS = 380; // how far it goes past both ends of the course (m)
const FIELD_OFFSETS = (() => {
  const half = [0, 1, 2, 3, 4, 5, 6.5, 8, 10, 12, 15, 18, 22, 26, 30, 35, 40, 44, 46, 50, 57, 66, 78, 92, 110, 130, 150, 170, 190, 215, 240, 270, 300, 340, 390];
  return [...half.slice(1).reverse().map((x) => -x), ...half];
})();

/** The rolling field, following the route, and the hills round it, with patchy shades over the ground's picture. */
function terrainGeometry(course: Course, look: BiomeLook): THREE.BufferGeometry {
  const shadeA = new THREE.Color(...look.shadeA);
  const shadeB = new THREE.Color(...look.shadeB);
  const shadeC = new THREE.Color(...look.shadeC);
  const rock = new THREE.Color(...look.rock);
  const cols = FIELD_OFFSETS.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const c = new THREE.Color();
  let row = 0;
  for (let z = -FIELD_ENDS; z <= course.length + FIELD_ENDS; z += SAMPLE) {
    const cx = centerX(course, z);
    for (let i = 0; i < cols; i++) {
      const x = cx + FIELD_OFFSETS[i];
      const y = landY(course, x, z);
      positions.push(x, y, z);
      uvs.push(x / GRASS_TILE, z / GRASS_TILE);
      const patch = 0.5 + 0.25 * Math.sin(x * 0.045 + z * 0.031) + 0.2 * Math.sin(x * 0.13 - z * 0.09) + Math.min(y, 12) * 0.03;
      c.copy(shadeA).lerp(shadeB, clamp01(patch));
      // Worn patches: irregular islands, more of them on the high ground.
      const worn = Math.sin(x * 0.11 + 1.7 * Math.sin(z * 0.053)) * Math.sin(z * 0.087 + 1.3 * Math.sin(x * 0.071)) + 0.25 * Math.sin(x * 0.43 + z * 0.37) + Math.min(y, 12) * 0.02;
      c.lerp(shadeC, THREE.MathUtils.smoothstep(worn, 0.45, 0.95) * 0.75);
      // Bare rock down a cliff face.
      if (course.cliffSide !== 0 && FIELD_OFFSETS[i] * course.cliffSide > course.halfWidth + 0.5) c.copy(rock);
      colors.push(c.r, c.g, c.b);
    }
    if (row > 0) {
      for (let i = 0; i < cols - 1; i++) {
        const a = (row - 1) * cols + i;
        const b = a + cols;
        indices.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    row++;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/** Instanced posts at lateral offsets ±off, standing on the terrain. */
function Posts({ course, off, height, color, map, shadows }: { course: Course; off: number; height: number; color: string; map?: THREE.Texture; shadows: boolean }) {
  const count = Math.floor((course.length + Z_BEFORE + Z_AFTER) / POST_SPACING) * 2;
  const ref = useRef<THREE.InstancedMesh>(null);
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new THREE.Matrix4();
    let i = 0;
    for (let z = -Z_BEFORE; i < count; z += POST_SPACING) {
      const cx = centerX(course, z);
      for (const side of [1, -1]) {
        const x = cx + side * off;
        m.makeTranslation(x, terrainY(course, x, z) + height / 2, z);
        mesh.setMatrixAt(i++, m);
      }
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [course, count, off, height]);
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} castShadow={shadows} receiveShadow={shadows}>
      <boxGeometry args={[0.12, height, 0.12]} />
      <meshLambertMaterial color={color} map={map} />
    </instancedMesh>
  );
}

function StartFinish({ course, halfSpan, shadows }: { course: Course; halfSpan: number; shadows: boolean }) {
  const fz = course.length;
  const fx = centerX(course, fz);
  const lines = useMemo(() => {
    const positions: number[] = [];
    const indices: number[] = [];
    bandAcross(course, { x: -halfSpan, z: 0 }, { x: halfSpan, z: 0 }, 0.4, positions, indices);
    bandAcross(course, { x: fx - halfSpan, z: fz }, { x: fx + halfSpan, z: fz }, 0.6, positions, indices);
    return bandGeometry(positions, indices);
  }, [course, halfSpan, fx, fz]);
  const fy = terrainY(course, fx, fz);
  return (
    <group>
      <mesh geometry={lines}>
        <GroundMaterial layer={3} color="#ffffff" />
      </mesh>
      <group position={[fx, fy, fz]}>
        {[-1, 1].map((side) => (
          <mesh key={side} position={[side * (halfSpan + 0.45), 0.75, 0]} castShadow={shadows}>
            {/* Down into the ground, wherever it slopes to. */}
            <boxGeometry args={[0.25, 5.5, 0.25]} />
            <meshLambertMaterial color="#222222" />
          </mesh>
        ))}
        <mesh position={[0, 3.5, 0]} castShadow={shadows}>
          <boxGeometry args={[halfSpan * 2 + 1.15, 0.7, 0.15]} />
          <meshLambertMaterial color="#d62f2f" />
        </mesh>
      </group>
    </group>
  );
}

/**
 * A disc that follows the ground (`height`), for ice, mud or worn earth. `rz`: its size along the
 * course, if it isn't round, which way it's turned. Its vertex colours fade out at the edge, for materials that use them.
 */
export function patchGeometry(course: Course, cx: number, cz: number, r: number, rz = r, turn = 0, height = terrainY): THREE.BufferGeometry {
  const RINGS = 4;
  const SEGS = 20;
  const positions: number[] = [cx, height(course, cx, cz) + 0.05, cz];
  const colors: number[] = [1, 1, 1, 1];
  const indices: number[] = [];
  for (let ring = 1; ring <= RINGS; ring++) {
    const out = ring / RINGS;
    for (let k = 0; k < SEGS; k++) {
      const a = (k / SEGS) * Math.PI * 2;
      // A wobbly edge, so patches don't look like perfect circles.
      const wob = ring === RINGS ? 1 + 0.12 * Math.sin(a * 3 + cx) + 0.08 * Math.sin(a * 5 + cz) : 1;
      const across = Math.cos(a) * r * out * wob;
      const along = Math.sin(a) * rz * out * wob;
      const x = cx + across * Math.cos(turn) + along * Math.sin(turn);
      const z = cz - across * Math.sin(turn) + along * Math.cos(turn);
      positions.push(x, height(course, x, z) + 0.05, z);
      colors.push(1, 1, 1, ring === RINGS ? 0 : 1);
    }
  }
  const at = (ring: number, k: number) => (ring === 0 ? 0 : 1 + (ring - 1) * SEGS + (k % SEGS));
  for (let k = 0; k < SEGS; k++) indices.push(0, at(1, k + 1), at(1, k));
  for (let ring = 1; ring < RINGS; ring++) {
    for (let k = 0; k < SEGS; k++) indices.push(at(ring, k), at(ring, k + 1), at(ring + 1, k), at(ring, k + 1), at(ring + 1, k + 1), at(ring + 1, k));
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(positions.flatMap((_, i) => (i % 3 === 0 ? [positions[i] / 2, positions[i + 2] / 2] : [])), 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function Patches({ course }: { course: Course }) {
  const geos = useMemo(() => course.patches.map((p) => ({ p, geo: patchGeometry(course, p.x, p.z, p.r) })), [course]);
  return (
    <group>
      {geos.map(({ p, geo }, i) => {
        const look = PATCH_LOOKS[p.type];
        if (!look) return null;
        return (
          <mesh key={i} geometry={geo} receiveShadow>
            <meshPhongMaterial color={look.colour} shininess={look.shininess} transparent opacity={look.opacity} depthWrite={false} polygonOffset polygonOffsetFactor={-2} polygonOffsetUnits={-8} />
          </mesh>
        );
      })}
    </group>
  );
}

/** Checkpoints: a yellow post with a flag each side of the lane. */
function Checkpoints({ course, shadows }: { course: Course; shadows: boolean }) {
  return (
    <group>
      {course.checkpoints.flatMap((z) =>
        [-1, 1].map((side) => {
          const x = centerX(course, z) + side * 5.6;
          const y = terrainY(course, x, z);
          return (
            <group key={`${z}:${side}`} position={[x, y, z]}>
              <mesh position-y={0.9} castShadow={shadows}>
                <boxGeometry args={[0.12, 1.8, 0.12]} />
                <meshLambertMaterial color="#f2c230" />
              </mesh>
              <mesh position={[-side * 0.3, 1.55, 0]} castShadow={shadows}>
                <boxGeometry args={[0.5, 0.35, 0.03]} />
                <meshLambertMaterial color="#222222" side={THREE.DoubleSide} />
              </mesh>
            </group>
          );
        }),
      )}
    </group>
  );
}

/** Frees shapes made for one course when it's replaced. */
function useFreed(geos: Record<string, THREE.BufferGeometry | THREE.BufferGeometry[]>): void {
  useEffect(() => () => Object.values(geos).flat().forEach((g) => g.dispose()), [geos]);
}

const WHITE3: [number, number, number] = [1, 1, 1];

function SteeplechaseTrack({ course, quality }: { course: Course; quality: QualitySettings }) {
  const hw = course.halfWidth;
  const railX = hw + RAIL_GAP;
  const sh = quality.shadows;
  const look = courseLook(course);
  const geos = useMemo(
    () => ({
      field: terrainGeometry(course, look),
      // Dirt track (solid), with edges that fade into the grass over a metre and a bit.
      surface: strip(
        course,
        [
          { off: -hw + 0.2, color: WHITE3, alpha: 1 },
          { off: hw - 0.2, color: WHITE3, alpha: 1 },
        ],
        0.02,
        DIRT_TILE,
      ),
      edges: [-1, 1].map((side) =>
        strip(
          course,
          [
            { off: side * (hw - 0.2), color: WHITE3, alpha: 1 },
            { off: side * (hw + 1.3), color: WHITE3, alpha: 0 },
          ].sort((a, b) => a.off - b.off),
          0.02,
          DIRT_TILE,
        ),
      ),
      rails: [
        rail(course, railX, 0.85, 1.0),
        rail(course, railX, 0.4, 0.5),
        rail(course, -railX, 0.85, 1.0),
        rail(course, -railX, 0.4, 0.5),
      ],
    }),
    [course, look, hw, railX],
  );
  useFreed(geos);
  return (
    <group>
      <mesh geometry={geos.field} receiveShadow={sh}>
        <GroundMaterial worn={look.ground === 'grass'} {...surface(look.ground, quality)} vertexColors />
      </mesh>
      <mesh geometry={geos.surface} receiveShadow={sh}>
        <GroundMaterial layer={1} {...surface('dirt', quality)} />
      </mesh>
      {geos.edges.map((g, i) => (
        <mesh key={i} geometry={g} receiveShadow={sh}>
          <GroundMaterial layer={1} {...surface('dirt', quality)} vertexColors transparent depthWrite={false} />
        </mesh>
      ))}
      {geos.rails.map((g, i) => (
        <mesh key={i} geometry={g} castShadow={sh} receiveShadow={sh}>
          <meshLambertMaterial color="#f4f4f4" side={THREE.DoubleSide} />
        </mesh>
      ))}
      <Posts course={course} off={railX} height={1.1} color="#e8e8e8" shadows={sh} />
      <StartFinish course={course} halfSpan={FINISH_HALF_WIDTH} shadows={sh} />
    </group>
  );
}

function CrossCountryField({ course, quality }: { course: Course; quality: QualitySettings }) {
  const edge = course.halfWidth;
  const sh = quality.shadows;
  const look = courseLook(course);
  const ground = look.ground;
  const geos = useMemo(() => {
    // Mown lane: stands out from the field (bright lime on grass), with stripes along it and a
    // darker border at each edge.
    const light = look.laneLight;
    const dark = look.laneDark;
    const border = look.laneBorder;
    const middle = light.map((v, i) => (v + dark[i]) / 2) as [number, number, number];
    return {
      terrain: terrainGeometry(course, look),
      lane: strip(
        course,
        [
          // A column wherever the field has one, or its bumps would come through.
          { off: -4, color: dark, alpha: 1 },
          { off: -3, color: middle, alpha: 1 },
          { off: -2, color: light, alpha: 1 },
          { off: -1, color: middle, alpha: 1 },
          { off: 0, color: dark, alpha: 1 },
          { off: 1, color: middle, alpha: 1 },
          { off: 2, color: light, alpha: 1 },
          { off: 3, color: middle, alpha: 1 },
          { off: 4, color: dark, alpha: 1 },
        ],
        0.04,
        GRASS_TILE,
      ),
      laneEdges: [
        strip(course, [{ off: -5, color: border, alpha: 0 }, { off: -4.5, color: border, alpha: 0.9 }, { off: -4, color: dark, alpha: 1 }], 0.04, GRASS_TILE),
        strip(course, [{ off: 4, color: dark, alpha: 1 }, { off: 4.5, color: border, alpha: 0.9 }, { off: 5, color: border, alpha: 0 }], 0.04, GRASS_TILE),
      ],
      // Rails along both field edges, except a cliff edge.
      rails: [1, -1].filter((side) => side !== course.cliffSide).flatMap((side) => [rail(course, side * edge, 0.95, 1.1), rail(course, side * edge, 0.5, 0.62)]),
    };
  }, [course, edge, look]);
  useFreed(geos);
  return (
    <group>
      <mesh geometry={geos.terrain} receiveShadow={sh}>
        <GroundMaterial worn={ground === 'grass'} {...surface(ground, quality)} vertexColors />
      </mesh>
      <mesh geometry={geos.lane} receiveShadow={sh}>
        <GroundMaterial layer={1} {...surface(ground, quality)} vertexColors />
      </mesh>
      {geos.laneEdges.map((g, i) => (
        <mesh key={i} geometry={g} receiveShadow={sh}>
          <GroundMaterial layer={1} {...surface(ground, quality)} vertexColors transparent depthWrite={false} />
        </mesh>
      ))}
      {geos.rails.map((g, i) => (
        <mesh key={i} geometry={g} castShadow={sh} receiveShadow={sh}>
          <meshLambertMaterial map={tex('planks', 1, 0.3)} side={THREE.DoubleSide} />
        </mesh>
      ))}
      {course.cliffSide === 0 && <Posts course={course} off={edge} height={1.2} color="#8a6a4a" map={tex('bark')} shadows={sh} />}
      <StartFinish course={course} halfSpan={FINISH_HALF_WIDTH} shadows={sh} />
      <Checkpoints course={course} shadows={sh} />
      <Patches course={course} />
    </group>
  );
}

export function Track({ course, quality }: { course: Course; quality: QualitySettings }) {
  return course.kind === 'xc' ? <CrossCountryField course={course} quality={quality} /> : <SteeplechaseTrack course={course} quality={quality} />;
}

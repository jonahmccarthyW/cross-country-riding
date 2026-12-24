// The finish: a painted arch with a banner over a chequered line, and confetti for whoever rides through it.
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { centerX, FINISH_HALF_WIDTH, terrainY, type Course } from '../sim/course';
import type { RaceState } from '../sim/race';
import { box, build, cyl, ico, PAINT, type Part } from './lowpoly';
import type { QualitySettings } from './quality';
import { between } from './random';
import { bandAcross, bandGeometry, GroundMaterial } from './Track';

/** The towers' middles, each side (m): clear of the line's ends. */
const TOWER = FINISH_HALF_WIDTH + 0.78;
/** The banner's bottom and top (m), above any rider's head. */
const LOW = 4.1;
const HIGH = 5.3;
const DOWN = 3; // how far the towers go into the ground, wherever it slopes to

function arch(): THREE.BufferGeometry {
  const { white, green, red, gold } = PAINT;
  const parts: Part[] = [];
  const add = (geo: THREE.BufferGeometry, color: string, at: Part['at'], more?: Partial<Part>) => parts.push({ geo, color, at, ...more });
  for (const s of [-1, 1]) {
    const x = s * TOWER;
    // Plinth, shaft with painted bands, and a cap with a gold ball and a flag.
    add(box(0.86, DOWN + 0.6, 0.86), '#d8cfbb', [x, (0.6 - DOWN) / 2, 0]);
    add(box(0.96, 0.12, 0.96), white, [x, 0.62, 0]);
    add(box(0.62, HIGH - 0.4, 0.62), white, [x, (HIGH + 0.6) / 2 + 0.05, 0]);
    for (const y of [1, 2, 3]) add(box(0.66, 0.42, 0.66), y % 2 ? red : green, [x, y + 0.15, 0]);
    add(box(0.86, 0.14, 0.86), green, [x, HIGH + 0.42, 0]);
    add(box(0.7, 0.14, 0.7), gold, [x, HIGH + 0.55, 0]);
    add(cyl(0.035, 0.035, 1.7, 6), white, [x, HIGH + 1.4, 0]);
    add(ico(0.1, 1), gold, [x, HIGH + 2.28, 0]);
    add(box(0.85, 0.5, 0.03), s < 0 ? red : green, [x + 0.45, HIGH + 1.95, 0]);
    // A trough of flowers against its foot, on the outside.
    add(box(1.1, DOWN + 0.45, 0.7), green, [x + s * 1, (0.45 - DOWN) / 2, 0]);
    for (let i = 0; i < 9; i++) {
      const at: Part['at'] = [x + s * (0.6 + (i % 5) * 0.2), 0.55 + (i % 3) * 0.05, i < 5 ? -0.18 : 0.18];
      add(ico(0.17), '#3f7f3f', at);
      add(ico(0.085), ['#ffffff', '#f2c230', '#e2557b'][i % 3], [at[0], at[1] + 0.16, at[2] * 1.3]);
    }
  }
  // The banner's frame, and a row of scallops hanging from it like the grandstand's.
  const wide = TOWER * 2;
  for (const y of [LOW, HIGH]) add(box(wide, 0.12, 0.26), green, [0, y, 0]);
  const SCALLOPS = 20;
  const each = (wide - 0.62) / SCALLOPS;
  for (let k = 0; k < SCALLOPS; k++) add(cyl(each / 2, each / 2, 0.08, 14), k % 2 ? white : red, [(k + 0.5 - SCALLOPS / 2) * each, LOW - 0.05, 0], { rotX: Math.PI / 2, scale: [1, 1, 0.75] });
  // A striped bow over the top, tower to tower.
  const BOW = 24;
  const bow = (k: number) => new THREE.Vector2((k / BOW - 0.5) * (wide - 0.6), HIGH + 0.1 + 0.95 * Math.sin((k / BOW) * Math.PI));
  for (let k = 0; k < BOW; k++) {
    const [a, b] = [bow(k), bow(k + 1)];
    add(box(a.distanceTo(b) + 0.02, 0.2, 0.22), k % 2 ? white : red, [(a.x + b.x) / 2, (a.y + b.y) / 2, 0], { rotZ: b.sub(a).angle() });
  }
  // In the middle of it, a lucky horseshoe on a green shield.
  add(cyl(0.68, 0.68, 0.3, 28), gold, [0, HIGH + 0.78, 0], { rotX: Math.PI / 2 });
  add(cyl(0.58, 0.58, 0.34, 28), green, [0, HIGH + 0.78, 0], { rotX: Math.PI / 2 });
  for (const s of [-1, 1]) add(new THREE.TorusGeometry(0.3, 0.075, 6, 20, 4.6), gold, [0, HIGH + 0.78, s * 0.18], { rotZ: Math.PI / 2 + (Math.PI * 2 - 4.6) / 2 + Math.PI });
  return build(parts, 0.02);
}

/** Both faces of the banner. */
function bannerGeometry(): THREE.BufferGeometry {
  const face = () => new THREE.PlaneGeometry(TOWER * 2 - 0.62, HIGH - LOW - 0.12).translate(0, 0, 0.09);
  return mergeGeometries([face(), face().rotateY(Math.PI)])!.translate(0, (LOW + HIGH) / 2, 0);
}

let picture: THREE.CanvasTexture | null = null;

/** FINISH, between chequered ends. Drawn once. */
function bannerPicture(): THREE.CanvasTexture {
  if (picture) return picture;
  const [W, H, SQUARE] = [1024, 104, 26];
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = PAINT.red;
  g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9; i++)
    for (let k = 0; k < H / SQUARE; k++) {
      g.fillStyle = (i + k) % 2 ? '#16181c' : '#ffffff';
      for (const x of [i * SQUARE, W - (i + 1) * SQUARE]) g.fillRect(x, k * SQUARE, SQUARE, SQUARE);
    }
  g.fillStyle = PAINT.gold;
  for (const x of [9 * SQUARE, W - 9 * SQUARE - 8]) g.fillRect(x, 0, 8, H);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.font = '900 92px Georgia, serif';
  g.strokeStyle = '#5c1210';
  g.lineWidth = 10;
  g.strokeText('FINISH', W / 2, H / 2 + 5, 500);
  g.fillStyle = '#ffffff';
  g.fillText('FINISH', W / 2, H / 2 + 5, 500);
  picture = new THREE.CanvasTexture(c);
  picture.colorSpace = THREE.SRGBColorSpace;
  picture.anisotropy = 8;
  return picture;
}

const ARCH = arch();
const BANNER = bannerGeometry();

/** Three rows of squares across the course, lying on the ground. */
function chequers(course: Course): THREE.BufferGeometry {
  const SIZE = 0.5;
  const positions: number[] = [];
  const indices: number[] = [];
  const colours: number[] = [];
  const left = centerX(course, course.length) - FINISH_HALF_WIDTH;
  for (let row = 0; row < 3; row++) {
    const z = course.length + (row - 1) * SIZE;
    for (let k = 0; k < (FINISH_HALF_WIDTH * 2) / SIZE; k++) {
      bandAcross(course, { x: left + k * SIZE, z }, { x: left + (k + 1) * SIZE, z }, SIZE, positions, indices);
      const shade = (k + row) % 2 ? 0.02 : 1;
      while (colours.length < positions.length) colours.push(shade);
    }
  }
  const g = bandGeometry(positions, indices);
  g.setAttribute('color', new THREE.Float32BufferAttribute(colours, 3));
  return g;
}

export function FinishArch({ course, shadows }: { course: Course; shadows: boolean }) {
  const line = useMemo(() => chequers(course), [course]);
  const x = centerX(course, course.length);
  return (
    <group>
      <mesh geometry={line} receiveShadow={shadows}>
        <GroundMaterial layer={3} vertexColors />
      </mesh>
      <group position={[x, terrainY(course, x, course.length), course.length]}>
        <mesh geometry={ARCH} castShadow={shadows} receiveShadow={shadows}>
          <meshLambertMaterial vertexColors />
        </mesh>
        <mesh geometry={BANNER}>
          <meshLambertMaterial map={bannerPicture()} />
        </mesh>
      </group>
    </group>
  );
}

// ---------- Confetti ----------

const COLOURS = [PAINT.red, PAINT.gold, '#ffffff', '#2f6fd1', '#3fae62', '#e2557b'];
const LASTS = 6; // s
const DRAG = 1.5;
const _o = new THREE.Object3D();

/** Shot from both towers as you cross the line. */
export function Confetti({ raceRef, course, quality }: { raceRef: RefObject<RaceState>; course: Course; quality: QualitySettings }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  const time = useRef(LASTS);
  const crossed = useRef(true); // a race that's already over when it's shown gets none
  const n = quality.particles / 2;
  const bits = useMemo(
    () =>
      Array.from({ length: n }, (_, i) => {
        const side = i % 2 ? 1 : -1;
        return { x: side * TOWER, vx: -side * between(1, 9), vy: between(3, 9), vz: between(1, 16), fall: between(0.9, 1.6), spin: between(3, 9), turn: between(0, 6) };
      }),
    [n],
  );
  const paint = (mesh: THREE.InstancedMesh | null) => {
    ref.current = mesh;
    if (!mesh) return;
    const c = new THREE.Color();
    bits.forEach((_, i) => mesh.setColorAt(i, c.set(COLOURS[i % COLOURS.length])));
    mesh.count = 0;
  };
  useFrame((_, dt) => {
    const mesh = ref.current;
    const { finished } = raceRef.current;
    if (finished && !crossed.current) time.current = 0;
    crossed.current = finished;
    if (!mesh) return;
    mesh.count = time.current < LASTS ? n : 0;
    if (!mesh.count) return;
    const t = (time.current += Math.min(dt, 0.05));
    const far = (1 - Math.exp(-DRAG * t)) / DRAG;
    const middle = centerX(course, course.length);
    const top = terrainY(course, middle, course.length) + HIGH + 0.7;
    const size = Math.min(1, (LASTS - t) / 0.8);
    bits.forEach((b, i) => {
      _o.position.set(middle + b.x + b.vx * far + 0.15 * Math.sin(t * 3 + b.turn), top + b.vy * far - b.fall * t, course.length + b.vz * far);
      _o.rotation.set(t * b.spin, b.turn + t, 0);
      _o.scale.setScalar(size);
      _o.updateMatrix();
      mesh.setMatrixAt(i, _o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
  return (
    <instancedMesh key={n} ref={paint} args={[undefined, undefined, n]} frustumCulled={false}>
      <planeGeometry args={[0.13, 0.2]} />
      <meshBasicMaterial side={THREE.DoubleSide} />
    </instancedMesh>
  );
}

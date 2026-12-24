// The horse's skin: smoothing the model, drawing markings on its coat, and wearing things cut to fit it
// (saddle cloth, bridle, armour), which are the same skin again, pushed outwards and cut to shape.
import * as THREE from 'three';
import type { Coat, CoatPattern } from '../../shared/horses';

/** Cloth pattern repeats this often (per m). */
export const CLOTH_REPEAT = 1.5;

/** Distance along the neck from the withers, and along the face from the poll; and how far in front of the skull. */
const ALONG = `
  float neck = dot(p - vec3(0.0, 1.55, 0.45), vec3(0.0, 0.524, 0.852));
  float under = dot(p - vec3(0.0, 1.55, 0.45), vec3(0.0, 0.852, -0.524));
  float face = dot(p - vec3(0.0, 1.97, 1.17), vec3(0.0, -0.843, 0.538));
  float front = dot(p - vec3(0.0, 1.97, 1.17), vec3(0.0, 0.538, 0.843));
`;

// ---------- Smoothing ----------

export interface Refined {
  geometry: THREE.BufferGeometry;
  /** The two old points each new one lies between; the new ones follow the old ones in the geometry. */
  ends: [number, number][];
}

const refined = new WeakMap<THREE.BufferGeometry, Refined>();

/** Four triangles for each one, the new points pushed out to where a smooth surface would be. */
export function refine(from: THREE.BufferGeometry): Refined {
  const made = refined.get(from);
  if (made) return made;
  const index = from.index!;
  const old = from.getAttribute('position').count;
  const ends: [number, number][] = [];
  const between = new Map<number, number>();
  const middle = (a: number, b: number) => {
    const key = Math.min(a, b) * old + Math.max(a, b);
    let m = between.get(key);
    if (m === undefined) {
      m = old + ends.length;
      ends.push([a, b]);
      between.set(key, m);
    }
    return m;
  };
  const faces: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const [a, b, c] = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    const [ab, bc, ca] = [middle(a, b), middle(b, c), middle(c, a)];
    faces.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(faces);
  for (const [name, attr] of Object.entries(from.attributes)) {
    if (name.startsWith('skin')) continue;
    const n = attr.itemSize;
    const out = new Float32Array((old + ends.length) * n);
    for (let k = 0; k < n; k++) {
      for (let i = 0; i < old; i++) out[i * n + k] = attr.getComponent(i, k);
      ends.forEach(([a, b], i) => void (out[(old + i) * n + k] = (out[a * n + k] + out[b * n + k]) / 2));
    }
    geometry.setAttribute(name, new THREE.BufferAttribute(out, n));
  }

  // Round out: each new point moves toward the planes its two ends lie in. Points in the same place share
  // one normal, or the skin would come apart along its seams.
  const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
  const normal = geometry.getAttribute('normal') as THREE.BufferAttribute;
  const shared = new Map<string, THREE.Vector3>();
  const at = Array.from({ length: old }, (_, i) => new THREE.Vector3().fromBufferAttribute(pos, i));
  const facing = at.map((p, i) => {
    const key = p.toArray().map((v) => v.toFixed(5)).join();
    const n = shared.get(key) ?? new THREE.Vector3();
    shared.set(key, n.add(new THREE.Vector3().fromBufferAttribute(normal, i)));
    return n;
  });
  shared.forEach((n) => n.normalize());
  const m = new THREE.Vector3();
  const pull = new THREE.Vector3();
  ends.forEach(([a, b], i) => {
    m.addVectors(at[a], at[b]).multiplyScalar(0.5);
    pull.set(0, 0, 0);
    for (const e of [a, b]) pull.addScaledVector(facing[e], (facing[e].dot(at[e]) - facing[e].dot(m)) * 0.375);
    m.add(pull);
    pos.setXYZ(old + i, m.x, m.y, m.z);
    m.addVectors(facing[a], facing[b]).normalize();
    normal.setXYZ(old + i, m.x, m.y, m.z);
  });

  // Each new point follows the four bones that matter most to its two ends.
  const bones = from.getAttribute('skinIndex');
  const weights = from.getAttribute('skinWeight');
  const skinIndex = new Uint16Array((old + ends.length) * 4);
  const skinWeight = new Float32Array((old + ends.length) * 4);
  for (let i = 0; i < old + ends.length; i++) {
    const sum = new Map<number, number>();
    for (const e of i < old ? [i] : ends[i - old]) for (let k = 0; k < 4; k++) sum.set(bones.getComponent(e, k), (sum.get(bones.getComponent(e, k)) ?? 0) + weights.getComponent(e, k));
    const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const total = top.reduce((s, [, w]) => s + w, 0);
    top.forEach(([bone, w], k) => {
      skinIndex[i * 4 + k] = bone;
      skinWeight[i * 4 + k] = w / total;
    });
  }
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(skinIndex, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(skinWeight, 4));
  const result = { geometry, ends };
  refined.set(from, result);
  return result;
}

// ---------- The coat ----------

const PATTERNS: Record<CoatPattern, number> = { dapple: 1, patches: 2, leopard: 3, blanket: 4, roan: 5, dorsal: 6 };
const FACES = { star: 1, stripe: 2, blaze: 3 };

/** The coat's material: painted by vertex colour (attribute `coat`: 0 on hooves, muzzle and eyes), with the markings drawn over it. */
export function coatMaterial(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6 });
  m.userData.marks = { socks: { value: new THREE.Vector4() }, blaze: { value: 0 }, pattern: { value: 0 } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, m.userData.marks);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float coat;\nvarying vec3 vRest;\nvarying float vCoat;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvRest = position;\nvCoat = coat;');
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vRest;
        varying float vCoat;
        uniform vec4 socks;
        uniform float blaze;
        uniform float pattern;
        float hash3(vec3 q) {
          q = fract(q * vec3(0.1031, 0.1030, 0.0973));
          q += dot(q, q.yxz + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        float cloudy(vec3 q) {
          vec3 i = floor(q);
          vec3 f = fract(q);
          f = f * f * (3.0 - 2.0 * f);
          return mix(
            mix(mix(hash3(i), hash3(i + vec3(1, 0, 0)), f.x), mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
            mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x), mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y),
            f.z);
        }
        // Scattered spots of different sizes: 1 inside one.
        float spots(vec3 q, float size) {
          vec3 i = floor(q);
          float on = 0.0;
          for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
            vec3 c = i + vec3(x, y, z);
            vec3 at = c + 0.2 + 0.6 * vec3(hash3(c), hash3(c + 17.0), hash3(c + 43.0));
            float r = size * (0.45 + 0.75 * hash3(c + 71.0));
            on = max(on, 1.0 - smoothstep(r - 0.07, r + 0.07, length(q - at)));
          }
          return on;
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `#include <color_fragment>
        {
          vec3 p = vRest;
          ${ALONG}
          float body = smoothstep(0.7, 0.95, p.y) * (1.0 - smoothstep(0.35, 0.7, neck));
          vec3 tone = diffuseColor.rgb;
          // Hair, and a paler belly.
          tone *= 0.92 + 0.16 * cloudy(p * vec3(70.0, 70.0, 24.0));
          tone *= 1.0 + 0.16 * body * (1.0 - smoothstep(0.85, 1.1, p.y));
          float white = 0.0;
          if (blaze > 0.5 && p.z > 0.95 && front > -0.02) {
            float edge = abs(p.x) + 0.01 * cloudy(p * 34.0);
            float down = blaze < 1.5 ? 1.0 - smoothstep(0.02, 0.03, length(vec2(edge, (face - 0.1) * 0.65))) : (1.0 - smoothstep(0.0, 0.007, edge - (blaze < 2.5 ? 0.014 : 0.034))) * smoothstep(0.03, 0.06, face) * (1.0 - smoothstep(0.31, 0.35, face));
            white = down;
          }
          float sock = p.z > 0.0 ? (p.x > 0.0 ? socks.x : socks.y) : (p.x > 0.0 ? socks.z : socks.w);
          if (sock > 0.0) white = max(white, 1.0 - smoothstep(sock - 0.012, sock + 0.012, p.y + 0.05 * cloudy(p * 24.0) - 0.025));
          if (pattern > 0.5 && pattern < 1.5) {
            tone *= mix(1.0, 0.78 + 0.55 * spots(p * 12.0, 0.42), body);
          } else if (pattern > 1.5 && pattern < 2.5) {
            float n = cloudy(p * vec3(3.4, 2.3, 2.9) + 4.7) + 0.22 * cloudy(p * 9.0);
            white = max(white, smoothstep(0.6, 0.63, n) * (1.0 - smoothstep(0.55, 0.62, neck)));
            white = max(white, 1.0 - smoothstep(0.62, 0.66, p.y + 0.08 * cloudy(p * 12.0)));
          } else if (pattern > 2.5 && pattern < 4.5) {
            float over = pattern < 3.5 ? 1.0 : (1.0 - smoothstep(-0.26, -0.2, p.z + 0.16 * cloudy(p * 9.0))) * smoothstep(0.95, 1.05, p.y);
            white = max(white, over * (1.0 - spots(p * 10.0, 0.36)));
          } else if (pattern > 4.5 && pattern < 5.5) {
            // White hairs through the coat; from further off they run together.
            float hairs = mix(step(0.55, cloudy(p * 130.0)), 0.45, smoothstep(0.001, 0.006, fwidth(p.y) + fwidth(p.z)));
            white = max(white, 0.6 * body * hairs);
          } else if (pattern > 5.5) {
            tone *= 1.0 - 0.72 * (1.0 - smoothstep(0.016, 0.03, abs(p.x))) * smoothstep(1.36, 1.42, p.y) * step(p.z, 0.5);
          }
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(tone, vec3(0.86, 0.83, 0.77), white), vCoat);
        }`,
      );
  };
  return m;
}

export function setMarks(material: THREE.Material, { marks }: Coat): void {
  const u = material.userData.marks;
  u.socks.value.fromArray(marks?.socks ?? [0, 0, 0, 0]);
  u.blaze.value = marks?.face ? FACES[marks.face] : 0;
  u.pattern.value = marks?.pattern ? PATTERNS[marks.pattern] : 0;
}

// ---------- Things worn ----------

/**
 * Where a piece is, at rest in the model's own metres (`p`): the distance in from its edge, so > 0 is on
 * the piece. `height` is how high its surface stands (m), for ridges and overlapping plates.
 */
export interface Piece {
  /** How far off the skin (m). */
  off: number;
  mask: string;
  height?: string;
  /** Roughly where it is, to leave the rest of the horse out. */
  near?: (x: number, y: number, z: number) => boolean;
}

/** Cuts `material` to the piece's shape, with a trim of `trim` colour along its edge. */
export function cut(material: THREE.MeshStandardMaterial, { off, mask, height = '0.0' }: Piece, trim: THREE.Color): THREE.MeshStandardMaterial {
  material.onBeforeCompile = (s) => {
    s.uniforms.trim = { value: trim };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 color_1;\nvarying vec3 vRest;\nvarying float vMane;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = position;\nvMane = max(color_1.r, max(color_1.g, color_1.b)) < 0.035 ? 1.0 : 0.0;\ntransformed += normal * ${off.toFixed(4)};`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nvarying float vMane;\nuniform vec3 trim;')
      .replace(
        '#include <map_fragment>',
        `vec3 p = vRest;
        float mane = vMane;
        ${ALONG}
        float inside = ${mask};
        if (inside < 0.0) discard;
        #ifdef USE_MAP
          diffuseColor *= texture2D(map, p.zy * ${CLOTH_REPEAT.toFixed(2)});
        #endif
        diffuseColor.rgb = mix(trim, diffuseColor.rgb, step(0.012, inside));`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
        {
          float h = ${height} + 0.006 * (1.0 - smoothstep(0.0, 0.016, inside));
          vec3 sx = dFdx(-vViewPosition);
          vec3 sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal);
          vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
        }`,
      );
  };
  material.customProgramCacheKey = () => `worn:${off}:${mask}`;
  return material;
}

/** Just the part of the skin a piece covers. */
export function partOf(geometry: THREE.BufferGeometry, near: NonNullable<Piece['near']>): THREE.BufferGeometry {
  const pos = geometry.getAttribute('position');
  const index = geometry.index!;
  const inside = (i: number) => near(pos.getX(i), pos.getY(i), pos.getZ(i));
  const faces: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const f = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (f.some(inside)) faces.push(...f);
  }
  const g = new THREE.BufferGeometry();
  g.setIndex(faces);
  for (const [name, attr] of Object.entries(geometry.attributes)) g.setAttribute(name, attr);
  return g;
}

/** Another skin moving with the horse's own. Returns it, added beside the horse's. */
export function wear(mesh: THREE.SkinnedMesh, geometry: THREE.BufferGeometry, material: THREE.Material, cast: boolean, receive = false): THREE.SkinnedMesh {
  const s = new THREE.SkinnedMesh(geometry, material);
  s.bind(mesh.skeleton, mesh.bindMatrix);
  s.position.copy(mesh.position);
  s.quaternion.copy(mesh.quaternion);
  s.scale.copy(mesh.scale);
  s.frustumCulled = false;
  s.castShadow = cast;
  s.receiveShadow = receive;
  mesh.parent!.add(s);
  return s;
}

/** Fixes `obj` to a bone where it is now, in the horse's resting shape. */
export function fix(mesh: THREE.SkinnedMesh, bone: string, obj: THREE.Object3D): void {
  const i = mesh.skeleton.bones.findIndex((b) => b.name === bone);
  obj.updateMatrix();
  obj.matrix.premultiply(mesh.bindMatrix).premultiply(mesh.skeleton.boneInverses[i]);
  obj.matrix.decompose(obj.position, obj.quaternion, obj.scale);
  mesh.skeleton.bones[i].add(obj);
}

// ---------- Things that hang and blow about ----------

/** How the horse is moving: set these each frame. */
export interface Wind {
  /** The horse's stride (0..1) and speed (m/s). */
  cycle: { value: number };
  pace: { value: number };
}

export const createWind = (): Wind => ({ cycle: { value: 0 }, pace: { value: 0 } });

/** Makes a material blow about, by how loose each point is (attribute `sway`, 0..1). `more`: other changes to its shader. */
export function blown<M extends THREE.Material>(m: M, wind: Wind, more?: M['onBeforeCompile']): M {
  m.onBeforeCompile = (s, renderer) => {
    Object.assign(s.uniforms, wind);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float sway;\nvarying float vSway;\nuniform float cycle;\nuniform float pace;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vSway = sway;
      float beat = cycle * 6.2832;
      float loose = sway * sway * min(1.0, pace / 11.0);
      transformed.x += loose * (0.045 * sin(beat + position.z * 6.0) + 0.02 * sin(beat * 2.0 - position.z * 11.0));
      transformed.z -= loose * (0.1 + 0.05 * sin(beat + position.x * 5.0));
      transformed.y += loose * 0.05 * (0.5 + 0.5 * sin(beat * 2.0 + position.z * 4.0));`,
    );
    more?.call(m, s, renderer);
  };
  m.customProgramCacheKey = () => `blown:${more ? more.toString() : ''}`;
  return m;
}

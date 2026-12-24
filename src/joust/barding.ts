// The horse's armour. The plates and the cloth over its body are the horse's own skin again, pushed outwards
// and cut to shape in the shader, so they fit any breed exactly and move with every muscle. Below hangs a
// pleated skirt, and there's a spike and a plume on its head.
import * as THREE from 'three';
import { RIDER_COLOURS, type RiderChoice } from '../../shared/riders';
import type { Dress, HorseModel } from '../game/Horse';
import { silksTexture, soft } from '../game/Rider';
import { copyMetal, FINISHES, release } from './armour';
import type { Metal } from './knights';

/** Cloth pattern repeats this often (per m). */
const CLOTH_REPEAT = 1.5;

// Where each piece is, at rest in the model's own metres (`p`): the distance in from its edge, so > 0 is on the
// piece. `h` is how high its surface stands (m), for the ridges and overlapping plates.
interface Piece {
  /** How far off the skin (m). */
  off: number;
  mask: string;
  height: string;
}

/** Distance along the neck from the withers, and along the face from the poll; and how far in front of the skull. */
const ALONG = `
  float neck = dot(p - vec3(0.0, 1.55, 0.45), vec3(0.0, 0.524, 0.852));
  float under = dot(p - vec3(0.0, 1.55, 0.45), vec3(0.0, 0.852, -0.524));
  float face = dot(p - vec3(0.0, 1.97, 1.17), vec3(0.0, -0.843, 0.538));
  float front = dot(p - vec3(0.0, 1.97, 1.17), vec3(0.0, 0.538, 0.843));
`;

const PLATES: Piece[] = [
  // Face plate, with a ridge down the middle.
  { off: 0.014, mask: 'min(min(0.088 - 0.1 * face - abs(p.x), front - 0.0), min(face + 0.05, 0.4 - face))', height: '0.012 * exp(-p.x * p.x / 0.000256)' },
  // Neck: overlapping bands.
  { off: 0.02, mask: 'min(min(neck - 0.08, 0.62 - neck), min(under + 0.11, 0.5 - mane))', height: '0.012 * fract(neck * 11.0)' },
  // Chest and rump, fluted, over the cloth.
  { off: 0.046, mask: 'min(min(p.z - 0.46, p.y - 1.0), 1.33 - p.y)', height: '0.007 * abs(sin(atan(p.x, p.z - 0.2) * 14.0))' },
  { off: 0.042, mask: 'min(min(-0.42 - p.z, p.y - 1.17), p.z + 0.8)', height: '0.006 * abs(sin(p.x * 26.0 + p.z * 4.0))' },
];

/** The cloth from the withers to the rump, down past the shoulders; not the neck or tail. */
const CLOTH: Piece = { off: 0.024, mask: 'min(min(p.y - 0.98, p.z + 0.83), max(0.03 - neck, 1.33 - p.y))', height: '0.0' };

/** Cuts `material` to the piece's shape, with a trim of `trim` colour along its edge. */
function cut(material: THREE.MeshStandardMaterial, piece: Piece, trim: THREE.Color): THREE.MeshStandardMaterial {
  material.onBeforeCompile = (s) => {
    s.uniforms.trim = { value: trim };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec4 color_1;\nvarying vec3 vRest;\nvarying float vMane;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvRest = position;\nvMane = max(color_1.r, max(color_1.g, color_1.b)) < 0.035 ? 1.0 : 0.0;\ntransformed += normal * ${piece.off.toFixed(4)};`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRest;\nvarying float vMane;\nuniform vec3 trim;')
      .replace(
        '#include <map_fragment>',
        `vec3 p = vRest;
        float mane = vMane;
        ${ALONG}
        float inside = ${piece.mask};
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
          float h = ${piece.height} + 0.006 * (1.0 - smoothstep(0.0, 0.016, inside));
          vec3 sx = dFdx(-vViewPosition);
          vec3 sy = dFdy(-vViewPosition);
          vec3 r1 = cross(sy, normal);
          vec3 r2 = cross(normal, sx);
          float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(h) * r1 + dFdy(h) * r2));
        }`,
      );
  };
  material.customProgramCacheKey = () => `barding:${piece.mask}`;
  return material;
}

/**
 * The skirt: pleated cloth hanging round the horse from under the cloth on its back, open behind for the
 * tail, with a dagged hem. It hangs from the spine, not the legs, which move about inside it.
 */
function skirtGeometry(bones: THREE.Bone[]): THREE.BufferGeometry {
  const AROUND = 220;
  const DOWN = 9;
  const OPEN = 0.3; // radians each side of the tail
  const TOP = 1.06;
  const HEM = 0.5;
  const index = (name: string) => bones.findIndex((b) => b.name === name);
  const [front, middle, back] = ['spine_3', 'spine_2', 'hips'].map(index);
  const pos: number[] = [];
  const uv: number[] = [];
  const sway: number[] = [];
  const skinIndex: number[] = [];
  const skinWeight: number[] = [];
  const faces: number[] = [];
  const power = (v: number) => Math.sign(v) * Math.abs(v) ** 0.62; // squarer than an ellipse
  let along = 0;
  let last: [number, number] | null = null;
  for (let i = 0; i <= AROUND; i++) {
    const a = -Math.PI + OPEN + (i / AROUND) * (Math.PI - OPEN) * 2; // 0 = in front of the chest
    const sx = power(Math.sin(a));
    const sz = power(Math.cos(a));
    if (last) along += Math.hypot(sx * 0.37 - last[0], sz * 0.86 - last[1]);
    last = [sx * 0.37, sz * 0.86];
    const dag = 0.045 * Math.abs(Math.sin(along * Math.PI * 5));
    for (let k = 0; k <= DOWN; k++) {
      const v = k / DOWN;
      const fold = v * 0.028 * Math.sin(along * 34);
      const x = sx * (0.345 + 0.12 * v + fold);
      const z = sz * ((sz > 0 ? 0.86 : 0.83) + (sz > 0 ? 0.12 : 0.2) * v + fold);
      const y = TOP + (HEM - TOP) * v - (k === DOWN ? dag : 0);
      pos.push(x, y, z);
      uv.push(along * CLOTH_REPEAT, y * CLOTH_REPEAT);
      sway.push(v);
      const w = Math.min(1, Math.max(0, (Math.abs(z) - 0.15) / 0.5));
      skinIndex.push(middle, z > 0 ? front : back, 0, 0);
      skinWeight.push(1 - w, w, 0, 0);
      if (i > 0 && k > 0) {
        const c = i * (DOWN + 1) + k;
        const b = c - (DOWN + 1);
        faces.push(b - 1, b, c - 1, b, c, c - 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('sway', new THREE.Float32BufferAttribute(sway, 1));
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndex, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeight, 4));
  g.setIndex(faces);
  g.computeVertexNormals();
  return g;
}

/** How the skirt is moving: set these each frame. */
export interface SkirtWind {
  /** The horse's stride (0..1) and speed (m/s). */
  cycle: { value: number };
  pace: { value: number };
}

export const createWind = (): SkirtWind => ({ cycle: { value: 0 }, pace: { value: 0 } });

function skirtMaterial(map: THREE.Texture | null, colour: string, trim: THREE.Color, wind: SkirtWind): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : colour, roughness: 0.85, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { trim: { value: trim }, cycle: wind.cycle, pace: wind.pace });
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
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSway;\nuniform vec3 trim;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, trim, smoothstep(0.915, 0.925, vSway));');
  };
  return m;
}

/** Fixes `obj` to a bone where it is now, in the horse's resting shape. */
function fix(mesh: THREE.SkinnedMesh, bone: string, obj: THREE.Object3D): void {
  const i = mesh.skeleton.bones.findIndex((b) => b.name === bone);
  obj.updateMatrix();
  obj.matrix.premultiply(mesh.bindMatrix).premultiply(mesh.skeleton.boneInverses[i]);
  obj.matrix.decompose(obj.position, obj.quaternion, obj.scale);
  mesh.skeleton.bones[i].add(obj);
}

/** Everything the horse wears, in the rider's colours. */
export function bard(choice: RiderChoice, metal: Metal, wind: SkirtWind, shadows: boolean): Dress {
  return (model: HorseModel) => {
    const { mesh } = model;
    const f = FINISHES[metal];
    const main = RIDER_COLOURS[choice.silks];
    const accent = new THREE.Color(RIDER_COLOURS[choice.accent]);
    const added: THREE.Object3D[] = [];
    const geometries: THREE.BufferGeometry[] = [];
    const materials: THREE.Material[] = [];
    const own = <T extends THREE.Material>(m: T): T => {
      materials.push(m);
      return m;
    };
    const skinned = (g: THREE.BufferGeometry, m: THREE.Material, cast: boolean) => {
      const s = new THREE.SkinnedMesh(g, m);
      s.bind(mesh.skeleton, mesh.bindMatrix);
      s.position.copy(mesh.position);
      s.quaternion.copy(mesh.quaternion);
      s.scale.copy(mesh.scale);
      s.frustumCulled = false;
      s.castShadow = cast;
      s.receiveShadow = shadows;
      mesh.parent!.add(s);
      added.push(s);
    };
    const paint = silksTexture(main, RIDER_COLOURS[choice.accent], choice.pattern, true);
    const skirt = skirtGeometry(mesh.skeleton.bones);
    geometries.push(skirt);
    skinned(mesh.geometry, cut(own(new THREE.MeshStandardMaterial({ map: paint, color: paint ? '#ffffff' : main, roughness: 0.85 })), CLOTH, accent), false);
    skinned(skirt, own(skirtMaterial(paint, main, accent, wind)), shadows);
    for (const plate of PLATES) skinned(mesh.geometry, cut(own(copyMetal(f.plate)), plate, f.trim.color), false);

    const piece = (bone: string, m: THREE.Material, g: THREE.BufferGeometry, at: [number, number, number], tilt = 0) => {
      geometries.push(g);
      const o = new THREE.Mesh(g, m);
      o.position.set(...at);
      o.rotation.x = tilt;
      o.castShadow = shadows;
      fix(mesh, bone, o);
      added.push(o);
    };
    // A spike on the forehead in a gold rosette, and a plume between the ears.
    const OUT = 1.003; // the way the forehead faces: tilted forward from straight up (radians)
    piece('head', f.trim, new THREE.CylinderGeometry(0.02, 0.042, 0.03, 16), [0, 1.875, 1.345], OUT);
    piece('head', f.plate, new THREE.ConeGeometry(0.019, 0.24, 14), [0, 1.95, 1.462], OUT);
    const plume = own(new THREE.MeshStandardMaterial({ color: main, roughness: 0.9 }));
    const plume2 = own(new THREE.MeshStandardMaterial({ color: accent, roughness: 0.9 }));
    for (let i = 0; i < 5; i++) piece('head', i % 2 ? plume2 : plume, soft([0.055, 0.24 - Math.abs(i - 2) * 0.03, 0.055], 1.25, 0.4).translate(0, 0.12, 0), [(i - 2) * 0.012, 2.0, 1.17], -0.5 + i * 0.16);
    // War saddle: steel plates before and behind the rider.
    piece('spine_2', f.plate, soft([0.42, 0.3, 0.035], 0.82, 1.06), [0, 1.65, 0.235], 0.12);
    piece('spine_2', f.trim, soft([0.37, 0.022, 0.045]), [0, 1.8, 0.253], 0.12);
    piece('spine_2', f.plate, soft([0.42, 0.22, 0.035], 0.86, 1.04), [0, 1.61, -0.33], -0.25);
    piece('spine_2', f.trim, soft([0.37, 0.022, 0.045]), [0, 1.715, -0.357], -0.25);
    return () => {
      added.forEach((o) => o.removeFromParent());
      geometries.forEach((g) => g.dispose());
      materials.forEach(release);
    };
  };
}

// The horse's armour. The plates and the cloth over its body are the horse's own skin again, pushed outwards
// and cut to shape in the shader, so they fit any breed exactly and move with every muscle. Below hangs a
// pleated skirt, and there's a spike and a plume on its head.
import * as THREE from 'three';
import { RIDER_COLOURS, type RiderChoice } from '../../shared/riders';
import type { Dress, HorseModel } from '../game/Horse';
import { blown, CLOTH_REPEAT, cut, fix, partOf, wear, type Piece, type Wind } from '../game/horseSkin';
import { soft } from '../game/lowpoly';
import { silksTexture } from '../game/Rider';
import { release } from '../game/shine';
import { copyMetal, FINISHES } from './armour';
import type { ArmourId } from '../../shared/kit';
import { clamp01 } from '../sim/math';

const PLATES: Piece[] = [
  // Face plate, with a ridge down the middle.
  { off: 0.014, mask: 'min(min(0.088 - 0.1 * face - abs(p.x), front - 0.0), min(face + 0.05, 0.4 - face))', height: '0.012 * exp(-p.x * p.x / 0.000256)', near: (_x, y, z) => z > 0.9 && y > 1.5 },
  // Neck: overlapping bands.
  { off: 0.02, mask: 'min(min(neck - 0.08, 0.62 - neck), under + 0.11)', height: '0.012 * fract(neck * 11.0)', near: (_x, y, z) => z > 0.1 && y > 1.3 },
  // Chest and rump, fluted, over the cloth.
  { off: 0.046, mask: 'min(min(p.z - 0.46, p.y - 1.0), 1.33 - p.y)', height: '0.007 * abs(sin(atan(p.x, p.z - 0.2) * 14.0))', near: (_x, y, z) => z > 0.35 && y > 0.9 && y < 1.45 },
  { off: 0.042, mask: 'min(min(-0.42 - p.z, p.y - 1.17), p.z + 0.8)', height: '0.006 * abs(sin(p.x * 26.0 + p.z * 4.0))', near: (_x, y, z) => z < -0.3 && y > 1.05 },
];

/** The cloth from the withers to the rump, down past the shoulders; not the neck or tail. */
const CLOTH: Piece = { off: 0.024, mask: 'min(min(p.y - 0.98, p.z + 0.83), max(0.03 - neck, 1.33 - p.y))', near: (_x, y, z) => y > 0.85 && z > -0.95 };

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
      const w = clamp01((Math.abs(z) - 0.15) / 0.5);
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

function skirtMaterial(map: THREE.Texture | null, colour: string, trim: THREE.Color, wind: Wind): THREE.MeshStandardMaterial {
  return blown(new THREE.MeshStandardMaterial({ map, color: map ? '#ffffff' : colour, roughness: 0.85, side: THREE.DoubleSide }), wind, (s) => {
    s.uniforms.trim = { value: trim };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vSway;\nuniform vec3 trim;')
      .replace('#include <map_fragment>', '#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, trim, smoothstep(0.915, 0.925, vSway));');
  });
}

/** Everything the horse wears, in the rider's colours. */
export function bard(choice: RiderChoice, metal: ArmourId, shadows: boolean): Dress {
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
    const skinned = (g: THREE.BufferGeometry, m: THREE.Material, cast: boolean) => void added.push(wear(mesh, g, m, cast, shadows));
    const partFor = (piece: Piece) => {
      const g = partOf(mesh.geometry, piece.near!);
      geometries.push(g);
      return g;
    };
    const paint = silksTexture(main, RIDER_COLOURS[choice.accent], choice.pattern);
    const skirt = skirtGeometry(mesh.skeleton.bones);
    geometries.push(skirt);
    skinned(partFor(CLOTH), cut(own(new THREE.MeshStandardMaterial({ map: paint, color: paint ? '#ffffff' : main, roughness: 0.85 })), CLOTH, accent), false);
    skinned(skirt, own(skirtMaterial(paint, main, accent, model.wind)), shadows);
    for (const plate of PLATES) skinned(partFor(plate), cut(own(copyMetal(f.plate)), plate, f.trim.color), false);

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
    piece('head', f.trim, new THREE.CylinderGeometry(0.02, 0.042, 0.055, 16), [0, 1.875, 1.345], OUT);
    piece('head', f.plate, new THREE.ConeGeometry(0.019, 0.24, 14), [0, 1.95, 1.462], OUT);
    const plume = own(new THREE.MeshStandardMaterial({ color: main, roughness: 0.9 }));
    const plume2 = own(new THREE.MeshStandardMaterial({ color: accent, roughness: 0.9 }));
    for (let i = 0; i < 5; i++) piece('head', i % 2 ? plume2 : plume, soft([0.055, 0.24 - Math.abs(i - 2) * 0.03, 0.055], 1.25, 0.4).translate(0, 0.12, 0), [(i - 2) * 0.012, 1.925, 1.205], -0.5 + i * 0.16);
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

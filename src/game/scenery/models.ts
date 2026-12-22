// The scenery's models (public/models/scenery.glb: trees, plants, rocks, buildings, people) made ready
// to draw: each one as a few parts, up close and (lighter) from far away. Reeds and grass are made here.
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { build, cone } from '../lowpoly';

const URL = '/models/scenery.glb';
useGLTF.preload(URL);

/** What a part is, when it has a colour of its own or moves. */
export type Role = '' | 'shirt' | 'skin' | 'blades';

export interface ModelPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  role: Role;
}

export interface SceneryModel {
  near: ModelPart[];
  /** From a distance; the same parts if the model is light enough. */
  far: ModelPart[];
  height: number;
}

export type Models = (name: string) => SceneryModel;

/** Seconds, for everything that sways in the wind. */
const wind = { value: 0 };
export function blowWind(dt: number): void {
  wind.value += dt;
}

interface MaterialOptions {
  map?: THREE.Texture | null;
  /** Leaves and grass: cut out of their picture, seen from both sides, moving in the wind. */
  leaf?: boolean;
  /** How far the top sways (m per m of height). */
  sway?: number;
  /** Snow lies on whatever faces up. */
  snow?: boolean;
}

/** The one material all scenery uses, with wind and snow added where asked for. */
export function sceneryMaterial(o: MaterialOptions = {}): THREE.MeshLambertMaterial {
  const m = new THREE.MeshLambertMaterial({ map: o.map ?? null, vertexColors: true, side: o.leaf ? THREE.DoubleSide : THREE.FrontSide, alphaTest: o.leaf && o.map ? 0.4 : 0 });
  const sway = o.sway ?? (o.leaf ? 0.012 : 0);
  if (!sway && !o.snow) return m;
  m.onBeforeCompile = (s) => {
    s.uniforms.uWind = wind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;\nvarying float vUp;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      vUp = normalize(normal).y;
      #ifdef USE_INSTANCING
        float gust = uWind * 1.4 + instanceMatrix[3].x * 0.25 + instanceMatrix[3].z * 0.18;
        transformed.x += (sin(gust) + 0.4 * sin(gust * 2.7 + position.y)) * ${sway.toFixed(4)} * position.y;
      #endif`,
    );
    if (o.snow) {
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nvarying float vUp;')
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9, 0.94, 1.0), smoothstep(0.05, 0.6, vUp) * 0.9);');
    }
  };
  m.customProgramCacheKey = () => `scenery:${sway}:${!!o.snow}`;
  return m;
}

/** A mesh's shape in the model's own space, as plain numbers (the file packs them small). */
function unpack(mesh: THREE.Mesh, root: THREE.Object3D): THREE.BufferGeometry {
  const g = mesh.geometry.clone();
  for (const name of ['position', 'normal', 'uv'] as const) {
    const a = g.getAttribute(name);
    if (!a) continue;
    const out = new Float32Array(a.count * a.itemSize);
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
  }
  g.applyMatrix4(new THREE.Matrix4().copy(root.matrixWorld).invert().multiply(mesh.matrixWorld));
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

const ROLES = new Set<string>(['shirt', 'skin', 'blades']);

/** Three blades of grass, dark at the root and light at the tip. Normals point up so both sides light the same. */
function tuft(root: string, tip: string): THREE.BufferGeometry {
  const positions: number[] = [];
  const colors: number[] = [];
  const r = new THREE.Color(root);
  const t = new THREE.Color(tip);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    const ca = Math.cos(a);
    const sa = Math.sin(a);
    const lean = 0.12;
    const w = 0.045;
    positions.push(-w * ca, 0, w * sa, w * ca, 0, -w * sa, lean * sa, 0.4, lean * ca);
    colors.push(r.r, r.g, r.b, r.r, r.g, r.b, t.r, t.g, t.b);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(positions.length / 3).fill([0, 1, 0]).flat(), 3));
  return geo;
}

/** A clump of reeds. */
const reeds = () =>
  build(
    Array.from({ length: 34 }, (_, i) => {
      const a = i * 2.4;
      const r = 0.15 + ((i * 7) % 11) * 0.12;
      const h = 1.0 + ((i * 5) % 7) * 0.13;
      return { geo: cone(0.026, h, 4), color: i % 3 ? '#6f8f3a' : '#a39a55', at: [Math.cos(a) * r, h / 2, Math.sin(a) * r] as [number, number, number], rotX: Math.sin(i) * 0.12, rotZ: Math.cos(i * 1.7) * 0.12 };
    }),
  );

function codeModel(geometry: THREE.BufferGeometry, material: THREE.Material): SceneryModel {
  geometry.computeBoundingBox();
  const parts: ModelPart[] = [{ geometry, material, role: '' }];
  return { near: parts, far: parts, height: geometry.boundingBox!.max.y };
}

function createModels(gltf: GLTF, snow: boolean): Models {
  const root = gltf.scene;
  root.updateMatrixWorld(true);
  const materials = new Map<string, THREE.Material>();
  const models = new Map<string, SceneryModel>();
  const parts = (name: string): ModelPart[] => {
    const node = root.children.find((c) => c.name === name);
    const out: ModelPart[] = [];
    node?.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const from = o.material as THREE.MeshStandardMaterial;
      const role = from.name.split(':')[1] ?? '';
      let material = materials.get(from.name);
      if (!material) {
        const people = role === 'shirt' || role === 'skin';
        material = sceneryMaterial({ map: from.map, leaf: from.name.startsWith('leaf'), snow: snow && !people });
        materials.set(from.name, material);
      }
      out.push({ geometry: unpack(o, node), material, role: ROLES.has(role) ? (role as Role) : '' });
    });
    return out;
  };
  return (name) => {
    let m = models.get(name);
    if (m) return m;
    if (name === 'reeds') m = codeModel(reeds(), sceneryMaterial({ sway: 0.05 }));
    else if (name.startsWith('tuft:')) {
      const [, base, tip] = name.split(':');
      m = codeModel(tuft(base, tip), sceneryMaterial({ leaf: true, sway: 0.12 }));
    } else {
      const near = parts(name);
      if (near.length === 0) throw new Error(`No scenery model "${name}"`);
      const far = parts(`${name}_far`);
      m = { near, far: far.length ? far : near, height: Math.max(...near.map((p) => p.geometry.boundingBox!.max.y)) };
    }
    models.set(name, m);
    return m;
  };
}

const made = new Map<boolean, Models>();

/** The scenery models (suspends while the file loads). `snow`: with snow on them. */
export function useSceneryModels(snow: boolean): Models {
  const gltf = useGLTF(URL) as unknown as GLTF;
  let m = made.get(snow);
  if (!m) {
    m = createModels(gltf, snow);
    made.set(snow, m);
  }
  return m;
}

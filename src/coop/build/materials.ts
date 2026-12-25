// What the things on missions are made of (shared: never thrown away), and helpers to put them together.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { tex } from '../../game/textures';

const lambert = (color: string, map?: THREE.Texture) => new THREE.MeshLambertMaterial({ color, map });
const cloth = (color: string) => new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide });

export const WOOD = lambert('#7a5433');
export const DARK = lambert('#4a3422');
export const IRON = lambert('#59616b');
export const CANVAS = lambert('#efe3c8');
export const ROPE = lambert('#d8b878');
export const PLASTER = lambert('#e9dcc0');
export const RED = cloth('#a3242b');
export const BLUE = cloth('#2c56a8');
export const GOLD = cloth('#e0a83c');
export const BLACK = cloth('#1c1a22');
/** Made when first wanted: they need the page to draw on. */
let made: { stone: THREE.Material; planks: THREE.Material; thatch: THREE.Material } | null = null;
export const textured = () => (made ??= { stone: lambert('#ffffff', tex('stone')), planks: lambert('#c9a886', tex('planks')), thatch: lambert('#cdb07a', tex('straw')) });

/** Seen as bright as it is, day or night. */
export const glowing = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false });

export const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m);

/** Many shapes in one mesh. */
export function joined(parts: THREE.BufferGeometry[], m: THREE.Material): THREE.Mesh {
  const flat = parts.map((g) => (g.index ? g.toNonIndexed() : g));
  const out = mesh(mergeGeometries(flat)!, m);
  parts.forEach((g) => g.dispose());
  flat.forEach((g) => g.dispose());
  return out;
}

/** Lay a picture `size` metres across over a shape's flat sides, however big it is, so all its blocks match. */
export function fitPicture(g: THREE.BufferGeometry, size: number): THREE.BufferGeometry {
  const flat = g.index ? g.toNonIndexed() : g;
  const pos = flat.getAttribute('position');
  const uv = new Float32Array(pos.count * 2);
  const [a, b, c, n] = Array.from({ length: 4 }, () => new THREE.Vector3());
  for (let i = 0; i < pos.count; i += 3) {
    [a, b, c].forEach((v, k) => v.fromBufferAttribute(pos, i + k));
    n.subVectors(b, a).cross(c.clone().sub(a));
    const [x, y, z] = [n.x, n.y, n.z].map(Math.abs);
    [a, b, c].forEach((v, k) => {
      const [u, w] = y > x && y > z ? [v.x, v.z] : x > z ? [v.z, v.y] : [v.x, v.y];
      uv.set([u / size, w / size], (i + k) * 2);
    });
  }
  flat.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  return flat;
}

/** Free what's only this object's: the shapes, and the glowing materials. */
export function disposeOf(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    if (o.material instanceof THREE.MeshBasicMaterial) o.material.dispose();
  });
}

export function shadowed(root: THREE.Object3D, on: boolean): void {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh && !(o.material instanceof THREE.MeshBasicMaterial)) o.castShadow = o.receiveShadow = on;
  });
}

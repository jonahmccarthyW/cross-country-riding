// Helpers for low-poly models built from simple shapes in code (no model files).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export interface Part {
  geo: THREE.BufferGeometry;
  color: string;
  at: [number, number, number];
  scale?: [number, number, number];
  rotX?: number;
  rotY?: number;
  rotZ?: number;
}

/** The paint on the grandstand and the finish. */
export const PAINT = { white: '#f4f2ea', green: '#2f6b4a', red: '#cf3b35', gold: '#e8b53a' };

/** Merge shapes into one flat-shaded mesh with a slightly different shade on every face. */
export function build(parts: Part[], jitter = 0.07): THREE.BufferGeometry {
  let s = 11;
  const rnd = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const geos = parts.map((p) => {
    const g = p.geo.index ? p.geo.toNonIndexed() : p.geo.clone();
    p.geo.dispose();
    for (const name of Object.keys(g.attributes)) if (name !== 'position') g.deleteAttribute(name);
    const [sx, sy, sz] = p.scale ?? [1, 1, 1];
    m.compose(new THREE.Vector3(...p.at), q.setFromEuler(e.set(p.rotX ?? 0, p.rotY ?? 0, p.rotZ ?? 0)), new THREE.Vector3(sx, sy, sz));
    g.applyMatrix4(m);
    const c = new THREE.Color(p.color);
    const n = g.getAttribute('position').count;
    const cols = new Float32Array(n * 3);
    for (let f = 0; f < n; f += 3) {
      const k = 1 + (rnd() * 2 - 1) * jitter;
      for (let v = f; v < f + 3 && v < n; v++) cols.set([c.r * k, c.g * k, c.b * k], v * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return g;
  });
  const merged = mergeGeometries(geos)!;
  merged.computeVertexNormals();
  return merged;
}

export const ico = (r: number, detail = 0) => new THREE.IcosahedronGeometry(r, detail);
export const cyl = (r0: number, r1: number, h: number, seg = 6) => new THREE.CylinderGeometry(r1, r0, h, seg);
export const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
export const cone = (r: number, h: number, seg = 7) => new THREE.ConeGeometry(r, h, seg);

/** A soft, rounded shape filling `size`, `top` and `bottom` times as wide at its ends. */
export function soft([x, y, z]: [number, number, number], top = 1, bottom = 1): THREE.BufferGeometry {
  const g = new RoundedBoxGeometry(x, y, z, 4, Math.min(x, y, z) * 0.46);
  const pos = g.getAttribute('position');
  for (let i = 0; i < pos.count; i++) {
    const k = bottom + (top - bottom) * (pos.getY(i) / y + 0.5);
    pos.setX(i, pos.getX(i) * k);
    pos.setZ(i, pos.getZ(i) * k);
  }
  g.computeVertexNormals();
  return g;
}

/** An egg shape filling `size`. Little ones need fewer sides. */
export const egg = ([x, y, z]: [number, number, number], around = 16) => new THREE.SphereGeometry(0.5, around, around * 0.75).scale(x, y, z);

/** A rolled edge round a turned piece. */
export const edge = (r: number, sx: number, sz: number, thick = 0.007, sides = 8, around = 36) => new THREE.TorusGeometry(r, thick, sides, around).rotateX(Math.PI / 2).scale(sx, 1, sz);

/** A slice across a shape: at height y, how far it reaches each side and front to back, and where its middle is. */
export type Ring = [y: number, x: number, z: number, atZ?: number, atX?: number];

/** A smooth shape through these slices, for bodies and limbs. `square`: 2 is round, more is boxier. Its picture goes on the front, and again on the back. `steps`: how many slices for each given. */
export function loft(rings: Ring[], square = 2, around = 14, steps = 2): THREE.BufferGeometry {
  const r = [...rings].sort((a, b) => a[0] - b[0]).map((v) => [v[0], v[1], v[2], v[3] ?? 0, v[4] ?? 0]);
  const pick = (i: number) => r[THREE.MathUtils.clamp(i, 0, r.length - 1)];
  const slices: number[][] = [];
  for (let i = 0; i < r.length - 1; i++)
    for (let k = 0; k < steps; k++) slices.push(r[i].map((_, c) => catmull(pick(i - 1)[c], pick(i)[c], pick(i + 1)[c], pick(i + 2)[c], k / steps)));
  slices.push(r[r.length - 1]);
  const low = r[0][0];
  const tall = r[r.length - 1][0] - low;
  const pos: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const bend = (v: number) => Math.sign(v) * Math.abs(v) ** (2 / square);
  slices.forEach(([y, x, z, atZ, atX], i) => {
    for (let a = 0; a <= around; a++) {
      const t = (a / around) * Math.PI * 2;
      pos.push(atX - bend(Math.cos(t)) * Math.max(0, x), y, atZ + bend(Math.sin(t)) * Math.max(0, z));
      uv.push((a / around) * 2, (y - low) / tall);
      if (i === 0 || a === 0) continue;
      const p = i * (around + 1) + a;
      const q = p - around - 1;
      index.push(q - 1, q, p, q - 1, p, p - 1);
    }
  });
  // Closed at both ends.
  for (const i of [0, slices.length - 1]) {
    const [y, , , atZ, atX] = slices[i];
    const middle = pos.length / 3;
    pos.push(atX, y, atZ);
    uv.push(0.5, i ? 1 : 0);
    for (let a = 1; a <= around; a++) {
      const p = i * (around + 1) + a;
      index.push(middle, ...(i ? [p - 1, p] : [p, p - 1]));
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // No seam where it meets itself.
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  slices.forEach((_, i) => {
    const p = i * (around + 1);
    v.fromBufferAttribute(n, p).add(w.fromBufferAttribute(n, p + around)).normalize();
    n.setXYZ(p, v.x, v.y, v.z);
    n.setXYZ(p + around, v.x, v.y, v.z);
  });
  return g;
}

const catmull = (a: number, b: number, c: number, d: number, t: number) => b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));

/** Gives a shape its own colour, for a material with `vertexColors`: things painted differently can then share one. */
export function paint(geo: THREE.BufferGeometry, colour: THREE.ColorRepresentation): THREE.BufferGeometry {
  const c = new THREE.Color(colour);
  const n = geo.getAttribute('position').count;
  const out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(out, i * 3);
  geo.setAttribute('color', new THREE.BufferAttribute(out, 3));
  return geo;
}

/** Joins the meshes under each group that share a material, so there's less to draw. Not for ones that move by themselves. */
export function joinMeshes(root: THREE.Object3D): void {
  const groups: THREE.Object3D[] = [];
  root.traverse((o) => void (o instanceof THREE.Mesh || groups.push(o)));
  for (const group of groups) {
    const same = new Map<THREE.Material, THREE.Mesh[]>();
    for (const c of group.children) if (c instanceof THREE.Mesh) same.set(c.material, [...(same.get(c.material) ?? []), c]);
    for (const [first, ...others] of same.values()) {
      if (!others.length) continue;
      const all = [first, ...others];
      // Shared corners are kept, unless some shapes have none.
      const indexed = all.every((m) => m.geometry.index);
      const geos = all.map((m) => {
        m.updateMatrix();
        const g = (indexed || !m.geometry.index ? m.geometry.clone() : m.geometry.toNonIndexed()).applyMatrix4(m.matrix);
        m.geometry.dispose();
        return g;
      });
      first.geometry = mergeGeometries(geos)!;
      first.position.set(0, 0, 0);
      first.rotation.set(0, 0, 0);
      first.scale.set(1, 1, 1);
      group.remove(...others);
    }
  }
}

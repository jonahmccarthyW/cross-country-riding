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

/** An egg shape filling `size`. */
export const egg = ([x, y, z]: [number, number, number]) => new THREE.SphereGeometry(0.5, 16, 12).scale(x, y, z);

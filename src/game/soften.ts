// Takes the hard edges off a low-poly model as it loads: shaded smoothly, its flats rounded out if asked, and its
// coat broken up a little. Also fixes new parts (eyes, claws) onto it so they move with its bones.
import * as THREE from 'three';

/** Faces meeting at more than about this (its cosine) keep their edge. */
const CREASE = 0.2;
/** How far out the flats go: 0 not at all, 1 as round as their corners say. */
const ROUND = 0.8;

type Corner = { p: THREE.Vector3; /** Shading */ n: THREE.Vector3; /** The way out, shared by all faces here, so rounding leaves no gaps. */ out: THREE.Vector3; rest: number[][] };

const near = (v: THREE.Vector3, unit: number) => `${Math.round(v.x / unit)},${Math.round(v.y / unit)},${Math.round(v.z / unit)}`;

/** Bones and weights halfway between two corners: the four that matter most. */
function mixBones(ai: number[], aw: number[], bi: number[], bw: number[]): [number[], number[]] {
  const sum = new Map<number, number>();
  for (let k = 0; k < 4; k++) {
    sum.set(ai[k], (sum.get(ai[k]) ?? 0) + aw[k]);
    sum.set(bi[k], (sum.get(bi[k]) ?? 0) + bw[k]);
  }
  const top = [...sum].sort((a, b) => b[1] - a[1]).slice(0, 4);
  const all = top.reduce((s, t) => s + t[1], 0) || 1;
  while (top.length < 4) top.push([0, 0]);
  return [top.map((t) => t[0]), top.map((t) => t[1] / all)];
}

/** The same shape, shaded smoothly. `round`: each face also becomes four, bulging out to the curve its corners suggest. */
export function soften(from: THREE.BufferGeometry, round: boolean): THREE.BufferGeometry {
  const names = Object.keys(from.attributes).filter((n) => n !== 'position' && n !== 'normal');
  const bones = names.indexOf('skinIndex');
  const weights = names.indexOf('skinWeight');
  const position = from.getAttribute('position');
  const { index } = from;
  const total = index ? index.count : position.count;
  from.computeBoundingSphere();
  const unit = from.boundingSphere!.radius * 1e-4;

  const corners: Corner[] = [];
  const faces: THREE.Vector3[] = [];
  const meet = new Map<string, number[]>();
  for (let i = 0; i < total; i++) {
    const v = index ? index.getX(i) : i;
    const p = new THREE.Vector3().fromBufferAttribute(position, v);
    corners.push({ p, n: new THREE.Vector3(), out: new THREE.Vector3(), rest: names.map((n) => Array.from({ length: from.getAttribute(n).itemSize }, (_, k) => from.getAttribute(n).getComponent(v, k))) });
    const key = near(p, unit);
    const here = meet.get(key);
    if (here) here.push(i);
    else meet.set(key, [i]);
    if (i % 3 === 2) {
      const [a, b] = [corners[i - 2].p, corners[i - 1].p];
      faces.push(b.clone().sub(a).cross(p.clone().sub(a))); // as long as it's big, so big faces count for more
    }
  }
  const unitFaces = faces.map((f) => f.clone().normalize());
  for (const here of meet.values()) {
    const out = new THREE.Vector3();
    for (const i of here) out.add(faces[(i / 3) | 0]);
    out.normalize();
    for (const i of here) {
      const mine = (i / 3) | 0;
      for (const j of here) if (unitFaces[mine].dot(unitFaces[(j / 3) | 0]) > CREASE) corners[i].n.add(faces[(j / 3) | 0]);
      corners[i].n.normalize();
      corners[i].out = out;
    }
  }

  const half = (a: Corner, b: Corner): Corner => {
    const p = a.p.clone().add(b.p).multiplyScalar(0.5);
    const push = a.out.clone().multiplyScalar(-p.clone().sub(a.p).dot(a.out)).add(b.out.clone().multiplyScalar(-p.clone().sub(b.p).dot(b.out)));
    p.addScaledVector(push, ROUND / 2);
    const rest = a.rest.map((r, k) => r.map((v, q) => (v + b.rest[k][q]) / 2));
    if (bones >= 0) [rest[bones], rest[weights]] = mixBones(a.rest[bones], a.rest[weights], b.rest[bones], b.rest[weights]);
    return { p, n: a.n.clone().add(b.n).normalize(), out: a.out, rest };
  };
  let made = corners;
  if (round) {
    made = [];
    for (let i = 0; i < corners.length; i += 3) {
      const [a, b, c] = corners.slice(i, i + 3);
      const [ab, bc, ca] = [half(a, b), half(b, c), half(c, a)];
      made.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
    }
  }

  // Corners that are the same in every way are stored once.
  const ids = new Map<string, number>();
  const kept: Corner[] = [];
  const order = made.map((c) => {
    const key = `${near(c.p, unit)}|${near(c.n, 0.02)}|${c.rest.map((r) => r.map((v) => v.toFixed(3)).join()).join('|')}`;
    let id = ids.get(key);
    if (id === undefined) {
      ids.set(key, (id = kept.length));
      kept.push(c);
    }
    return id;
  });
  const to = new THREE.BufferGeometry();
  to.setIndex(order);
  to.setAttribute('position', new THREE.Float32BufferAttribute(kept.flatMap((c) => c.p.toArray()), 3));
  to.setAttribute('normal', new THREE.Float32BufferAttribute(kept.flatMap((c) => c.n.toArray()), 3));
  names.forEach((n, k) => {
    const list = kept.flatMap((c) => c.rest[k]);
    to.setAttribute(n, n === 'skinIndex' ? new THREE.Uint16BufferAttribute(list, 4) : new THREE.Float32BufferAttribute(list, from.getAttribute(n).itemSize));
  });
  return to;
}

const hash = (x: number, y: number, z: number) => {
  const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453;
  return s - Math.floor(s);
};

/** 0..1, smoothly different from place to place, about one patch per metre. */
export function mottle(x: number, y: number, z: number): number {
  const [i, j, k] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [u, v, w] = [x - i, y - j, z - k].map((f) => f * f * (3 - 2 * f));
  const { lerp } = THREE.MathUtils;
  const row = (b: number, c: number) => lerp(hash(i, j + b, k + c), hash(i + 1, j + b, k + c), u);
  return lerp(lerp(row(0, 0), row(1, 0), v), lerp(row(0, 1), row(1, 1), v), w);
}

/** For fixing parts to a standing model. Places are given as parts of its size: across, up, and tail to nose (0..1). */
export function fitter(model: THREE.Object3D) {
  model.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(model, true);
  const size = box.getSize(new THREE.Vector3());
  const skins: THREE.SkinnedMesh[] = [];
  model.traverse((o) => {
    if (!(o instanceof THREE.SkinnedMesh)) return;
    o.computeBoundingSphere(); // as it stands now
    skins.push(o);
  });
  const ray = new THREE.Raycaster();
  /** Where its skin is, coming from outside along `way`. */
  const skin = (at: [number, number, number], way: [number, number, number]): THREE.Vector3 | null => {
    const to = new THREE.Vector3(...way);
    const p = box.min.clone().add(new THREE.Vector3(...at).multiply(size));
    ray.set(p.addScaledVector(to, -size.length()), to);
    return ray.intersectObjects(skins, false)[0]?.point ?? null;
  };
  /** Fix a part to a bone. `at`: in the model's own units. Its size is given in heights of the model. */
  const fix = (bone: string, part: THREE.Object3D, at: THREE.Vector3 | null): void => {
    const on = model.getObjectByName(bone);
    if (!on || !at) return;
    part.position.copy(at);
    part.scale.multiplyScalar(size.y);
    part.updateMatrixWorld(true);
    on.attach(part);
  };
  const part = (geometry: THREE.BufferGeometry, colour: string) => new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: colour }));
  /** A pair of eyes on the sides of its head, at this height and distance along. `r`: of its height. */
  const eyes = (bone: string, up: number, along: number, r: number, colour: string) => {
    for (const s of [1, -1]) {
      const at = skin([0.5, up, along], [-s, 0, 0]);
      if (!at) continue;
      const eye = new THREE.Group();
      const ball = part(new THREE.SphereGeometry(r, 12, 9), colour);
      const pupil = part(new THREE.SphereGeometry(r * 0.62, 10, 8), '#0c0a08');
      pupil.position.set(s * r * 0.5, 0, r * 0.28);
      const glint = part(new THREE.SphereGeometry(r * 0.2, 6, 5), '#ffffff');
      glint.position.set(s * r * 0.95, r * 0.4, r * 0.45);
      eye.add(ball, pupil, glint);
      fix(bone, eye, at.addScaledVector(new THREE.Vector3(-s, 0, 0), r * size.y * 0.35));
    }
  };
  return { box, size, skin, fix, part, eyes };
}

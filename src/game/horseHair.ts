// Mane, forelock, tail and feathered legs: locks of hair, each a curved ribbon that follows the horse's own
// bones and blows about. They lie over the model's plain mane and tail.
import * as THREE from 'three';
import type { BreedHair } from '../../shared/horses';
import { createRng, range } from '../sim/rng';
import { DOWN_FACE, OFF_CREST, OFF_FACE, POLL } from './horseSkin';

/** Along the top of the neck from the withers to the poll (m, at rest). */
const CREST = new THREE.CatmullRomCurve3(
  [[1.6, 0.44], [1.643, 0.506], [1.68, 0.559], [1.777, 0.687], [1.835, 0.812], [1.897, 0.943], [1.945, 1.046], [1.962, 1.15]].map(([y, z]) => new THREE.Vector3(0, y, z)),
);
/** The left fetlocks (x mirrored for the right). */
const FETLOCKS = [[0.148, 0.575], [0.19, -0.765]];

class Locks {
  private readonly pos: number[] = [];
  private readonly shade: number[] = [];
  private readonly sway: number[] = [];
  private readonly skinIndex: number[] = [];
  private readonly skinWeight: number[] = [];
  private readonly faces: number[] = [];
  private readonly skin: THREE.BufferGeometry;
  readonly rng = createRng(77);

  constructor(skin: THREE.BufferGeometry) {
    this.skin = skin;
  }

  /** The point of the horse nearest here: hair moves as that does. */
  private nearest(p: THREE.Vector3): number {
    const at = this.skin.getAttribute('position');
    let best = 0;
    let near = Infinity;
    for (let i = 0; i < at.count; i++) {
      const d = (at.getX(i) - p.x) ** 2 + (at.getY(i) - p.y) ** 2 + (at.getZ(i) - p.z) ** 2;
      if (d < near) [best, near] = [i, d];
    }
    return best;
  }

  /** A lock along `path`, `width` across at its thickest. `each`: every point follows what's nearest to it, not just the root. */
  add(path: THREE.Vector3[], width: number, across: THREE.Vector3, out: THREE.Vector3, loose: number, each = false): void {
    const { rng } = this;
    const tint = range(rng, 0.72, 1.12);
    const first = this.pos.length / 3;
    let v = this.nearest(path[0]);
    path.forEach((p, i) => {
      const t = i / (path.length - 1);
      if (each) v = this.nearest(p);
      const w = (width / 2) * (0.55 + 0.45 * Math.sin(Math.min(1, t * 2.2) * (Math.PI / 2))) * (1 - 0.88 * t ** 2.2);
      for (const side of [-1, 0, 1]) {
        const lift = side === 0 ? w * 0.5 : 0; // rounded, not flat
        this.pos.push(p.x + across.x * side * w + out.x * lift, p.y + across.y * side * w + out.y * lift, p.z + across.z * side * w + out.z * lift);
        const s = tint * (0.7 + 0.35 * t) * (side === 0 ? 1.08 : 0.9);
        this.shade.push(s, s, s);
        this.sway.push(t * loose);
        for (let k = 0; k < 4; k++) {
          this.skinIndex.push(this.skin.getAttribute('skinIndex').getComponent(v, k));
          this.skinWeight.push(this.skin.getAttribute('skinWeight').getComponent(v, k));
        }
      }
      if (i === 0) return;
      const a = first + (i - 1) * 3;
      for (const s of [0, 1]) this.faces.push(a + s, a + s + 3, a + s + 1, a + s + 1, a + s + 3, a + s + 4);
    });
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.shade, 3));
    g.setAttribute('sway', new THREE.Float32BufferAttribute(this.sway, 1));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.skinIndex, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.skinWeight, 4));
    g.setIndex(this.faces);
    g.computeVertexNormals();
    return g;
  }
}

const SIDE = new THREE.Vector3(1, 0, 0);
const ALONG = new THREE.Vector3(0, 0, 1);
const steps = (n: number, at: (t: number) => THREE.Vector3) => Array.from({ length: n + 1 }, (_, i) => at(i / n));

/** Mane, forelock and tail. `skin`: the horse at rest, whose bones they follow. */
function maneAndTail(skin: THREE.BufferGeometry, hair: BreedHair): THREE.BufferGeometry {
  const locks = new Locks(skin);
  const { rng } = locks;
  const MANE = 64;
  for (let i = 0; i < MANE; i++) {
    const root = CREST.getPointAt((i + 0.5) / MANE);
    if (hair.upright) {
      // Clipped to stand up in an arch.
      const tall = 0.075 + 0.045 * Math.sin((i / MANE) * Math.PI);
      const lean = range(rng, -0.014, 0.014);
      locks.add(steps(3, (t) => root.clone().addScaledVector(OFF_CREST, t * tall - 0.01).setX(lean * t)), 0.05, ALONG, SIDE, 0.12);
      continue;
    }
    // Over the crest and down the horse's right side, lying on the neck.
    const long = (0.13 + 0.26 * hair.mane) * range(rng, 0.8, 1.15);
    const back = range(rng, -0.05, 0.01);
    const off = range(rng, 0.004, 0.022);
    locks.add(
      steps(6, (t) => {
        const down = t * long;
        const over = Math.min(1, t * 5);
        return new THREE.Vector3(-(0.056 + 0.3 * down + off) * over, root.y + 0.022 * Math.sin(Math.min(1, t * 3.5) * Math.PI) - Math.max(0, down - 0.02), root.z + back * t);
      }),
      range(rng, 0.035, 0.055), ALONG, SIDE.clone().negate(), 0.5 + 0.4 * hair.mane,
    );
  }
  for (let i = 0; i < 9; i++) {
    const x = (i - 4) * 0.011;
    const long = (0.1 + 0.12 * hair.mane) * range(rng, 0.8, 1.1);
    locks.add(steps(4, (t) => POLL.clone().addScaledVector(DOWN_FACE, t * long).addScaledVector(OFF_FACE, 0.01 + 0.09 * Math.sin(Math.min(1, (t * long) / 0.07) * (Math.PI / 2))).setX(x * (1 + t))), 0.028, SIDE, OFF_FACE, 0.35);
  }
  // The tail is straight out behind at rest; its bones let it fall.
  for (let i = 0; i < 46; i++) {
    const a = (i / 46) * Math.PI * 2;
    const start = range(rng, 0, 0.45);
    const end = range(rng, 0.85, 1.12) * (0.96 + 0.1 * hair.mane);
    const fat = range(rng, 0.75, 1.1);
    const round = new THREE.Vector3(-Math.sin(a), Math.cos(a), 0);
    locks.add(
      steps(9, (t) => {
        const along = start + (end - start) * t;
        const r = fat * (0.026 + 0.075 * Math.sin(Math.min(1, along) * Math.PI * 0.72)) * (1 - 0.45 * t ** 3);
        return new THREE.Vector3(Math.cos(a) * r, 1.435 - 0.06 * Math.sin(Math.min(1, along) * Math.PI * 0.6) + Math.sin(a) * r, -0.62 - 1.16 * along);
      }),
      range(rng, 0.03, 0.05), round, new THREE.Vector3(Math.cos(a), Math.sin(a), 0), 0.45, true,
    );
  }
  return locks.geometry();
}

/** Long hair round the fetlocks, as heavy horses have. */
function feathers(skin: THREE.BufferGeometry, amount: number): THREE.BufferGeometry {
  const locks = new Locks(skin);
  const { rng } = locks;
  for (const s of [-1, 1]) {
    for (const [x, z] of FETLOCKS) {
      for (let i = 0; i < 40; i++) {
        const a = range(rng, 0, Math.PI * 2);
        const [ca, sa] = [Math.cos(a), Math.sin(a)];
        const top = 0.16 + 0.2 * amount * rng() * (0.6 - 0.4 * sa); // higher up the back of the leg
        const flare = 0.022 + 0.03 * amount * range(rng, 0.7, 1.2);
        locks.add(steps(4, (t) => new THREE.Vector3(s * x + ca * (0.036 + flare * t ** 0.8), top + (0.03 - top) * t, z + sa * (0.042 + flare * t ** 0.8))), 0.05, new THREE.Vector3(-sa, 0, ca), new THREE.Vector3(ca, 0, sa), 0.25);
      }
    }
  }
  return locks.geometry();
}

export interface Hair {
  body: THREE.BufferGeometry;
  /** Round the fetlocks, if it has any there. */
  legs: THREE.BufferGeometry | null;
}

const grown = new Map<string, Hair>();

/** A breed's hair, made once for all its horses (don't dispose it). */
export function hairFor(skin: THREE.BufferGeometry, hair: BreedHair): Hair {
  const key = JSON.stringify(hair);
  let made = grown.get(key);
  if (!made) grown.set(key, (made = { body: maneAndTail(skin, hair), legs: hair.feather ? feathers(skin, hair.feather) : null }));
  return made;
}

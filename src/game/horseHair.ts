// Mane, forelock, tail and feathered legs. The model comes with a mane and tail, made longer or shorter for the
// breed; manes that stand up, and feathers, are locks of hair, each a curved ribbon. All follow the horse's own
// bones and blow about.
import * as THREE from 'three';
import type { Breed, BreedHair } from '../../shared/horses';
import { createRng, range } from '../sim/rng';
import { shaped } from './horseShape';
import { OFF_CREST } from './horseSkin';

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

/** A mane clipped to stand up in an arch. */
function standingMane(skin: THREE.BufferGeometry): THREE.BufferGeometry {
  const locks = new Locks(skin);
  const { rng } = locks;
  const MANE = 64;
  for (let i = 0; i < MANE; i++) {
    const root = CREST.getPointAt((i + 0.5) / MANE);
    const tall = 0.095 + 0.045 * Math.sin((i / MANE) * Math.PI);
    const lean = range(rng, -0.014, 0.014);
    locks.add(steps(3, (t) => root.clone().addScaledVector(OFF_CREST, t * tall - 0.02).setX(lean * t)), 0.05, ALONG, SIDE, 0.12);
  }
  return locks.geometry();
}

/**
 * The model's own mane, forelock and tail at this breed's length. Each point knows the root of its lock
 * (`_root`) and (`_lock`) how far down it is, and whether it's mane, tail or eyelash.
 */
function maneAndTail(from: THREE.BufferGeometry, { mane, upright }: BreedHair, muscle: Breed['muscle']): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const name of ['uv', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(name, from.getAttribute(name));
  const pos = shaped(from, muscle);
  const root = from.getAttribute('_root');
  const lock = from.getAttribute('_lock');
  const sway = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const [down, isMane, isTail] = [lock.getX(i), lock.getY(i), lock.getZ(i)];
    const long = isMane ? 0.5 + 0.9 * mane : isTail ? 0.92 + 0.14 * mane : 1;
    const less = (long - 1) * down;
    // Along the line from the root, the ends most, so the roots stay where they grow.
    pos.setXYZ(i, pos.getX(i) + (pos.getX(i) - root.getX(i)) * less, pos.getY(i) + (pos.getY(i) - root.getY(i)) * less, pos.getZ(i) + (pos.getZ(i) - root.getZ(i)) * less);
    sway[i] = down * (isMane ? 0.5 + 0.4 * mane : isTail ? 0.45 : 0);
  }
  g.setAttribute('position', pos);
  g.setAttribute('sway', new THREE.BufferAttribute(sway, 1));
  const faces = Array.from(from.index!.array);
  g.setIndex(upright ? faces.filter((_, i) => !lock.getY(faces[i - (i % 3)])) : faces);
  return g;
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
  /** Drawn with the model's picture of hair. */
  body: THREE.BufferGeometry;
  standing: THREE.BufferGeometry | null;
  /** Round the fetlocks, if it has any there. */
  legs: THREE.BufferGeometry | null;
}

const PLAIN: BreedHair = { mane: 0.4, feather: 0 };

const grown = new Map<string, Hair>();

/** A breed's hair, made once for all its horses (don't dispose it). `skin` and `hair`: the model's, as they come. */
export function hairFor({ id, hair: want = PLAIN, muscle }: Breed, skin: THREE.BufferGeometry, hair: THREE.BufferGeometry): Hair {
  const key = `${id} ${hair.uuid}`;
  let made = grown.get(key);
  if (!made) grown.set(key, (made = { body: maneAndTail(hair, want, muscle), standing: want.upright ? standingMane(skin) : null, legs: want.feather ? feathers(skin, want.feather) : null }));
  return made;
}

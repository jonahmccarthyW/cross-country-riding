// Mane, forelock, tail and feathered legs. The model comes with a mane and tail, made longer or shorter for the
// breed; manes that stand up, and feathers, are locks of hair, each a curved ribbon. All follow the horse's own
// bones and blow about.
import * as THREE from 'three';
import type { Breed } from '../../shared/horses';
import { createRng, range } from '../sim/rng';
import { legAt, shaped } from './horseShape';
import { OFF_CREST } from './horseSkin';

/** Along the top of the neck from the withers to the poll (m, at rest). */
const CREST = new THREE.CatmullRomCurve3(
  [[1.6, 0.44], [1.643, 0.506], [1.68, 0.559], [1.777, 0.687], [1.835, 0.812], [1.897, 0.943], [1.945, 1.046], [1.962, 1.15]].map(([y, z]) => new THREE.Vector3(0, y, z)),
);
/** Where a lock of hair is in the model's picture of hair: from its root to its frayed end, and side to side. */
const LOCK = { from: 0.01, to: 0.7, left: 0.015, right: 0.13 };

class Locks {
  private readonly pos: number[] = [];
  private readonly uv: number[] = [];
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

  /** A lock along `path`, `width` across at its thickest. */
  add(path: THREE.Vector3[], width: number, across: THREE.Vector3, out: THREE.Vector3, loose: number, dark = 1): void {
    const { rng } = this;
    const tint = range(rng, 0.72, 1.12) * dark;
    const first = this.pos.length / 3;
    const v = this.nearest(path[0]);
    path.forEach((p, i) => {
      const t = i / (path.length - 1);
      const w = (width / 2) * (0.55 + 0.45 * Math.sin(Math.min(1, t * 2.2) * (Math.PI / 2))) * (1 - 0.88 * t ** 2.2);
      for (const side of [-1, 0, 1]) {
        const lift = side === 0 ? w * 0.5 : 0; // rounded, not flat
        this.pos.push(p.x + across.x * side * w + out.x * lift, p.y + across.y * side * w + out.y * lift, p.z + across.z * side * w + out.z * lift);
        this.uv.push(LOCK.from + (LOCK.to - LOCK.from) * t, LOCK.left + ((LOCK.right - LOCK.left) * (side + 1)) / 2);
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
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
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

/** A mane clipped to stand up in an arch: pale, with the dark hair down the middle left a little taller. */
function standingMane(skin: THREE.BufferGeometry, breed: Breed): THREE.BufferGeometry {
  const locks = new Locks(skin);
  const { rng } = locks;
  const MANE = 64;
  // On top of the crest, wherever this breed's is.
  const thick = (breed.build.neckThick - 1) * 0.17 + (breed.muscle.crest ?? 0) * 0.8;
  for (let i = 0; i < MANE; i++) {
    const root = CREST.getPointAt((i + 0.5) / MANE).addScaledVector(OFF_CREST, thick * Math.sin(((i + 0.5) / MANE) * Math.PI));
    const tall = 0.085 + 0.045 * Math.sin((i / MANE) * Math.PI);
    for (const side of [-1, 0, 1]) {
      const lean = side * 0.016 + range(rng, -0.006, 0.006);
      locks.add(steps(3, (t) => root.clone().addScaledVector(OFF_CREST, t * (side ? tall : tall + 0.03) - 0.02).setX(side * 0.012 + lean * t)), 0.085, ALONG, SIDE, 0.12, side ? 1 : 0.16);
    }
  }
  return locks.geometry();
}

/**
 * The model's own mane, forelock and tail at this breed's length. Each point knows the root of its lock
 * (`_root`) and (`_lock`) how far down it is, and whether it's mane, tail or eyelash.
 */
function maneAndTail(from: THREE.BufferGeometry, breed: Breed): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  for (const name of ['uv', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(name, from.getAttribute(name));
  const { mane, upright, wavy } = breed.hair;
  const pos = shaped(from, breed, true);
  const root = from.getAttribute('_root');
  const lock = from.getAttribute('_lock');
  const sway = new Float32Array(pos.count);
  for (let i = 0; i < pos.count; i++) {
    const [down, isMane, isTail] = [lock.getX(i), lock.getY(i), lock.getZ(i)];
    const long = isMane ? 0.35 + 1.05 * mane : isTail ? (0.92 + 0.14 * mane) * Math.min(1, breed.build.legLength) : 1; // short legs, short tail: it stays off the ground
    const less = (long - 1) * down;
    // Along the line from the root, the ends most, so the roots stay where they grow.
    pos.setXYZ(i, pos.getX(i) + (pos.getX(i) - root.getX(i)) * less, pos.getY(i) + (pos.getY(i) - root.getY(i)) * less, pos.getZ(i) + (pos.getZ(i) - root.getZ(i)) * less);
    if (wavy && (isMane || isTail)) {
      const wave = 0.022 * down * Math.sin(down * 15 + root.getZ(i) * 23 + root.getX(i) * 40);
      pos.setX(i, pos.getX(i) + wave * 0.6);
      pos.setZ(i, pos.getZ(i) + wave);
    }
    sway[i] = down * (isMane ? 0.5 + 0.4 * mane : isTail ? 0.45 : 0);
  }
  g.setAttribute('position', pos);
  g.setAttribute('sway', new THREE.BufferAttribute(sway, 1));
  const faces = Array.from(from.index!.array);
  g.setIndex(upright ? faces.filter((_, i) => !lock.getY(faces[i - (i % 3)])) : faces);
  return g;
}

/** Long hair round the fetlocks, as heavy horses have: `amount` 1 starts below the knee and covers the hoof. */
function feathers(skin: THREE.BufferGeometry, { build: { bone }, hair: { feather: amount } }: Breed): THREE.BufferGeometry {
  const locks = new Locks(skin);
  const { rng } = locks;
  const LOCKS = Math.round(24 + 34 * amount);
  for (const s of [-1, 1]) {
    for (const front of [true, false]) {
      for (let i = 0; i < LOCKS; i++) {
        const a = range(rng, 0, Math.PI * 2);
        const [ca, sa] = [Math.cos(a), Math.sin(a)];
        const top = 0.13 + 0.25 * amount * rng() * (0.62 - 0.38 * sa); // higher up the back of the leg
        const flare = 0.016 + 0.034 * amount * range(rng, 0.7, 1.2);
        const path = steps(4, (t) => {
          const y = top + (0.02 - top) * t;
          const [x, z] = legAt(front, y);
          return new THREE.Vector3(s * x + ca * (0.03 * bone + flare * t ** 0.8), y, z + sa * (0.036 * bone + flare * t ** 0.8));
        });
        locks.add(path, 0.075, new THREE.Vector3(-sa, 0, ca), new THREE.Vector3(ca, 0, sa), 0.25);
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

const grown = new Map<string, Hair>();

/** A breed's hair, made once for all its horses (don't dispose it). `skin` and `hair`: the model's, as they come. */
export function hairFor(breed: Breed, skin: THREE.BufferGeometry, hair: THREE.BufferGeometry): Hair {
  const key = `${breed.id} ${hair.uuid}`;
  let made = grown.get(key);
  if (!made) grown.set(key, (made = { body: maneAndTail(hair, breed), standing: breed.hair.upright ? standingMane(skin, breed) : null, legs: breed.hair.feather ? feathers(skin, breed) : null }));
  return made;
}

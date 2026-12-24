// Mends the models' animations as they load. As they come, many loops lack their last frame, so the legs
// snap once a stride; they have few frames for how fast the legs go; the horse's legs swing out of joint and
// its hooves slide; and its hind legs thrash about in the jump and the kick.
import * as THREE from 'three';
import { clone as cloneSkinned } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { smoothstep } from '../sim/math';

type Clip = THREE.AnimationClip;
type Track = THREE.KeyframeTrack;

const isTurn = (t: Track) => t instanceof THREE.QuaternionKeyframeTrack;
const _a = new THREE.Quaternion();
const _b = new THREE.Quaternion();

/** The same clip at even steps of `frame` seconds, `count` + 1 of them, starting `from` seconds in. */
function even(clip: Clip, frame: number, count: number, from = 0): Clip {
  const times = Array.from({ length: count + 1 }, (_, i) => i * frame);
  const tracks = clip.tracks.map((t) => {
    // Typed as unknown in three: it's made when the track is.
    const at = (t as unknown as { createInterpolant: () => THREE.Interpolant }).createInterpolant();
    return remake(t, times, times.flatMap((time) => [...(at.evaluate(Math.min(from + time, clip.duration)) as ArrayLike<number> & Iterable<number>)]));
  });
  return new THREE.AnimationClip(clip.name, count * frame, tracks);
}

function remake(like: Track, times: number[], values: number[]): Track {
  return new (like.constructor as new (name: string, times: number[], values: number[]) => Track)(like.name, times, values);
}

const frameOf = (clip: Clip) => Math.min(1 / 24, ...clip.tracks.flatMap((t) => Array.from(t.times.slice(1), (time, i) => time - t.times[i])).filter((d) => d > 0.01));

/** Makes a loop end where it starts. */
function closed(clip: Clip): Clip {
  const frame = frameOf(clip);
  // Some start a frame in: up to there they'd stand still.
  const from = Math.min(...clip.tracks.filter((t) => t.times.length > 1).map((t) => t.times[0]));
  const count = Math.round((clip.duration - from) / frame);
  const step = (clip.duration - from) / count;
  const out = even(clip, step, count, from);
  const gap = Math.max(0, ...out.tracks.filter(isTurn).map((t) => _a.fromArray(t.values).angleTo(_b.fromArray(t.values, count * 4))));
  // Its last frame is missing: one more, the same as the first. Otherwise they're the same already.
  const missing = gap > 0.05;
  const tracks = out.tracks.map((t) => {
    const size = t.getValueSize();
    const values = Array.from(missing ? t.values : t.values.slice(0, -size));
    return remake(t, Array.from({ length: values.length / size + 1 }, (_, i) => i * step), [...values, ...values.slice(0, size)]);
  });
  return new THREE.AnimationClip(clip.name, (missing ? count + 1 : count) * step, tracks);
}

/** Twice the frames, the new ones on a curve through the old. For loops at even steps. */
function smooth(clip: Clip): Clip {
  const tracks = clip.tracks.map((t) => {
    const size = t.getValueSize();
    const n = t.times.length - 1;
    const values = Array.from(t.values);
    // Neighbouring turns the same way round, or the curve between them would go the long way.
    if (isTurn(t)) for (let i = 1; i <= n; i++) if (dot4(values, i - 1, i) < 0) for (let k = 0; k < 4; k++) values[i * 4 + k] *= -1;
    const flipped = isTurn(t) && dot4(values, 0, n) < 0 ? -1 : 1;
    const at = (i: number, k: number) => (i < 0 ? values[(i + n) * size + k] * flipped : i > n ? values[(i - n) * size + k] * flipped : values[i * size + k]);
    const out: number[] = [];
    const times: number[] = [];
    for (let i = 0; i <= n; i++) {
      times.push(t.times[i]);
      for (let k = 0; k < size; k++) out.push(at(i, k));
      if (i === n) break;
      times.push((t.times[i] + t.times[i + 1]) / 2);
      const mid = Array.from({ length: size }, (_, k) => (9 * (at(i, k) + at(i + 1, k)) - at(i - 1, k) - at(i + 2, k)) / 16);
      const long = isTurn(t) ? Math.hypot(...mid) : 1;
      out.push(...mid.map((v) => v / long));
    }
    return remake(t, times, out);
  });
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

const dot4 = (v: number[], i: number, j: number) => v[i * 4] * v[j * 4] + v[i * 4 + 1] * v[j * 4 + 1] + v[i * 4 + 2] * v[j * 4 + 2] + v[i * 4 + 3] * v[j * 4 + 3];

const strides = new WeakMap<Clip, Clip>();

/** A walk or run, mended (once, however many animals use it). */
export function stride(clip: Clip): Clip {
  let out = strides.get(clip);
  if (!out) strides.set(clip, (out = smooth(closed(clip))));
  return out;
}

// ---------- The horse ----------

const ACROSS = new THREE.Vector3(1, 0, 0);

type Poser = { at: (time: number) => void; bone: (name: string) => THREE.Object3D; scene: THREE.Object3D };

function poser(model: THREE.Object3D, clip: Clip): Poser {
  const scene = cloneSkinned(model);
  const mixer = new THREE.AnimationMixer(scene);
  const action = mixer.clipAction(clip).play();
  return {
    scene,
    bone: (name) => scene.getObjectByName(name)!,
    at: (time) => {
      action.time = time;
      mixer.update(0);
      scene.updateMatrixWorld(true);
    },
  };
}

/** Turns a bone about the horse's sideways axis, by this much (+ takes what's below it backwards). */
function swing(bone: THREE.Object3D, angle: number): void {
  const parent = bone.parent!.getWorldQuaternion(new THREE.Quaternion());
  const turn = new THREE.Quaternion().setFromAxisAngle(ACROSS, angle);
  bone.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
}

/** How a horse's legs go at one pace. */
interface Pace {
  /** When each hoof is under the horse (0..1 through the clip): left and right front, left and right hind. */
  under: [number, number, number, number];
  /** How much of the stride each hoof is on the ground. */
  down: number;
  /** How far the hooves travel along the ground (m), front and hind; and how high they're picked up. */
  travel: [number, number];
  lift: [number, number];
  /** The hind hooves come down this much further under it than standing. */
  reach: number;
  /** The body this much lower than the clip has it (m), and how much of the clip's bobbing is kept. */
  sink: number;
  bob: number;
}

export const PACES: Record<string, Pace> = {
  Walk: { under: [0.21, 0.71, 0.96, 0.46], down: 0.6, travel: [0.78, 0.8], lift: [0.1, 0.08], reach: 0.08, sink: 0.01, bob: 0.7 },
  Trot: { under: [0.68, 0.18, 0.18, 0.68], down: 0.42, travel: [0.84, 0.86], lift: [0.2, 0.15], reach: 0.1, sink: 0.015, bob: 0.7 },
  Canter: { under: [0.47, 0.3, 0.27, 0.12], down: 0.28, travel: [0.92, 0.96], lift: [0.26, 0.2], reach: 0.14, sink: 0.03, bob: 0.8 },
  Run: { under: [0.04, 0.85, 0.66, 0.53], down: 0.24, travel: [0.98, 1.04], lift: [0.3, 0.25], reach: 0.18, sink: 0.05, bob: 0.9 },
};

/** Each leg's bones from the top down, and one past the end. The first two are held in the horse's body. */
const CHAINS = [
  ['front_scapula', 'front_humerus', 'front_leg_upper', 'front_leg_lower', 'front_leg_ankle', 'front_leg_foot', 'front_leg_leaf'],
  ['back_leg_pelvis', 'back_leg_upper', 'back_leg_lower', 'back_leg_ankle', 'back_leg_foot', 'back_leg_toe', 'back_leg_leaf'],
];
const DEG = Math.PI / 180;
const clamp1 = (v: number) => Math.min(1, Math.max(-1, v));

/** Where a hoof is, `t` (0..1) of a stride after it came down: along (-1 behind .. 1 in front), up (0..1), rolled onto its toe (m), and tipped (radians, + toe up). */
function hoofAt(t: number, down: number): { along: number; up: number; roll: number; tip: number } {
  const off = 38 * DEG;
  if (t < down) {
    const s = t / down;
    const leave = Math.max(0, (s - 0.72) / 0.28) ** 2;
    return { along: 1 - 2 * s, up: 0, roll: leave, tip: -off * leave };
  }
  const u = (t - down) / (1 - down);
  // Leaves and meets the ground going back with it.
  const pull = -Math.min(1.3, (2 * (1 - down)) / down);
  const along = -(2 * u ** 3 - 3 * u ** 2 + 1) + pull * (u ** 3 - 2 * u ** 2 + u) + (-2 * u ** 3 + 3 * u ** 2) + pull * (u ** 3 - u ** 2);
  const left = (1 - u) ** 2;
  return { along, up: Math.sin(Math.PI * u ** 0.85) ** 1.2, roll: left, tip: -off * left - 62 * DEG * Math.sin(Math.PI * Math.min(1, u * 1.08)) ** 1.5 };
}

/**
 * A pace with its legs stepping as a horse's do: hips and shoulder blades stay with the body, knees and
 * hocks only bend their own way, and a hoof that's down stays put on the ground. As they come, the clips
 * swing the legs from right up inside the body. The rest of the horse moves as in the clip.
 */
function stepped(clip: Clip, pace: Pace, model: THREE.Object3D, standing: Clip): Clip {
  const COUNT = 48;
  const rest = poser(model, standing);
  rest.at(0);
  const body = sunk(stride(clip), pace, rest.bone('hips').position.y);
  const { scene, bone, at } = poser(model, body);
  const times = Array.from({ length: COUNT + 1 }, (_, i) => (i / COUNT) * body.duration);
  const place = (o: THREE.Object3D) => {
    const p = o.getWorldPosition(new THREE.Vector3());
    return new THREE.Vector2(p.z, -p.y); // so an angle from +y is how far forward it slants
  };
  const slant = (from: THREE.Object3D, to: THREE.Object3D) => {
    const v = place(to).sub(place(from));
    return Math.atan2(v.x, v.y);
  };
  const made = new Map<string, number[]>();
  const legs = ['l', 'r'].flatMap((s, right) =>
    CHAINS.map((chain, hind) => {
      const names = chain.map((n) => `${n}_${s}`);
      const still = names.map((n) => rest.bone(n));
      names.slice(0, -1).forEach((n) => made.set(n, []));
      return {
        hind,
        under: pace.under[hind * 2 + right],
        bones: names.map(bone),
        still: still.map((b) => b.quaternion.clone()),
        slants: still.slice(0, -1).map((b, i) => slant(b, still[i + 1])),
        stands: place(still[4]),
      };
    }),
  );
  for (const time of times) {
    at(time);
    for (const { hind, under, bones, still, slants, stands } of legs) {
      bones.forEach((b, i) => b.quaternion.copy(still[i]));
      scene.updateMatrixWorld(true);
      const turn = (i: number, by: number) => {
        swing(bones[i], -by);
        bones[i].updateMatrixWorld(true);
      };
      const slantTo = (i: number, to: number) => turn(i, to - slant(bones[i], bones[i + 1]));
      const t = (((time / body.duration - under + pace.down / 2) % 1) + 1) % 1;
      const hoof = hoofAt(t, pace.down);
      // Shoulder and stifle go a little with the leg, and fold as it's picked up.
      if (hind) turn(1, (17 * clamp1(hoof.along) + 13 * hoof.up) * DEG);
      else {
        turn(0, 7 * clamp1(hoof.along) * DEG);
        turn(1, (15 * clamp1(hoof.along) - 9 * hoof.up) * DEG);
      }
      const [a, b, c] = [place(bones[2]), place(bones[3]), place(bones[4])];
      const [upper, lower] = [a.distanceTo(b), b.distanceTo(c)];
      const to = new THREE.Vector2(stands.x + (hind ? pace.reach : 0.04) + (hoof.along * pace.travel[hind]) / 2, stands.y - 0.06 * hoof.roll - pace.lift[hind] * hoof.up).sub(a);
      // As far as the leg reaches at that height.
      const most = (upper + lower) * 0.997;
      const across = Math.sqrt(Math.max(0, most ** 2 - to.y ** 2));
      to.x = THREE.MathUtils.clamp(to.x, -across, across);
      if (to.length() > most) to.setLength(most);
      const corner = Math.acos(clamp1((upper ** 2 + to.lengthSq() - lower ** 2) / (2 * upper * to.length())));
      // A knee points forwards, a hock back.
      const first = Math.atan2(to.x, to.y) + (hind ? -corner : corner);
      const knee = new THREE.Vector2(Math.sin(first), Math.cos(first)).multiplyScalar(upper);
      slantTo(2, first);
      slantTo(3, Math.atan2(to.x - knee.x, to.y - knee.y));
      slantTo(4, slants[4] + hoof.tip * 0.75);
      slantTo(5, slants[5] + hoof.tip);
    }
    for (const [name, values] of made) values.push(...bone(name).quaternion.toArray());
  }
  return swapped(body, made, times);
}

/** The clip with its body lower and bobbing less, `stands` being the height of its hips at rest. */
function sunk(clip: Clip, { sink, bob }: Pace, stands: number): Clip {
  const tracks = clip.tracks.map((t) => {
    if (t.name !== 'hips.position') return t;
    const values = Array.from(t.values);
    const heights = values.filter((_, i) => i % 3 === 1);
    const middle = heights.reduce((a, b) => a + b, 0) / heights.length;
    return remake(t, Array.from(t.times), values.map((v, i) => (i % 3 === 1 ? stands - sink + (v - middle) * bob : v)));
  });
  return new THREE.AnimationClip(clip.name, clip.duration, tracks);
}

/** The clip with these bones' turns in place of its own. */
function swapped(clip: Clip, turns: Map<string, number[]>, times: number[]): Clip {
  const own = clip.tracks.filter((t) => !(isTurn(t) && turns.has(t.name.split('.')[0])));
  return new THREE.AnimationClip(clip.name, clip.duration, [...own, ...Array.from(turns, ([name, values]) => new THREE.QuaternionKeyframeTrack(`${name}.quaternion`, times, values))]);
}

/** How far each joint of a leg is turned from standing (radians), at these times (s) of a clip. */
type LegKeys = { joints: string[]; keys: [time: number, ...turns: number[]][] }[];

const HIND = ['back_leg_upper', 'back_leg_lower', 'back_leg_ankle', 'back_leg_foot'];

/** Its legs over a fence. */
const JUMP: LegKeys = [
  {
    joints: ['front_humerus', 'front_leg_upper', 'front_leg_lower', 'front_leg_ankle'],
    keys: [
      [0, 0, 0, 0, 0],
      [0.45, -0.1, -0.2, 0.3, 0],
      [0.8, -0.4, -0.75, 1.9, 0.7], // knees up
      [1.02, -0.4, -0.75, 1.9, 0.7],
      [1.2, -0.4, -0.55, 0.5, 0.1], // reaching out for the ground
      [1.32, -0.3, -0.35, 0.05, -0.1],
      [1.52, 0.25, 0.15, 0.1, 0.1], // over them
      [1.75, 0, 0, 0, 0],
    ],
  },
  {
    joints: HIND,
    keys: [
      [0, 0, 0, 0, 0],
      [0.45, -0.35, 0.45, -0.35, 0.1], // gathered under it
      [0.8, 0.6, -0.1, 0.15, 0.35], // pushed off
      [1.02, -0.3, 1.2, -0.45, 0.5], // tucked up over the top
      [1.25, -0.15, 0.95, -0.45, 0.35],
      [1.48, -0.5, 0.35, -0.1, 0], // reaching under for the ground
      [1.75, 0, 0, 0, 0],
    ],
  },
];

/** Kicking out behind with both hind legs. */
const KICK: LegKeys = [
  {
    joints: HIND,
    keys: [
      [0, 0, 0, 0, 0],
      [0.3, -0.3, 0.35, -0.25, 0.1], // weight forward
      [0.5, -0.35, 0.95, -0.45, 0.5], // tucked up
      [0.66, 0.5, 0.15, 0.1, 0.35], // out behind
      [0.74, 0.5, 0.15, 0.1, 0.35],
      [0.92, -0.1, 0.65, -0.35, 0.3], // drawn in again
      [1.12, 0, 0, 0, 0],
    ],
  },
];

/** The clip with its legs moved like this: as they come, they snap and thrash about. */
function legged(clip: Clip, legs: LegKeys, model: THREE.Object3D, standing: Clip): Clip {
  const frame = 1 / 30;
  const count = Math.round(clip.duration / frame);
  const { bone, at } = poser(model, standing);
  at(0);
  const turns = new Map<string, number[]>();
  for (const { joints, keys } of legs) {
    ['l', 'r'].forEach((side, s) =>
      joints.forEach((joint, j) => {
        const b = bone(`${joint}_${side}`);
        const rest = b.quaternion.clone();
        const values: number[] = [];
        for (let i = 0; i <= count; i++) {
          const time = i * frame - s * 0.03; // not quite together
          const after = keys.findIndex((k) => k[0] > time);
          const to = keys.at(after)!; // the last one, when there's none after
          const from = after < 0 ? to : keys[Math.max(0, after - 1)];
          const t = smoothstep((time - from[0]) / Math.max(0.01, to[0] - from[0]));
          b.quaternion.copy(rest);
          swing(b, from[j + 1] + (to[j + 1] - from[j + 1]) * t);
          values.push(...b.quaternion.toArray());
        }
        b.quaternion.copy(rest);
        turns.set(b.name, values);
      }),
    );
  }
  return swapped(even(clip, frame, count), turns, Array.from({ length: count + 1 }, (_, i) => i * frame));
}

const mended = new WeakMap<Clip[], Clip[]>();

/** The horse's clips, mended once for all horses. */
export function horseClips(clips: Clip[], model: THREE.Object3D): Clip[] {
  let out = mended.get(clips);
  if (!out) {
    const idle = THREE.AnimationClip.findByName(clips, 'Idle')!;
    out = clips.map((c) => (c.name === 'Fence_Jump' ? legged(c, JUMP, model, idle) : c.name === 'Kick' ? legged(c, KICK, model, c) : PACES[c.name] ? stepped(c, PACES[c.name], model, idle) : c));
    mended.set(clips, out);
  }
  return out;
}

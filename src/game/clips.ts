// Mends the models' animations as they load. As they come, many loops lack their last frame, so the legs
// snap once a stride; they have few frames for how fast the legs go; the horse's strides are too short for
// its speed, so its hooves slide; and its hind legs thrash about in the jump and the kick.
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

/** Each leg's joints: the top one swings it, the middle one bends it, and the end one is above the hoof. */
const LEGS = ['l', 'r'].flatMap((s) => [
  { top: `front_humerus_${s}`, middle: `front_leg_lower_${s}`, end: `front_leg_foot_${s}` },
  { top: `back_leg_upper_${s}`, middle: `back_leg_ankle_${s}`, end: `back_leg_foot_${s}` },
]);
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

/** Longer strides: each hoof goes `by` times as far forwards and back, at the same height as before. */
function lengthen(clip: Clip, model: THREE.Object3D, by: number): Clip {
  const { scene, bone, at } = poser(model, clip);
  const names = LEGS.flatMap((l) => [l.top, l.middle, l.end]);
  const times = Array.from(clip.tracks.find((t) => t.name === `${names[0]}.quaternion`)!.times);
  const place = (o: THREE.Object3D) => {
    const p = o.getWorldPosition(new THREE.Vector3());
    return new THREE.Vector2(p.y, p.z);
  };
  const middles = LEGS.map(() => 0);
  for (const time of times) {
    at(time);
    LEGS.forEach((l, i) => (middles[i] += place(bone(l.end)).y / times.length));
  }
  const made = new Map(names.map((n) => [n, [] as number[]]));
  for (const time of times) {
    at(time);
    LEGS.forEach((l, i) => {
      const [top, middle, end] = [bone(l.top), bone(l.middle), bone(l.end)];
      const asWere = [top, middle, end].map((o) => o.quaternion.clone());
      const hoof = end.getWorldQuaternion(new THREE.Quaternion());
      const [a, b, c] = [place(top), place(middle), place(end)];
      const [upper, lower] = [a.distanceTo(b), b.distanceTo(c)];
      const to = new THREE.Vector2(c.x, middles[i] + (c.y - middles[i]) * by).sub(a);
      to.setLength(Math.min(to.length(), (upper + lower) * 0.995));
      // Two sides of a triangle, bent the way it was.
      const [u, w] = [b.clone().sub(a), c.clone().sub(a)];
      const side = Math.sign(u.cross(w)) || 1;
      const corner = Math.acos(THREE.MathUtils.clamp((upper ** 2 + to.lengthSq() - lower ** 2) / (2 * upper * to.length()), -1, 1));
      const first = to.angle() - side * corner - u.angle();
      const knee = new THREE.Vector2(upper, 0).rotateAround(new THREE.Vector2(), to.angle() - side * corner);
      const second = to.clone().sub(knee).angle() - c.clone().sub(b).angle() - first;
      swing(top, first);
      scene.updateMatrixWorld(true);
      swing(middle, second);
      scene.updateMatrixWorld(true);
      // The hoof stays as flat as it was.
      end.quaternion.copy(end.parent!.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(hoof));
      for (const o of [top, middle, end]) made.get(o.name)!.push(...o.quaternion.toArray());
      // Put back: the mixer doesn't touch a bone that its clip holds still.
      [top, middle, end].forEach((o, k) => o.quaternion.copy(asWere[k]));
    });
  }
  return swapped(clip, made, times);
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

/** How much longer the horse's strides are made: up to what its legs can reach. */
const LONGER: Record<string, number> = { Trot: 1.25, Canter: 1.5, Run: 1.4 };

const mended = new WeakMap<Clip[], Clip[]>();

/** The horse's clips, mended once for all horses. */
export function horseClips(clips: Clip[], model: THREE.Object3D): Clip[] {
  let out = mended.get(clips);
  if (!out) {
    const idle = THREE.AnimationClip.findByName(clips, 'Idle')!;
    out = clips.map((c) => (c.name === 'Fence_Jump' ? legged(c, JUMP, model, idle) : c.name === 'Kick' ? legged(c, KICK, model, c) : c.name === 'Walk' ? stride(c) : LONGER[c.name] ? smooth(lengthen(closed(c), model, LONGER[c.name])) : c));
    mended.set(clips, out);
  }
  return out;
}

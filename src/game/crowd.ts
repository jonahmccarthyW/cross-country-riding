// The people watching: made of the riders' own shapes (body.ts), more simply, in everyday clothes. The ones
// that stand still are made in a pose; the ones that move wear the same clothes on a model file's bones.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { ARM, BREECHES, FOOT, FOREARM, HAIR, HAIR_BACK, HEAD, SHIN, SHIN_SHAPE, THIGH, THIGH_SHAPE } from './body';
import { egg, loft, paint, type Ring } from './lowpoly';

type Limb = 'arm' | 'fore' | 'leg' | 'shin' | 'foot';
type Joint = 'hips' | 'torso' | 'head' | `${Limb}${'L' | 'R'}`;
/** Whose colour a piece is: each person's own shirt and skin, or its painted one. */
export type Wearing = 'shirt' | 'skin' | '';

interface Outfit {
  trousers: string;
  shoes: string;
  hair: string;
  hairStyle: keyof typeof HAIR;
  hat?: { kind: 'cap' | 'brim' | 'kettle' | 'helm' | 'hood'; colour: string };
  /** Over the shirt, without sleeves. */
  gilet?: string;
  short?: boolean;
  /** In the shirt's colour, to the knee. */
  skirt?: boolean;
  /** A coat's skirts in this colour, over the trousers. */
  skirts?: string;
  /** How the arms are held if they stand still: left then right, each the shoulder (forward, outward) and the elbow. */
  arms: [number, number, number][];
}

const OUTFITS: Record<string, Outfit> = {
  // Clapping, hands on hips, looking on, waving.
  person1: { trousers: '#3b4a63', shoes: '#4a3524', hair: '#3a2618', hairStyle: 'short', hat: { kind: 'cap', colour: '#2b3a2c' }, gilet: '#4c5a3c', arms: [[-0.75, -0.3, -1.35], [-0.75, -0.3, -1.35]] },
  person2: { trousers: '#b9a27c', shoes: '#33271d', hair: '#6a4327', hairStyle: 'short', arms: [[0.35, 0.6, -1.25], [-0.05, 0.12, -0.2]] },
  person3: { trousers: '#d9cdb8', shoes: '#7a4f36', hair: '#8a5a34', hairStyle: 'long', hat: { kind: 'brim', colour: '#e6d6ac' }, skirt: true, short: true, arms: [[-0.7, -0.35, -1.0], [-0.7, -0.35, -1.0]] },
  person4: { trousers: '#2f3d5c', shoes: '#efece4', hair: '#2e1f16', hairStyle: 'ponytail', gilet: '#27324a', arms: [[-0.05, 0.1, -0.25], [-2.7, 0.35, -0.35]] },
  man: { trousers: '#46506a', shoes: '#4a3524', hair: '#3a2618', hairStyle: 'short', hat: { kind: 'cap', colour: '#26304a' }, arms: [] },
  // The Siege's soldiers (content/animals/soldiers.ts).
  soldier: { trousers: '#4b4038', shoes: '#3a2a1c', hair: '#3a2618', hairStyle: 'short', hat: { kind: 'kettle', colour: '#b9bfc8' }, gilet: '#a3242b', skirts: '#a3242b', arms: [] },
  shieldman: { trousers: '#33343b', shoes: '#2a2a30', hair: '#2e1f16', hairStyle: 'short', hat: { kind: 'helm', colour: '#9aa0aa' }, gilet: '#24222b', skirts: '#24222b', arms: [] },
  raider: { trousers: '#4a3a2c', shoes: '#33271d', hair: '#2e1f16', hairStyle: 'short', hat: { kind: 'hood', colour: '#5a1f1f' }, gilet: '#3d2c1f', skirts: '#5d4632', arms: [] },
  archer: { trousers: '#5a4a34', shoes: '#4a3524', hair: '#6a4327', hairStyle: 'short', hat: { kind: 'hood', colour: '#33492a' }, gilet: '#6e4a2c', skirts: '#4c6b3c', arms: [] },
  woman: { trousers: '#d8cbb0', shoes: '#6b452e', hair: '#7a4a2a', hairStyle: 'ponytail', hat: { kind: 'brim', colour: '#e6d6ac' }, arms: [] },
};

interface Piece {
  on: Joint;
  role: Wearing;
  geo: THREE.BufferGeometry;
}

/** A shirt worn outside the trousers. */
const LOOSE: Ring[] = [[-0.1, 0.178, 0.13], [0.08, 0.15, 0.11], [0.32, 0.186, 0.12], [0.405, 0.172, 0.094], [0.455, 0.105, 0.074], [0.5, 0.05, 0.052]];
const SKIRT: Ring[] = [[-0.45, 0.21, 0.18], [-0.2, 0.185, 0.155], [0.0, 0.186, 0.142], [0.1, 0.12, 0.09]];
/** Shorter, and wide enough to run in. */
const SKIRTS: Ring[] = [[-0.36, 0.25, 0.24], [-0.16, 0.215, 0.185], [0.0, 0.192, 0.15], [0.12, 0.165, 0.125]];

/** Everything someone has on. `far`: as few triangles as will do from a distance. */
function wardrobe(o: Outfit, far: boolean): Piece[] {
  const out: Piece[] = [];
  const put = (on: Joint, role: Wearing, geo: THREE.BufferGeometry, colour = '#ffffff') => {
    geo.deleteAttribute('uv');
    out.push({ on, role, geo: paint(geo, colour) });
  };
  /** A shape from only these of its slices, up close or far off (none: left out). Its ends are left open: they're inside something else. */
  const shape = (on: Joint, role: Wearing, rings: Ring[], around: number, [near, few]: [number[], number[]?], colour?: string, turn = 0, square = 2) => {
    const slices = far ? few : near;
    if (!slices) return;
    const sides = far ? Math.ceil(around / 2) + 1 : around;
    const g = loft(slices.map((i) => rings.at(i)!), square, sides, 1);
    g.setIndex(Array.from(g.index!.array).slice(0, sides * 6 * (slices.length - 1)));
    put(on, role, g.rotateX(turn), colour);
  };
  /** Little things on a face, only seen close to. */
  const dot = (size: [number, number, number], x: number, y: number, z: number, role: Wearing, colour?: string) => far || put('head', role, egg(size, 5).translate(x, y, z), colour);

  shape('hips', '', BREECHES, 8, [[0, 1, 2, 4]], o.trousers);
  if (!o.gilet || !far) shape('torso', 'shirt', LOOSE, 10, [[0, 1, 2, 3, 4, 5], [0, 2, 3, 5]], undefined, 0, 2.3);
  if (o.gilet) shape('torso', '', LOOSE.map(([y, x, z]) => [y, x + 0.012, z + 0.016]), 10, [[0, 1, 2, 3, 4], [0, 2, 3, 5]], o.gilet, 0, 2.3);
  if (o.skirt) shape('hips', 'shirt', SKIRT, 12, [[0, 1, 2, 3], [0, 3]]);
  if (o.skirts) shape('hips', '', SKIRTS, 12, [[0, 1, 2, 3], [0, 3]], o.skirts);

  shape('torso', 'skin', [[0.44, 0.052, 0.052], [0.6, 0.046, 0.054, 0.004]], 6, [[0, 1], [0, 1]]);
  shape('head', 'skin', HEAD, 9, [[0, 1, 3, 5, 7, 9], [0, 2, 6, 9]]);
  dot([0.026, 0.045, 0.03], 0, 0.09, 0.098, 'skin');
  for (const s of [-1, 1]) dot([0.018, 0.017, 0.012], s * 0.032, 0.115, 0.088, '', '#2f2118');
  dot([0.044, 0.012, 0.014], 0, 0.041, 0.085, '', '#a5564b');
  if (!o.hat) put('head', '', egg([0.176, 0.165, 0.2], far ? 5 : 8).translate(0, 0.16, -0.02), o.hair);
  shape('head', '', HAIR_BACK, 6, [[0, 1, 3], [0, 2]], o.hair);
  const lock = HAIR[o.hairStyle].locks[0];
  if (lock) shape('head', '', lock, 6, [[0, 1, 3, -1], [1, -1]], o.hair);
  if (o.hat?.kind === 'helm') {
    // A bucket with a slit to see through.
    shape('head', '', [[-0.03, 0.098, 0.112], [0.1, 0.104, 0.122], [0.21, 0.098, 0.114], [0.262, 0.052, 0.062], [0.27, 0.001, 0.001]], 12, [[0, 1, 2, 3, 4], [0, 2, 4]], o.hat.colour);
    put('head', '', new THREE.BoxGeometry(0.15, 0.018, 0.05).translate(0, 0.118, 0.106), '#0c0d10');
    put('head', '', new THREE.BoxGeometry(0.02, 0.24, 0.03).translate(0, 0.09, 0.118), '#e0a83c');
  } else if (o.hat?.kind === 'hood') {
    // Drawn round the face, and lying on the shoulders.
    put('head', '', new THREE.SphereGeometry(1, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.62).rotateX(-0.62).scale(0.112, 0.125, 0.128).translate(0, 0.118, -0.012), o.hat.colour);
    shape('torso', '', [[0.36, 0.2, 0.15], [0.44, 0.155, 0.12], [0.53, 0.085, 0.09]], 12, [[0, 1, 2], [0, 2]], o.hat.colour);
  } else if (o.hat) {
    const { kind, colour } = o.hat;
    put('head', '', new THREE.SphereGeometry(1, far ? 6 : 10, far ? 2 : 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(0.093, 0.098, 0.113).translate(0, 0.145, -0.004), colour);
    if (kind === 'kettle') shape('head', '', [[0.108, 0.168, 0.19], [0.116, 0.17, 0.192], [0.15, 0.094, 0.114]], 14, [[0, 1, 2], [0, 2]], colour);
    else if (kind === 'brim') {
      shape('head', '', [[0.128, 0.19, 0.205], [0.134, 0.19, 0.205], [0.15, 0.09, 0.108]], 12, [[0, 1, 2], [0, 2]], colour);
      shape('head', '', [[0.127, 0.08, 0.095], [0.128, 0.19, 0.205]], 12, [[0, 1], [0, 1]], colour); // seen from below
    } else shape('head', '', [[0.136, 0.06, 0.05, 0.125], [0.142, 0.07, 0.06, 0.12], [0.154, 0.07, 0.06, 0.095]], 8, [[0, 1, 2], [0, 2]], colour);
  }

  // Trousers hang straighter than boots; bare legs are slimmer.
  const calf = SHIN_SHAPE.map(([y, x, z, atZ]): Ring => (o.skirt ? [y, x * 0.85, z * 0.85, atZ] : [y, Math.max(x, 0.05), Math.max(z, 0.056), atZ]));
  for (const [side, s] of [['L', 1], ['R', -1]] as const) {
    shape(`arm${side}`, 'shirt', ARM(s), 7, [[0, 1, 2, 4, 6], [0, 2, 6]]);
    shape(`fore${side}`, o.short ? 'skin' : 'shirt', FOREARM, 6, [[0, 1, 2, 5], [1, 5]]);
    put(`fore${side}`, 'skin', egg([0.05, 0.12, 0.075], far ? 3 : 6).translate(0, -0.25, 0.004));
    if (!o.skirt) shape(`leg${side}`, '', THIGH_SHAPE, 7, [[0, 1, 3, 6, 7], [1, 3, 6]], o.trousers);
    shape(`shin${side}`, o.skirt ? 'skin' : '', calf, 7, [[0, 2, 4, 9], [0, 9]], o.skirt ? undefined : o.trousers);
    shape(`foot${side}`, '', FOOT, 7, [[0, 1, 3, 5, 6], [0, 3, 6]], o.shoes, Math.PI / 2);
  }
  return out;
}

// ---------- Standing still ----------

/** Heights off the ground of the ankle and the hips. */
const ANKLE = 0.045;
const HIPS = ANKLE + SHIN + THIGH - 0.04;

/** Where every joint is, standing with their arms like this. */
function standing(arms: Outfit['arms']): Record<Joint, THREE.Matrix4> {
  const root = new THREE.Object3D();
  const joints = {} as Record<Joint, THREE.Object3D>;
  const joint = (name: Joint, on: THREE.Object3D, at: [number, number, number], x = 0, z = 0) => {
    const o = new THREE.Object3D();
    o.position.set(...at);
    o.rotation.set(x, 0, z);
    on.add(o);
    return (joints[name] = o);
  };
  const hips = joint('hips', root, [0, HIPS, 0]);
  const torso = joint('torso', hips, [0, 0.12, 0]);
  joint('head', torso, [0, 0.53, 0.01]);
  (['L', 'R'] as const).forEach((side, i) => {
    const s = i ? -1 : 1;
    const [forward, out, bend] = arms[i];
    joint(`fore${side}`, joint(`arm${side}`, torso, [s * 0.205, 0.43, 0], forward, s * out), [0, -0.27, 0], bend);
    const shin = joint(`shin${side}`, joint(`leg${side}`, hips, [s * 0.09, 0.04, 0], 0, s * 0.05), [0, -THIGH, 0]);
    joint(`foot${side}`, shin, [0, -SHIN, 0], 0, s * -0.05);
  });
  root.updateMatrixWorld(true);
  return Object.fromEntries(Object.entries(joints).map(([name, o]) => [name, o.matrixWorld])) as Record<Joint, THREE.Matrix4>;
}

export const isPerson = (name: string) => name.startsWith('person');
/** How tall they are, near enough (m). */
export const PERSON_HEIGHT = 1.75;

/** Someone standing in the crowd, a shape for each colour they're in. */
export function bystander(name: string, far: boolean): { role: Wearing; geometry: THREE.BufferGeometry }[] {
  const outfit = OUTFITS[name];
  const at = standing(outfit.arms);
  const pieces = wardrobe(outfit, far);
  return (['shirt', 'skin', ''] as const).map((role) => ({ role, geometry: mergeGeometries(pieces.filter((p) => p.role === role).map((p) => p.geo.applyMatrix4(at[p.on])))! }));
}

// ---------- On bones ----------

/** What their own shirt and skin colours go in place of. */
export const SHIRT_MARK = '#ff00ff';
export const SKIN_MARK = '#00ffff';

/** Dresses a model file's person: its own body is swapped for one of ours, each piece fixed to a bone. It must be standing, arms down. */
export function dressBones(model: THREE.Object3D, name: string): void {
  let mesh: THREE.SkinnedMesh | undefined;
  model.traverse((o) => void (o instanceof THREE.SkinnedMesh && (mesh = o)));
  if (!mesh) return;
  const { bones, boneInverses } = mesh.skeleton;
  const bone = (...names: string[]) => bones.findIndex((b) => names.includes(b.name));
  const where = (i: number) => new THREE.Vector3().setFromMatrixPosition(bones[i].matrixWorld);
  const box = new THREE.Box3().setFromObject(model, true);
  /** Their size, next to one of ours. */
  const k = (box.max.y - box.min.y) / PERSON_HEIGHT;
  const FRONT = new THREE.Vector3(0, 0, 1);
  const at = {} as Record<Joint, { bone: number; matrix: THREE.Matrix4 }>;
  const upright = (joint: Joint, i: number, p: THREE.Vector3, wide = 1, tall = 1) =>
    void (at[joint] = { bone: i, matrix: new THREE.Matrix4().makeScale(k * wide, k * tall, k).setPosition(p) });
  /** From one joint down to the next, `long` for one of ours. */
  const along = (joint: Joint, i: number, from: THREE.Vector3, to: THREE.Vector3, long: number) => {
    const up = from.clone().sub(to);
    const tall = up.length() / long;
    const across = up.normalize().clone().cross(FRONT).normalize();
    const matrix = new THREE.Matrix4().makeBasis(across, up, across.clone().cross(up)).scale(new THREE.Vector3(k, tall, k)).setPosition(from);
    at[joint] = { bone: i, matrix };
  };

  const hip = where(bone('UpperLegL')).lerp(where(bone('UpperLegR')), 0.5);
  upright('hips', bone('Hips'), hip.clone().setY(hip.y - 0.04 * k));
  const waist = hip.clone().setY(hip.y + 0.08 * k);
  upright('torso', bone('Torso'), waist, 0.92, (where(bone('Neck')).y - waist.y) / (0.49 * k));
  const head = where(bone('Head'));
  upright('head', bone('Head'), head.setY(head.y - 0.005 * k));
  for (const [side, s] of [['L', 1], ['R', -1]] as const) {
    const [upper, lower] = [bone(`UpperArm${side}`), bone(`LowerArm${side}`)];
    const [shoulder, elbow, hand] = [upper, lower, bone(`Palm${side}`, `Wrist${side}`)].map(where);
    // Broad enough for our shirt.
    const out = Math.max(0, 0.185 * k - s * shoulder.x) * s;
    for (const p of [shoulder, elbow, hand]) p.x += out;
    along(`arm${side}`, upper, shoulder, elbow, 0.27);
    along(`fore${side}`, lower, elbow, hand, 0.2);
    const [thigh, shin, foot] = [bone(`UpperLeg${side}`), bone(`LowerLeg${side}`), bone(`Foot${side}`)];
    const ankle = where(foot);
    ankle.set(ankle.x, box.min.y + ANKLE * k, ankle.z + 0.03 * k);
    const top = where(thigh);
    top.x = s * Math.min(s * top.x, 0.095 * k);
    along(`leg${side}`, thigh, top, where(shin), THIGH);
    along(`shin${side}`, shin, where(shin), ankle, SHIN);
    upright(`foot${side}`, foot, ankle);
  }

  const marks = { shirt: SHIRT_MARK, skin: SKIN_MARK };
  const skinned = new THREE.Matrix4();
  const geos = wardrobe(OUTFITS[name], false).map(({ on, role, geo }) => {
    const { bone: i, matrix } = at[on];
    // Back to where it is before the bones move it.
    skinned.multiplyMatrices(bones[i].matrixWorld, boneInverses[i]).multiply(mesh!.bindMatrix);
    geo.applyMatrix4(skinned.invert().multiply(matrix));
    if (role) paint(geo, marks[role]);
    const n = geo.getAttribute('position').count;
    geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(Array.from({ length: n * 4 }, (_, v) => (v % 4 ? 0 : i)), 4));
    geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(Array.from({ length: n * 4 }, (_, v) => (v % 4 ? 0 : 1)), 4));
    return geo;
  });
  mesh.geometry = mergeGeometries(geos)!;
}

// A knight: the game's own rider in a full suit of plate, with a shield and a lance. Built in code from
// turned and rounded shapes, each hung from the rider's joints so it moves with them.
import type { ArmourId } from '../../shared/kit';
import * as THREE from 'three';
import { RIDER_COLOURS, type RiderChoice } from '../../shared/riders';
import { SHIN, THIGH } from '../game/body';
import { edge, egg, soft } from '../game/lowpoly';
import { buildRider, placeOnSeat, silksTexture, TORSO, type RiderParts, type RiderRig } from '../game/Rider';
import { shine } from '../game/shine';

// ---------- Metals ----------

/** A copy of a metal to change; `release` it when done. */
export const copyMetal = (from: THREE.MeshStandardMaterial) => shine(from.clone());

const steel = (color: string, roughness: number) => shine(new THREE.MeshStandardMaterial({ color, metalness: 1, roughness, side: THREE.DoubleSide }));

interface Finish {
  plate: THREE.MeshStandardMaterial;
  /** The joints' smaller plates, a shade darker. */
  lame: THREE.MeshStandardMaterial;
  trim: THREE.MeshStandardMaterial;
}

/** Coloured plate, trimmed with gold. */
const enamel = (plate: string, lame: string): Finish => ({ plate: steel(plate, 0.28), lame: steel(lame, 0.36), trim: steel('#e0a83c', 0.28) });

export const FINISHES: Record<ArmourId, Finish> = {
  steel: { plate: steel('#d3d8e0', 0.24), lame: steel('#a4abb6', 0.34), trim: steel('#e0a83c', 0.28) },
  gilded: { plate: steel('#e7b650', 0.25), lame: steel('#c9ccd2', 0.3), trim: steel('#f4e2b0', 0.25) },
  black: { plate: steel('#3a3d45', 0.3), lame: steel('#23252b', 0.38), trim: steel('#b3262a', 0.35) },
  red: enamel('#c0262c', '#7d1a20'),
  blue: enamel('#2c62c9', '#1b3d80'),
  green: enamel('#2a8f4c', '#1a5a31'),
  purple: enamel('#7a3fc0', '#4b2678'),
  pink: enamel('#e76ba6', '#a8436f'),
  white: enamel('#f7f5ef', '#c4c2bc'),
};
const DARK = new THREE.MeshBasicMaterial({ color: '#07080a' });

// ---------- Shapes ----------

type Profile = [radius: number, y: number][];

/** Turned on a lathe, then squashed to `sx`, `sz`. `from`..`to`: only that much of the way round (radians, 0 = front). */
function turned(profile: Profile, sx = 1, sz = 1, from = 0, to = Math.PI * 2, shape?: (v: THREE.Vector3) => void): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(profile.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal');
  const points = curve.getPoints(profile.length * 4).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y));
  const g = new THREE.LatheGeometry(points, 32, from, to - from).scale(sx, 1, sz);
  if (shape) {
    const pos = g.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      shape(v.fromBufferAttribute(pos, i));
      pos.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals();
  }
  return g;
}

const bell = (v: number, middle: number, width: number) => Math.exp(-(((v - middle) / width) ** 2));

/** An ostrich feather: a soft, flattened plume along a curve, fuller past the middle and drooping at the end. */
function feather(points: THREE.Vector3[], width: number): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const N = 18;
  const g = new THREE.TubeGeometry(curve, N, 1, 8);
  const pos = g.getAttribute('position');
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    const t = Math.floor(i / 9) / N;
    curve.getPointAt(Math.min(1, t), c);
    v.fromBufferAttribute(pos, i).sub(c);
    const barbs = 1 + (Math.floor(i / 9) % 2) * 0.16; // ragged edge
    v.multiplyScalar(width * Math.sin(Math.PI * (0.06 + 0.9 * t ** 0.8)) ** 0.8 * barbs);
    v.x *= 0.62;
    pos.setXYZ(i, c.x + v.x, c.y + v.y, c.z + v.z);
  }
  g.computeVertexNormals();
  return g;
}

/** The jousting shield: square-shouldered, with a notch for the lance, curved round the body. */
function shieldGeometry(grow: number, depth: number): THREE.BufferGeometry {
  const w = 0.2 + grow;
  const h = 0.25 + grow;
  const s = new THREE.Shape();
  s.moveTo(-w, h * 0.92);
  s.quadraticCurveTo(0, h * 1.06, w * 0.95, h * 0.92);
  s.lineTo(w, -h * 0.25);
  s.quadraticCurveTo(w * 0.8, -h * 0.85, 0, -h);
  s.quadraticCurveTo(-w * 0.8, -h * 0.85, -w, -h * 0.25);
  s.lineTo(-w, h * 0.3);
  s.absarc(-w, h * 0.48, h * 0.18, -Math.PI / 2, Math.PI / 2, false); // the notch
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2, curveSegments: 14 });
  const pos = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uv.setXY(i, 0.5 + x / 0.42, 0.5 + y / 0.52);
    pos.setZ(i, pos.getZ(i) - x * x * 1.3 - y * y * 0.25);
  }
  g.computeVertexNormals();
  return g;
}

// ---------- The suit ----------

interface Suit {
  /** The painted front of the shield, to dispose of. */
  face: THREE.Material;
  visor: THREE.Group;
}

/** `slung`: the shield on their back, leaving both arms free. */
export function putOn({ add, pivot, torso, head, shoulders, elbows, hips, knees }: RiderParts, f: Finish, choice: RiderChoice, slung = false): Suit {
  const main = RIDER_COLOURS[choice.silks];
  const accent = RIDER_COLOURS[choice.accent];

  // Breastplate and backplate, drawn in at the waist, with a keel down the front.
  add(
    torso,
    f.plate,
    turned([[0.195, -0.02], [0.186, 0.05], [0.205, 0.14], [0.232, 0.26], [0.236, 0.34], [0.205, 0.42], [0.13, 0.475]], 1, 0.76, 0, Math.PI * 2, (v) => {
      if (v.z > 0) v.z += 0.045 * bell(v.x, 0, 0.055) * bell(v.y, 0.2, 0.2) + 0.012 * bell(Math.abs(v.x), 0.12, 0.02) * bell(v.y, 0.3, 0.12);
    }),
  );
  add(torso, f.trim, edge(0.197, 1, 0.77, 0.009), [0, -0.015, 0]);
  add(torso, f.trim, edge(0.142, 1, 0.8, 0.009), [0, 0.468, 0]);
  // Skirt of three overlapping hoops.
  for (let i = 0; i < 3; i++) {
    add(torso, i % 2 ? f.lame : f.plate, turned([[0.192 + i * 0.014, -0.012 - i * 0.04], [0.212 + i * 0.016, -0.062 - i * 0.04]], 1.02, 0.84));
    add(torso, f.trim, edge(0.213 + i * 0.016, 1.02, 0.84, 0.004), [0, -0.062 - i * 0.04, 0]);
  }
  // Collar.
  add(torso, f.lame, turned([[0.135, 0.45], [0.098, 0.5], [0.092, 0.56]], 1, 1));

  // Helm. Skull with a comb, open at the face; the chin piece; and a pointed visor that lifts.
  const FACE = 1.05; // half the opening (radians)
  add(head, f.plate, turned([[0.1, -0.05], [0.116, 0.02], [0.128, 0.09], [0.131, 0.165]], 0.98, 1.1, FACE, Math.PI * 2 - FACE));
  add(head, f.plate, turned([[0.131, 0.165], [0.122, 0.205], [0.092, 0.245], [0.045, 0.268], [0, 0.274]], 0.98, 1.1));
  add(head, f.plate, new THREE.TorusGeometry(0.137, 0.011, 8, 28, Math.PI * 0.86).rotateZ(Math.PI * 0.07).rotateY(Math.PI / 2).scale(1, 0.96, 1.06), [0, 0.142, 0]);
  add(head, f.trim, edge(0.132, 0.98, 1.1, 0.006), [0, 0.167, 0]);
  const jut = (reach: number, y: number, tall: number) => (v: THREE.Vector3) => void (v.z += reach * bell(v.x, 0, 0.06) * bell(v.y, y, tall));
  add(head, f.plate, turned([[0.098, -0.055], [0.122, -0.01], [0.131, 0.045]], 0.99, 1.12, -FACE - 0.12, FACE + 0.12, jut(0.04, 0.03, 0.06)));
  add(head, f.lame, turned([[0.128, -0.075], [0.108, -0.045], [0.099, 0]], 1, 1.08));
  const visor = pivot(head, [0, 0.13, 0]);
  add(visor, f.plate, turned([[0.134, -0.098], [0.142, -0.05], [0.141, 0], [0.136, 0.045]], 1, 1.12, -FACE - 0.2, FACE + 0.2, jut(0.075, -0.045, 0.055)));
  // Eye slit, and breathing holes on both cheeks.
  add(visor, DARK, turned([[0.144, 0.004], [0.144, 0.019]], 1, 1.12, -0.82, 0.82, jut(0.055, -0.045, 0.055)));
  add(visor, f.trim, turned([[0.143, 0.024], [0.147, 0.028], [0.143, 0.032]], 1, 1.12, -FACE - 0.1, FACE + 0.1, jut(0.04, -0.045, 0.055)));
  for (const s of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const a = s * (0.34 + (i % 3) * 0.13);
      const y = -0.035 - Math.floor(i / 3) * 0.02;
      const v = new THREE.Vector3(Math.sin(a) * 0.144, y, Math.cos(a) * 0.144 * 1.12);
      jut(0.075, -0.045, 0.055)(v);
      add(visor, DARK, new THREE.SphereGeometry(0.0048, 6, 5), [v.x, v.y, v.z]);
    }
    add(visor, f.trim, new THREE.CylinderGeometry(0.019, 0.022, 0.014, 14).rotateZ(Math.PI / 2), [s * 0.137, 0, -0.005]);
  }
  // Plume, sweeping up and back from the crown.
  for (let i = 0; i < 7; i++) {
    const a = (i - 3) * 0.17;
    const long = 1 - Math.abs(i - 3) * 0.09;
    const p = (x: number, y: number, z: number) => new THREE.Vector3(x * long + a * 0.06, y * long, z * long);
    add(head, i % 2 ? accent : main, feather([p(0, 0, 0), p(a * 0.12, 0.13, -0.03), p(a * 0.28, 0.21, -0.13), p(a * 0.42, 0.17, -0.27), p(a * 0.5, 0.03, -0.37)], 0.05), [0, 0.262, -0.045]);
  }
  add(head, f.trim, new THREE.CylinderGeometry(0.016, 0.026, 0.04, 12), [0, 0.272, -0.045]);

  shoulders.forEach((sh, i) => {
    const s = i === 0 ? 1 : -1;
    // Shoulder: a big dome over three lames.
    add(sh, f.plate, new THREE.SphereGeometry(0.112, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56).scale(1, 0.95, 1.08).rotateZ(-s * 0.28), [s * 0.006, -0.012, 0]);
    add(sh, f.trim, edge(0.112, 1, 1.08, 0.006).rotateZ(-s * 0.28), [s * 0.002, -0.028, 0]);
    for (let k = 0; k < 3; k++) add(sh, k % 2 ? f.plate : f.lame, turned([[0.09 - k * 0.006, -0.03 - k * 0.035], [0.101 - k * 0.008, -0.075 - k * 0.035]], 1, 1.06));
    add(sh, f.trim, new THREE.SphereGeometry(0.02, 12, 8).scale(1, 1, 0.5), [s * 0.02, 0.0, 0.112]);
    // Upper arm, elbow with its fan, forearm, gauntlet.
    add(sh, f.plate, turned([[0.066, -0.12], [0.068, -0.17], [0.06, -0.235]]));
    const el = elbows[i];
    add(el, f.plate, new THREE.SphereGeometry(0.067, 18, 12));
    add(el, f.plate, new THREE.SphereGeometry(0.075, 18, 8).scale(0.22, 1, 1.05), [s * 0.055, 0, -0.012]);
    add(el, f.trim, new THREE.SphereGeometry(0.018, 10, 8).scale(0.6, 1, 1), [s * 0.076, 0, -0.012]);
    add(el, f.plate, turned([[0.05, -0.045], [0.062, -0.09], [0.056, -0.15], [0.047, -0.19]]));
    add(el, f.plate, turned([[0.074, -0.135], [0.058, -0.18], [0.05, -0.225]]));
    add(el, f.trim, edge(0.074, 1, 1, 0.005), [0, -0.135, 0]);
    add(el, f.lame, egg([0.09, 0.12, 0.1]), [0, -0.255, 0.005]);
    for (let k = 0; k < 3; k++) add(el, f.plate, soft([0.084, 0.03, 0.03]), [0, -0.232 - k * 0.024, 0.05 - k * 0.006]);
  });

  hips.forEach((hip, i) => {
    const s = i === 0 ? 1 : -1;
    // Thigh plate hanging from the skirt, thigh, knee with its fan, shin, foot.
    add(hip, f.plate, soft([0.15, 0.17, 0.035], 0.92, 1), [s * 0.02, -0.09, 0.088]);
    add(hip, f.plate, turned([[0.09, -0.06], [0.093, -0.16], [0.083, -0.28], [0.07, -THIGH + 0.03]], 0.94, 1.02), [0, 0, 0.004]);
    add(hip, f.trim, edge(0.071, 0.96, 1.04, 0.006), [0, -THIGH + 0.035, 0.004]);
    const knee = knees[i];
    add(knee, f.plate, new THREE.SphereGeometry(0.08, 20, 12).scale(0.95, 1, 1.08), [0, 0, 0.012]);
    add(knee, f.plate, new THREE.SphereGeometry(0.09, 18, 8).scale(0.2, 1, 1.1), [s * 0.068, -0.004, -0.01]);
    add(knee, f.trim, new THREE.SphereGeometry(0.02, 10, 8).scale(0.6, 1, 1), [s * 0.09, -0.004, -0.01]);
    add(knee, f.lame, turned([[0.074, -0.05], [0.079, -0.095]], 0.95, 1.05));
    add(
      knee,
      f.plate,
      turned([[0.068, -0.075], [0.081, -0.15], [0.07, -0.27], [0.055, -SHIN + 0.04]], 0.92, 1, 0, Math.PI * 2, (v) => {
        if (v.z > 0) v.z += 0.012 * bell(v.x, 0, 0.018);
      }),
    );
    add(knee, f.plate, soft([0.112, 0.094, 0.22]), [0, -SHIN, 0.03]);
    for (let k = 0; k < 4; k++) add(knee, k % 2 ? f.plate : f.lame, soft([0.114 - k * 0.013, 0.09 - k * 0.01, 0.065]), [0, -SHIN - k * 0.003, 0.09 + k * 0.038]);
    add(knee, f.trim, new THREE.CylinderGeometry(0.005, 0.005, 0.09, 6).rotateX(Math.PI / 2), [0, -SHIN + 0.03, -0.1]); // spur
    add(knee, f.trim, new THREE.CylinderGeometry(0.02, 0.02, 0.006, 8).rotateZ(Math.PI / 2), [0, -SHIN + 0.03, -0.145]);
  });

  // Shield, strapped to the left shoulder, or slung a little crooked with a strap across the chest.
  const shield = pivot(torso, slung ? [0, TORSO * 0.52, -0.25] : [0.2, TORSO * 0.62, 0.3]);
  if (slung) {
    shield.rotation.set(0.04, Math.PI, 0.22);
    add(torso, f.trim, new THREE.TorusGeometry(0.262, 0.012, 6, 40).scale(1, 1, 1.6).rotateX(Math.PI / 2).scale(0.98, 1, 0.78).rotateZ(0.85), [0, 0.24, 0.035]);
  } else shield.rotation.set(-0.06, 0.38, 0);
  add(shield, f.trim, shieldGeometry(0.012, 0.012), [0, 0, -0.008]);
  const paint = silksTexture(main, accent, choice.pattern);
  const face = new THREE.MeshStandardMaterial({ map: paint, color: paint ? '#ffffff' : main, roughness: 0.45, metalness: 0.1 });
  add(shield, face, shieldGeometry(0, 0.018));
  add(shield, f.trim, new THREE.SphereGeometry(0.03, 16, 10).scale(1, 1, 0.6), [0, 0.01, 0.03]);
  return { visor, face };
}

// ---------- The lance ----------

export interface Lance {
  /** The grip is at its origin, and it points along +z. */
  root: THREE.Group;
  /** What breaks off. */
  front: THREE.Group;
}

const BREAK_AT = 0.95;
const LANCE_REACH = 2.75;

/** A barber's-pole stripe for a lance, in two colours. */
function spiral(main: string, accent: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = main;
  g.fillRect(0, 0, 64, 64);
  g.fillStyle = accent;
  for (const x of [-64, 0, 64]) {
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x + 32, 0);
    g.lineTo(x + 96, 64);
    g.lineTo(x + 64, 64);
    g.closePath();
    g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** Its guard and point in this finish, its shaft in the rider's colours. */
export function buildLance(f: Finish, choice: RiderChoice, shadows: boolean): Lance & { dispose: () => void } {
  const root = new THREE.Group();
  const front = new THREE.Group();
  front.position.z = BREAK_AT;
  root.add(front);
  const geos: THREE.BufferGeometry[] = [];
  const map = typeof document === 'undefined' ? null : spiral(RIDER_COLOURS[choice.silks], RIDER_COLOURS[choice.accent]);
  const painted = new THREE.MeshStandardMaterial({ map, roughness: 0.5 });
  const put = (on: THREE.Object3D, m: THREE.Material, g: THREE.BufferGeometry, z: number) => {
    geos.push(g);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.z = z;
    mesh.castShadow = shadows;
    on.add(mesh);
  };
  /** A round shaft from z0 to z1, its stripes a steady width along it. */
  const shaft = (r0: number, r1: number, z0: number, z1: number) => {
    const g = new THREE.CylinderGeometry(r1, r0, z1 - z0, 14).rotateX(Math.PI / 2);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * (z1 - z0) * 2.4);
    return g;
  };
  const between = (r0: number, r1: number, z0: number, z1: number, on = root, base = 0) => put(on, painted, shaft(r0, r1, z0, z1), (z0 + z1) / 2 - base);
  between(0.03, 0.042, -0.8, -0.1);
  between(0.024, 0.024, -0.1, 0.1);
  between(0.046, 0.036, 0.1, BREAK_AT);
  between(0.036, 0.021, BREAK_AT, LANCE_REACH - 0.06, front, BREAK_AT);
  // The guard over the hand, and the three-pronged tip.
  put(root, f.plate, turned([[0.03, 0], [0.055, -0.02], [0.1, -0.07], [0.145, -0.16]]).rotateX(Math.PI / 2), 0.17);
  put(root, f.trim, edge(0.145, 1, 1, 0.006).rotateX(Math.PI / 2), 0.01);
  put(front, f.plate, new THREE.CylinderGeometry(0.03, 0.022, 0.06, 12).rotateX(Math.PI / 2), LANCE_REACH - BREAK_AT - 0.05);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2;
    put(front, f.plate, new THREE.ConeGeometry(0.012, 0.05, 8).rotateX(Math.PI / 2).translate(Math.cos(a) * 0.02, Math.sin(a) * 0.02, 0), LANCE_REACH - BREAK_AT);
  }
  return {
    root,
    front,
    dispose: () => {
      geos.forEach((g) => g.dispose());
      painted.dispose();
      map?.dispose();
    },
  };
}

// ---------- The knight ----------

export interface KnightModel {
  rig: RiderRig;
  visor: THREE.Group;
  lance: Lance;
  dispose: () => void;
}

export function buildKnight(choice: RiderChoice, metal: ArmourId, shadows: boolean): KnightModel {
  const f = FINISHES[metal];
  let worn!: ReturnType<typeof putOn>;
  const rig = buildRider(choice, shadows, (on) => void (worn = putOn(on, f, choice)));
  const lance = buildLance(f, choice, shadows);
  return {
    rig,
    visor: worn.visor,
    lance,
    dispose: () => {
      rig.dispose();
      worn.face.dispose();
      lance.dispose();
    },
  };
}

export interface KnightPose {
  /** 0 lance upright .. 1 levelled. */
  lower: number;
  speed: number;
  /** The horse's stride, 0..1. */
  cycle: number;
  /** 0 up .. 1 shut. */
  visor: number;
  /** Rocked back by a blow, 0..1, and sat tight for one. */
  recoil: number;
  brace: number;
  /** Lance raised to the crowd. */
  cheer: number;
  /** Where the lance points when levelled. */
  target: THREE.Vector3;
}

const _hand = new THREE.Vector3();
const _to = new THREE.Vector3();
const _up = new THREE.Vector3();
const FORWARD = new THREE.Vector3(0, 0, 1);

/** Sit the knight in the saddle: long-legged and upright, shield forward, lance in the right hand. */
export function poseKnight(k: KnightModel, seat: THREE.Object3D, p: KnightPose): void {
  const { rig: r } = k;
  placeOnSeat(r, seat);
  const jog = Math.sin(p.cycle * Math.PI * 2) * Math.min(1, p.speed / 8);
  r.body.position.set(0, 0.012 + 0.018 * Math.max(0, jog), 0);
  r.body.rotation.set(0, 0, 0);
  const lean = 0.06 + 0.13 * p.lower + 0.16 * p.brace + 0.03 * jog - 0.62 * p.recoil;
  r.torso.rotation.set(lean, -0.14 * p.lower + 0.3 * p.recoil, 0);
  r.head.rotation.set(-lean * 0.75 + 0.06 * p.lower, 0.14 * p.lower, 0);
  for (let i = 0; i < 2; i++) {
    r.hips[i].rotation.set(-0.62, 0, (i === 0 ? 1 : -1) * 0.52);
    r.knees[i].rotation.set(0.42, 0, 0);
  }
  // Left: reins, behind the shield. Right: the lance, on the thigh, tucked under the arm, or held high.
  r.shoulders[0].rotation.set(0.05, 0, -0.1);
  r.elbows[0].rotation.set(-1.0, 0, 0);
  const mix = (carry: number, couch: number, high: number) => (carry + (couch - carry) * p.lower) * (1 - p.cheer) + high * p.cheer;
  r.shoulders[1].rotation.set(mix(-0.3, 0.42, -2.7), 0, mix(-0.16, -0.8, -0.25));
  r.elbows[1].rotation.set(mix(-1.05, -1.95, -0.25), 0, 0);
  k.visor.rotation.x = -1.15 * (1 - p.visor);

  r.root.updateMatrixWorld(true);
  const { root: lance } = k.lance;
  r.elbows[1].localToWorld(_hand.set(0, -0.255, 0.02));
  lance.position.copy(_hand);
  _to.copy(p.target).sub(_hand).normalize();
  // Upright, it leans forward a little.
  _up.set(0, 1, 0).applyQuaternion(r.root.quaternion).addScaledVector(FORWARD.set(0, 0, 1).applyQuaternion(r.root.quaternion), 0.12).normalize();
  const t = THREE.MathUtils.smoothstep(p.lower, 0, 1);
  const angle = _up.angleTo(_to) * t;
  const axis = _hand.crossVectors(_up, _to);
  if (axis.lengthSq() > 1e-8) _up.applyAxisAngle(axis.normalize(), angle);
  lance.quaternion.setFromUnitVectors(FORWARD.set(0, 0, 1), _up);
}

// How each animal looks. To add one: put its model in public/models/animals and add it to a list here.
import * as THREE from 'three';
import type { Animal } from '../../../sim/content/animals';
import { dressBones, SHIRT_MARK, SKIN_MARK } from '../../crowd';
import { fitter } from '../../soften';
import { flap, topple } from '../../tumble';
import { SHIRT_COLOURS, SKIN_COLOURS } from '../props';
import { addSign, moveSign } from './signs';
import { soldierLooks } from './soldiers';
import type { AnimalLook } from './types';

/** Repaint in one colour, keeping the light and dark of the original. */
const repaint = (colour: string, brightness: number) => {
  const to = new THREE.Color(colour);
  return (c: THREE.Color) => {
    const l = (0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b) * brightness;
    c.setRGB(to.r * l, to.g * l, to.b * l);
  };
};

const flat = (points: number[], colour: string, opacity = 1) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.computeVertexNormals();
  return new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: colour, side: THREE.DoubleSide, transparent: opacity < 1, opacity, depthWrite: opacity === 1 }));
};

const named = <T extends THREE.Object3D>(o: T, name: string): T => {
  o.name = name;
  return o;
};

/** Tints for models that come in one colour. */
const WILD_COATS = ['#ffffff', '#8a5a3a', '#4a3a32', '#c79a68'].map((c) => new THREE.Color(c));

/** Towards this colour, by so much. */
const _to = new THREE.Color();
const tint = (c: THREE.Color, colour: string, by: number) => c.lerp(_to.set(colour), THREE.MathUtils.clamp(by, 0, 1));
/** 0 below a, 1 above b. */
const over = (v: number, a: number, b: number) => THREE.MathUtils.smoothstep(v, a, b);
const is = (c: THREE.Color, colour: string) => ((_to.set(colour), Math.abs(_to.r - c.r) + Math.abs(_to.g - c.g) + Math.abs(_to.b - c.b)) < 0.02);

/** A pointed bit (claw, tusk, bristle), its base at the origin. `lean`: tipped forward; `out`: to the side (radians). */
const spike = (r: number, long: number, colour: string, lean: number, out = 0) => {
  const m = new THREE.Mesh(new THREE.ConeGeometry(r, long, 6).translate(0, long / 2, 0), new THREE.MeshStandardMaterial({ color: colour }));
  m.rotation.set(lean, 0, out);
  return m;
};

/** Small eyes, round ears, and claws. */
function bearFace(model: THREE.Object3D): void {
  const f = fitter(model);
  f.eyes('head', 0.74, 0.88, 0.032, '#c77a22');
  for (const s of [1, -1]) {
    const ear = f.part(new THREE.SphereGeometry(0.07, 14, 10).scale(1, 1, 0.6), '#5a3a1c');
    const inside = f.part(new THREE.SphereGeometry(0.045, 12, 8).scale(1, 1, 0.5), '#2b1a0c');
    inside.position.set(0, 0.008, 0.028);
    ear.add(inside);
    ear.rotation.z = -s * 0.35;
    const at = f.skin([0.5 + s * 0.17, 1, 0.77], [0, -1, 0]);
    f.fix('head', ear, at?.setY(at.y + f.size.y * 0.03) ?? null);
  }
  ['leg0', 'leg1', 'leg2', 'leg3'].forEach((leg, i) => {
    const s = i % 2 ? -1 : 1;
    for (let k = 0; k < 4; k++) {
      const x = 0.5 + s * (0.17 + k * 0.045);
      const at = f.skin([x, 0.035, i < 2 ? 0.6 : 0.24], [0, 0, -1]);
      f.fix(leg, spike(0.013, 0.06, '#d9ceb4', 1.9), at);
    }
  });
}

/** Tusks, and a ridge of bristles down its back. */
function boarFace(model: THREE.Object3D): void {
  const f = fitter(model);
  f.eyes('Head', 0.68, 0.87, 0.018, '#2a1408');
  for (const s of [1, -1]) f.fix('Head', spike(0.02, 0.13, '#efe6cd', 0.35, -s * 0.5), f.skin([0.5, 0.47, 0.955], [-s, 0, 0]));
  for (let i = 0; i < 15; i++) {
    const along = 0.42 + i * 0.03;
    const at = f.skin([0.5, 1, along], [0, -1, 0]);
    const bristle = spike(0.034, 0.12 - Math.abs(i - 7) * 0.006, '#2c1d13', -0.75);
    f.fix(along > 0.8 ? 'Head' : along > 0.7 ? 'Neck' : 'Body', bristle, at?.setY(at.y - f.size.y * 0.02) ?? null);
  }
}

/** A ring through its nose. */
function bullFace(model: THREE.Object3D): void {
  const f = fitter(model);
  const ring = f.part(new THREE.TorusGeometry(0.034, 0.007, 8, 20), '#d9a93f');
  const nose = f.skin([0.5, 0.69, 1], [0, 0, -1]);
  f.fix('Head', ring, nose?.setY(nose.y - f.size.y * 0.03) ?? null);
}

/** Dark along the back, pale under the chin, chest and belly. */
const wolfCoat: AnimalLook['recolour'] = (c, x, y, z) => {
  if (is(c, '#292929') || is(c, '#141414')) return;
  tint(c, '#3c4046', 0.75 * over(y, 0.62, 0.86) * (1 - over(Math.abs(x), 0.08, 0.17)));
  tint(c, '#c9c4b8', 0.6 * over(z, 0.2, 0.75) * (1 - over(y, 0.5, 0.68)));
};

const biting = (a: Animal) => a.mode === 'chase' && a.cooldown > 3.4;

const hunterClip: AnimalLook['clip'] = (a) => (biting(a) ? 'attack' : null);

/** A V of ripples trailing behind something swimming. */
const wake = (length: number, width: number) =>
  named(flat([0.12, 0, 0.3, width, 0, -length, width * 0.72, 0, -length, -0.12, 0, 0.3, -width * 0.72, 0, -length, -width, 0, -length], '#eaf6ff', 0.45), 'wake');

const showWake = (model: THREE.Object3D, a: Animal, y: number) => {
  const w = model.getObjectByName('wake');
  if (!w) return;
  w.visible = a.speed > 0.15 && a.alt === 0 && a.mode !== 'lunge';
  w.position.y = y;
  w.scale.setScalar(Math.min(1.6, 0.5 + a.speed * 0.4));
};

const CROC_LOW = -0.3;

const ducks: AnimalLook = {
  model: 'duck',
  size: 0.42,
  // The model is all black with an orange beak and feet: a brown body, and a green head like a drake's.
  recolour: (c, _x, y) => {
    if (c.r + c.g + c.b < 0.12) c.set(y > 0.29 ? '#1f6b45' : y > 0.26 ? '#f2f2ea' : '#8d7458');
  },
  extras: () =>
    [1, -1].map((s) => {
      const wing = named(flat([0, 0, 0.1, 0, 0, -0.12, s * 0.42, 0, -0.1], '#6d5a45'), s > 0 ? 'wingL' : 'wingR');
      wing.position.set(s * 0.06, 0.2, 0);
      return wing;
    }).concat(wake(1, 0.3)),
  pose(model, a, t) {
    const flying = a.mode === 'fly';
    if (!flying) model.position.y -= 0.12; // afloat, feet under water
    else model.rotation.x = -0.25;
    for (const s of [1, -1]) {
      const wing = model.getObjectByName(s > 0 ? 'wingL' : 'wingR');
      if (!wing) continue;
      wing.visible = flying;
      wing.rotation.z = s * Math.sin(t * 22 + a.id) * 0.9;
    }
    showWake(model, a, 0.125);
  },
};

const LIMBS = /^(Upper|Lower)(Arm|Leg)/;
const _turn = new THREE.Quaternion();
const _angles = new THREE.Euler();

/** Their arms and legs, as they were when they were hit. */
function limbsOf(model: THREE.Object3D): { bone: THREE.Object3D; rest: THREE.Quaternion }[] {
  if (!model.userData.limbs) {
    const limbs: ReturnType<typeof limbsOf> = [];
    model.traverse((o) => void (LIMBS.test(o.name) && limbs.push({ bone: o, rest: o.quaternion.clone() })));
    model.userData.limbs = limbs;
  }
  return model.userData.limbs;
}

/** Knocked down: over backwards about their middle, limbs flying, to end up flat on their back. */
function fallen(model: THREE.Object3D, a: Animal): void {
  if (a.mode !== 'dead') return;
  const since = -a.timer;
  const t = topple(model, a.heading, since);
  limbsOf(model).forEach(({ bone, rest }, i) => {
    const loose = 0.25 * Math.sin(a.id + i * 2.4) * t.down;
    bone.quaternion.copy(rest).multiply(_turn.setFromEuler(_angles.set(flap(since, i, t.flail) + loose, 0, flap(since, i + 3, t.flail) * 0.7 + loose)));
  });
}

/** What to colour their shirt and skin instead of. */
const [SHIRT, SKIN] = [SHIRT_MARK, SKIN_MARK].map((c) => new THREE.Color(c));

/** Someone in the crowd: the model's bones and how they move, in our own clothes. */
const person = (model: string, size: number): AnimalLook => ({
  model,
  finish: 'none',
  size,
  walkAt: 1.4,
  runAt: 4.5,
  variants: SHIRT_COLOURS.length,
  rebuild: (m) => dressBones(m, model),
  clip: (a) => ((a.mode === 'cheer' || a.sign !== undefined) && a.speed < 0.2 ? 'cheer' : null),
  dress: (m, a, racers) => void (a.sign !== undefined && addSign(m, a.sign, racers)),
  pose(model, a) {
    fallen(model, a);
    moveSign(model);
  },
  recolour(c, _x, _y, _z, variant) {
    if (c.equals(SHIRT)) c.copy(SHIRT_COLOURS[variant]);
    else if (c.equals(SKIN)) c.copy(SKIN_COLOURS[(variant * 3) % SKIN_COLOURS.length]);
  },
});

export const ANIMAL_LOOKS: Record<string, AnimalLook> = {
  wolf: {
    model: 'wolf',
    finish: 'round',
    rebuild: (m) => fitter(m).eyes('Head', 0.83, 0.905, 0.02, '#e2a52e'),
    recolour: wolfCoat,
    size: 1.0,
    walkAt: 1.3,
    runAt: 9,
    clip: hunterClip,
    pose(model, a) {
      // Crouched, about to spring.
      if (!a.winding) return;
      model.rotation.x += 0.22;
      model.position.y -= 0.1;
    },
  },
  coyote: { model: 'wolf', size: 0.8, walkAt: 1.2, runAt: 8, clip: hunterClip, recolour: repaint('#f0b878', 1.25) },
  deer: { model: 'deer', size: 1.5, walkAt: 1.2, runAt: 8 },
  stag: { model: 'stag', size: 2.15, walkAt: 1.3, runAt: 8 },
  fox: { model: 'fox', size: 0.7, walkAt: 1.2, runAt: 7 },
  cow: { model: 'cow', size: 1.65, walkAt: 0.8, runAt: 5, rebuild: (m) => fitter(m).eyes('Head', 0.87, 0.89, 0.022, '#3a2416') },
  sheep: { model: 'sheep', size: 1.05, walkAt: 0.8, runAt: 5, rebuild: (m) => fitter(m).eyes('head', 0.82, 0.89, 0.024, '#c9a24a') },
  donkey: { model: 'donkey', size: 1.45, walkAt: 1.1, runAt: 7 },
  alpaca: { model: 'alpaca', size: 1.6, walkAt: 1.1, runAt: 7 },
  pig: { model: 'pig', size: 0.8, walkAt: 0.8, runAt: 5 },
  boar: {
    model: 'pig',
    finish: 'round',
    size: 0.9,
    walkAt: 0.9,
    runAt: 6,
    rebuild: boarFace,
    recolour(c, _x, y) {
      c.set('#6b513c');
      tint(c, '#38281d', over(y, 0.5, 0.85));
      tint(c, '#241a14', 1 - over(y, 0.12, 0.3)); // legs
    },
  },
  wildhorse: { model: 'wildhorse', size: 2.05, walkAt: 1.4, runAt: 11, variants: WILD_COATS.length, recolour: (c, _x, _y, _z, variant) => c.multiply(WILD_COATS[variant]) },
  husky: { model: 'husky', size: 0.85, walkAt: 1.2, runAt: 8 },
  dog: { model: 'dog', size: 0.6, walkAt: 1.2, runAt: 7 },
  zebra: { model: 'zebra', size: 1.55, walkAt: 1.2, runAt: 9 },
  bull: {
    model: 'bull',
    finish: 'round',
    rebuild: bullFace,
    recolour(c, _x, y, z) {
      if (is(c, '#4d4f49')) c.set('#5a4230'); // round the eyes, and the end of its tail
      if (!is(c, '#292929')) return;
      c.set('#2e211b');
      tint(c, '#6b4a32', 0.7 * over(y, 1.1, 1.65) * (1 - over(z, 0.2, 0.9))); // a paler saddle, black in front
    },
    size: 1.75,
    walkAt: 0.9,
    runAt: 9,
    pose(model, a, t) {
      // Head down, pawing the ground, before it charges.
      if (a.mode === 'paw') model.rotation.x += 0.12 + Math.sin(t * 14) * 0.03;
    },
  },
  bear: {
    model: 'bear',
    finish: 'round',
    rebuild: bearFace,
    recolour(c, _x, y, z) {
      if (!is(c, '#583b1d')) return;
      c.multiplyScalar(1.5); // seen at night, too
      tint(c, '#8a6236', 0.7 * over(y, 0.85, 1.35) * over(z, -0.5, 0.4)); // the hump and shoulders, tipped with gold
      tint(c, '#2b1a0c', 0.75 * (1 - over(y, 0.1, 0.55))); // dark legs
    },
    size: 1.45,
    walkAt: 1.1,
    runAt: 9,
    pose(model, a) {
      // Up on its hind legs before it charges.
      const up = a.mode === 'rear' ? Math.min(1, (0.8 - a.timer) / 0.3) : 0;
      model.rotation.x -= up * 0.95;
      model.position.y += up * 0.6;
    },
  },
  crocodile: {
    model: 'crocodile',
    finish: 'round',
    recolour: (c) => c.multiplyScalar(1.7),
    size: 3.4,
    long: true,
    runAt: 2.5,
    clip: () => 'run', // swimming: its only clip
    extras: () => [wake(3.2, 1.1)],
    pose(model, a, t) {
      // Eyes and back showing; it comes up out of the water when it goes for you.
      const up = a.mode === 'windup' ? 0.12 : a.mode === 'lunge' ? 0.34 : 0;
      model.position.y += CROC_LOW + up + Math.sin(t * 1.4 + a.id) * 0.02;
      if (a.mode === 'lunge') model.rotation.x -= 0.2;
      showWake(model, a, -CROC_LOW - up + 0.02);
    },
  },
  rattlesnake: { model: 'snake', size: 0.55, clip: (a) => (a.mode === 'idle' ? 'idle' : 'attack'), recolour: (c) => c.g > c.r * 1.25 && repaint('#c89a5c', 2.4)(c) },
  duck: ducks,
  man: person('man', 1.78),
  woman: person('woman', 1.68),
  ...soldierLooks(fallen),
  frog: {
    model: 'frog',
    size: 0.17,
    clip: (a) => (a.mode === 'hop' ? 'jump' : 'idle'),
    // Sitting on a lily pad.
    extras: () => {
      const pad = named(new THREE.Mesh(new THREE.CircleGeometry(0.34, 14, 0.25, Math.PI * 2 - 0.5), new THREE.MeshLambertMaterial({ color: '#4c8f3c', side: THREE.DoubleSide })), 'pad');
      pad.rotation.x = -Math.PI / 2;
      return [pad];
    },
    pose(model, a) {
      const pad = model.getObjectByName('pad');
      if (pad) pad.visible = a.mode !== 'hop';
      if (a.mode === 'hop') model.position.y += Math.sin(Math.min(1, a.timer / 0.6) * Math.PI) * 0.45;
      else model.position.y += 0.02;
    },
  },
};
export type { Racer } from './signs';
export type { AnimalLook, Clip } from './types';

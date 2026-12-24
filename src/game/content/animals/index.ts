// How each animal looks. To add one: put its model in public/models/animals and add it to a list here.
import * as THREE from 'three';
import type { Animal } from '../../../sim/content/animals';
import { dressBones, SHIRT_MARK, SKIN_MARK } from '../../crowd';
import { flap, tumble } from '../../tumble';
import { SHIRT_COLOURS, SKIN_COLOURS } from '../props';
import { addSign, moveSign } from './signs';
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
const BOAR = new THREE.Color('#6b4a38');
const WILD_COATS = ['#ffffff', '#8a5a3a', '#4a3a32', '#c79a68'].map((c) => new THREE.Color(c));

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

/** Height of someone's middle, which they turn over about (m). */
const MIDDLE = 0.95;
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

/** What to colour their shirt and skin instead of. */
const [SHIRT, SKIN] = [SHIRT_MARK, SKIN_MARK].map((c) => new THREE.Color(c));

/** Someone in the crowd: the model's bones and how they move, in our own clothes. */
const person = (model: string, size: number): AnimalLook => ({
  model,
  size,
  walkAt: 1.4,
  runAt: 4.5,
  variants: SHIRT_COLOURS.length,
  rebuild: (m) => dressBones(m, model),
  clip: (a) => ((a.mode === 'cheer' || a.sign !== undefined) && a.speed < 0.2 ? 'cheer' : null),
  dress: (m, a, racers) => void (a.sign !== undefined && addSign(m, a.sign, racers)),
  pose(model, a) {
    if (a.mode === 'dead') {
      // Over backwards about their middle, limbs flying, to end up flat on their back.
      const since = -a.timer;
      const t = tumble(since);
      model.rotation.x -= t.over;
      model.position.y += t.lift + MIDDLE * (1 - t.down) + 0.14 * t.down - MIDDLE * Math.cos(t.over);
      model.position.x += Math.sin(a.heading) * MIDDLE * Math.sin(t.over);
      model.position.z += Math.cos(a.heading) * MIDDLE * Math.sin(t.over);
      limbsOf(model).forEach(({ bone, rest }, i) => {
        const loose = 0.25 * Math.sin(a.id + i * 2.4) * t.down;
        bone.quaternion.copy(rest).multiply(_turn.setFromEuler(_angles.set(flap(since, i, t.flail) + loose, 0, flap(since, i + 3, t.flail) * 0.7 + loose)));
      });
    }
    moveSign(model);
  },
  recolour(c, _x, _y, _z, variant) {
    if (c.equals(SHIRT)) c.copy(SHIRT_COLOURS[variant]);
    else if (c.equals(SKIN)) c.copy(SKIN_COLOURS[(variant * 3) % SKIN_COLOURS.length]);
  },
});

export const ANIMAL_LOOKS: Record<string, AnimalLook> = {
  wolf: { model: 'wolf', size: 1.0, walkAt: 1.3, runAt: 9, clip: hunterClip },
  coyote: { model: 'wolf', size: 0.8, walkAt: 1.2, runAt: 8, clip: hunterClip, recolour: repaint('#f0b878', 1.25) },
  deer: { model: 'deer', size: 1.5, walkAt: 1.2, runAt: 8 },
  stag: { model: 'stag', size: 2.15, walkAt: 1.3, runAt: 8 },
  fox: { model: 'fox', size: 0.7, walkAt: 1.2, runAt: 7 },
  cow: { model: 'cow', size: 1.65, walkAt: 0.8, runAt: 5 },
  sheep: { model: 'sheep', size: 1.05, walkAt: 0.8, runAt: 5 },
  donkey: { model: 'donkey', size: 1.45, walkAt: 1.1, runAt: 7 },
  alpaca: { model: 'alpaca', size: 1.6, walkAt: 1.1, runAt: 7 },
  pig: { model: 'pig', size: 0.8, walkAt: 0.8, runAt: 5 },
  boar: { model: 'pig', size: 0.9, walkAt: 0.9, runAt: 6, recolour: (c) => c.multiply(BOAR) },
  wildhorse: { model: 'wildhorse', size: 2.05, walkAt: 1.4, runAt: 11, variants: WILD_COATS.length, recolour: (c, _x, _y, _z, variant) => c.multiply(WILD_COATS[variant]) },
  husky: { model: 'husky', size: 0.85, walkAt: 1.2, runAt: 8 },
  dog: { model: 'dog', size: 0.6, walkAt: 1.2, runAt: 7 },
  zebra: { model: 'zebra', size: 1.55, walkAt: 1.2, runAt: 9 },
  bull: {
    model: 'bull',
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

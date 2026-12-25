// What riders carry in races: the thing in their hand, and what flies from it. The arm that uses it is in Rider.tsx.
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { timeToHit, WEAPONS, type WeaponId } from '../../shared/kit';
import type { RiderChoice } from '../../shared/riders';
import { buildLance, FINISHES } from '../joust/armour';
import { clock } from '../net/session';
import type { Animal } from '../sim/content/animals';
import { groundY, type Course } from '../sim/course';
import { box, cyl, ico, soft } from './lowpoly';
import type { RiderHolder } from './Rider';
import { play, type SoundName } from './sound/player';

/** One use of a weapon, as it's drawn. */
export interface Strike {
  /** Local clock (s) when it was used, and seconds until it lands. */
  at: number;
  lands: number;
  /** There's something there for it to hit. */
  hits: boolean;
  /** Where it's going now (what it hits may move). */
  aim: (out: THREE.Vector3) => unknown;
}

/** Whoever holds a weapon, and the last time they used it. */
export interface Striker {
  strike: Strike | null;
}

/** Seconds since they last used it. */
export const sinceStrike = (s: Striker) => (s.strike ? clock() - s.strike.at : Infinity);

const _to = new THREE.Vector3();

/** Use a weapon from (x, y, z), facing `heading`. `aim`: what it's to hit, or null to miss straight ahead. */
export function use(s: Striker, weapon: WeaponId, x: number, y: number, z: number, heading: number, aim: Strike['aim'] | null): void {
  const { reach } = WEAPONS[weapon];
  const miss: Strike['aim'] = (out) => out.set(x + Math.sin(heading) * reach, y + 0.6, z + Math.cos(heading) * reach);
  (aim ?? miss)(_to);
  s.strike = { at: clock(), lands: timeToHit(weapon, Math.hypot(_to.x - x, _to.z - z)), hits: !!aim, aim: aim ?? miss };
}

/** An animal or person on the course, as somewhere to aim. */
export const aimAtAnimal =
  (course: Course, a: Animal): Strike['aim'] =>
  (out) =>
    out.set(a.x, groundY(course, a.x, a.z) + a.alt + 0.6, a.z);

// ---------- In the hand ----------

const LEATHER = new THREE.MeshLambertMaterial({ color: '#5b3420' });
const PURPLE = new THREE.MeshLambertMaterial({ color: '#5a2f96' });
const PAGES = new THREE.MeshLambertMaterial({ color: '#f3ead2', emissive: '#ff9a3c', emissiveIntensity: 0.25 });
const ROPE = new THREE.MeshLambertMaterial({ color: '#c9a566' });

/** A bow's curve, its back away from the rider. */
const BOW = new THREE.CatmullRomCurve3([[0.65, 0.17], [0.46, 0.0], [0.18, -0.06], [0, -0.02], [-0.18, -0.06], [-0.46, 0.0], [-0.65, 0.17]].map(([z, y]) => new THREE.Vector3(0, y, z)));

interface Held {
  root: THREE.Object3D;
  dispose: () => void;
}

function partsOf(parts: [THREE.BufferGeometry, THREE.Material][]): Held {
  const root = new THREE.Group();
  for (const [g, m] of parts) root.add(new THREE.Mesh(g, m));
  return { root, dispose: () => parts.forEach(([g]) => g.dispose()) };
}

/** Held in the right fist: the forearm runs down −y, and +z is up when it's held out in front. */
function heldWeapon(weapon: WeaponId, rider: RiderChoice): Held {
  const { plate, trim } = FINISHES.steel;
  switch (weapon) {
    case 'lance':
      return buildLance(FINISHES.steel, rider, false);
    case 'sword':
      return partsOf([
        [cyl(0.016, 0.016, 0.17, 8).rotateX(Math.PI / 2), LEATHER],
        [ico(0.028, 1).translate(0, 0, -0.1), trim],
        [box(0.026, 0.2, 0.03).translate(0, 0, 0.095), trim],
        [box(0.012, 0.052, 0.7).translate(0, 0, 0.45), plate],
        [new THREE.ConeGeometry(0.037, 0.12, 4).rotateY(Math.PI / 4).scale(0.23, 1, 1).rotateX(Math.PI / 2).translate(0, 0, 0.86), plate],
      ]);
    case 'hammer':
      return partsOf([
        [cyl(0.019, 0.019, 1.05, 8).rotateX(Math.PI / 2).translate(0, 0, 0.36), LEATHER],
        [soft([0.17, 0.34, 0.17]).translate(0, 0, 0.88), plate],
        [box(0.185, 0.05, 0.185).translate(0, 0.12, 0.88), trim],
        [box(0.185, 0.05, 0.185).translate(0, -0.12, 0.88), trim],
        [new THREE.ConeGeometry(0.045, 0.2, 4).rotateX(Math.PI / 2).translate(0, 0, 1.05), plate],
        [ico(0.032, 1).translate(0, 0, -0.18), trim],
      ]);
    case 'bow':
      return partsOf([
        [new THREE.TubeGeometry(BOW, 28, 0.02, 7), LEATHER],
        [cyl(0.004, 0.004, 1.3, 4).rotateX(Math.PI / 2).translate(0, 0.17, 0), PAGES],
        [cyl(0.026, 0.026, 0.16, 8).rotateX(Math.PI / 2).translate(0, -0.02, 0), trim],
        [cyl(0.008, 0.008, 0.66, 5).translate(0.02, -0.13, 0.02), ROPE],
        [new THREE.ConeGeometry(0.02, 0.08, 5).rotateX(Math.PI).translate(0.02, -0.5, 0.02), plate],
      ]);
    case 'book': {
      // Open on the palm, its pages up.
      const half = (s: number): [THREE.BufferGeometry, THREE.Material][] => [
        [box(0.17, 0.24, 0.016).translate(s * 0.088, 0, 0).rotateY(-s * 0.22).translate(0, -0.04, 0.06), PURPLE],
        [box(0.155, 0.22, 0.03).translate(s * 0.08, 0, 0.022).rotateY(-s * 0.22).translate(0, -0.04, 0.06), PAGES],
      ];
      return partsOf([...half(1), ...half(-1)]);
    }
    case 'lasso':
      return partsOf([0, 1, 2].map((i) => [new THREE.TorusGeometry(0.15 - i * 0.008, 0.011, 5, 20).rotateY(Math.PI / 2).rotateX(i * 0.12).translate(0.015 * (i - 1), -0.02, -0.13), ROPE]));
  }
}

/** The fist, from the elbow. */
const FIST = new THREE.Vector3(0, -0.28, 0);

// ---------- In the air ----------

const glow = (color: string, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

const TRAIL = 5;
const UP = new THREE.Vector3(0, 1, 0);
const _hand = new THREE.Vector3();
const _aim = new THREE.Vector3();
const _way = new THREE.Vector3();

/** What flies: shown by how long ago it was used (s), from the hand to where it's aimed. */
interface Flight extends Held {
  show: (since: number, strike: Strike, delay: number) => void;
}

function fireball(): Flight {
  const root = new THREE.Group();
  const ball = ico(0.2, 2);
  const core = new THREE.MeshBasicMaterial({ color: '#ffe08a' });
  const fire = glow('#ff5a12', 0.65);
  const middle = new THREE.Mesh(ball, core);
  const flames = Array.from({ length: TRAIL }, () => new THREE.Mesh(ball, fire));
  root.add(middle, ...flames);
  return {
    root,
    show(since, strike, delay) {
      const p = Math.min(1, (since - delay) / (strike.lands - delay));
      const after = since - strike.lands; // a burst as it lands
      root.visible = since > 0.05 && after < 0.35;
      if (!root.visible) return;
      const burst = strike.hits && after > 0 ? 1 + after * 12 : after > 0 ? 1 - after / 0.35 : 1;
      fire.opacity = 0.65 * (after > 0 ? 1 - after / 0.35 : 1);
      const size = p < 0 ? since / delay : burst; // it grows over the book first
      middle.position.lerpVectors(_hand, _aim, Math.max(0, p));
      middle.scale.setScalar(after > 0 ? 0.01 : size);
      flames.forEach((f, i) => {
        f.position.lerpVectors(_hand, _aim, Math.max(0, p - (after > 0 ? 0 : i * 0.03)));
        f.position.y += 0.05 * Math.sin(since * 40 + i * 2);
        f.scale.setScalar(size * (1.6 - i * 0.24) * (1 + 0.15 * Math.sin(since * 50 + i)));
      });
    },
    dispose: () => [ball, core, fire].forEach((d) => d.dispose()),
  };
}

function rope(): Flight {
  const root = new THREE.Group();
  const line = new THREE.Mesh(cyl(0.016, 0.016, 1, 5).translate(0, 0.5, 0), ROPE);
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.018, 5, 28).rotateX(Math.PI / 2), ROPE);
  root.add(line, loop);
  return {
    root,
    show(since, strike, delay) {
      root.visible = since < strike.lands + (strike.hits ? 0.8 : 0.15);
      if (!root.visible) return;
      const p = (since - delay) / (strike.lands - delay);
      if (p < 0) {
        // Whirled overhead.
        loop.position.set(_hand.x + 0.25 * Math.sin(since * 22), _hand.y + 0.35, _hand.z + 0.25 * Math.cos(since * 22));
        loop.rotation.set(0.25 * Math.sin(since * 22), 0, 0.25 * Math.cos(since * 22));
        loop.scale.setScalar(1);
      } else {
        loop.position.lerpVectors(_hand, _aim, Math.min(1, p));
        loop.position.y += 1.1 * Math.sin(Math.PI * Math.min(1, p));
        loop.rotation.set(0, 0, 0);
        loop.scale.setScalar(p > 1 ? 0.6 : 1); // pulled tight
      }
      _way.subVectors(loop.position, _hand);
      line.position.copy(_hand);
      line.scale.y = _way.length();
      line.quaternion.setFromUnitVectors(UP, _way.normalize());
    },
    dispose: () => [line, loop].forEach((m) => m.geometry.dispose()),
  };
}

function arrow(): Flight {
  const root = new THREE.Group();
  const shaft = new THREE.Mesh(cyl(0.012, 0.012, 0.8, 5).translate(0, -0.4, 0), ROPE);
  const streak = glow('#fff3c4', 0.5);
  const trail = new THREE.Mesh(cyl(0.004, 0.035, 2.4, 6).translate(0, -1.6, 0), streak);
  root.add(shaft, trail);
  return {
    root,
    show(since, strike, delay) {
      const p = (since - delay) / (strike.lands - delay);
      root.visible = p > 0 && p < (strike.hits ? 1 : 1.3);
      if (!root.visible) return;
      root.position.lerpVectors(_hand, _aim, p);
      root.quaternion.setFromUnitVectors(UP, _way.subVectors(_aim, _hand).normalize());
    },
    dispose: () => [shaft.geometry, trail.geometry, streak].forEach((d) => d.dispose()),
  };
}

const FLIGHTS: Partial<Record<WeaponId, () => Flight>> = { book: fireball, lasso: rope, bow: arrow };

/** What each sounds like as it lands. */
const LANDS: Record<WeaponId, { sound: SoundName; rate: number }> = {
  sword: { sound: 'clang', rate: 1.25 },
  lance: { sound: 'clang', rate: 0.95 },
  hammer: { sound: 'clang', rate: 0.6 },
  book: { sound: 'crack', rate: 0.55 },
  bow: { sound: 'crack', rate: 1.7 },
  lasso: { sound: 'crack', rate: 1.2 },
};

/** A rider's weapon, in their hand and in use. */
export function Weapon({ holder, weapon, rider, striker }: { holder: RiderHolder; weapon: WeaponId; rider: RiderChoice; striker: Striker }) {
  const held = useMemo(() => {
    const h = heldWeapon(weapon, rider);
    h.root.position.copy(FIST);
    return h;
  }, [weapon, rider]);
  const flight = useMemo(() => {
    const f = FLIGHTS[weapon]?.() ?? null;
    if (f) f.root.visible = false;
    return f;
  }, [weapon]);
  /** The last strike heard landing. */
  const heard = useMemo(() => ({ strike: null as Strike | null }), []);
  useEffect(
    () => () => {
      held.root.removeFromParent();
      held.dispose();
    },
    [held],
  );
  useEffect(() => () => flight?.dispose(), [flight]);

  useFrame(({ camera }) => {
    const arm = holder.rig?.elbows[1];
    if (!arm) return;
    if (held.root.parent !== arm) arm.add(held.root);
    const { strike } = striker;
    if (!strike) return;
    const since = clock() - strike.at;
    strike.aim(_aim);
    held.root.getWorldPosition(_hand);
    if (weapon === 'book') _hand.y += 0.3;
    flight?.show(since, strike, WEAPONS[weapon].delay);
    if (since >= strike.lands && heard.strike !== strike) {
      heard.strike = strike;
      if (!strike.hits) return;
      const gain = 0.9 / (1 + (_aim.distanceTo(camera.position) / 18) ** 2);
      const { sound, rate } = LANDS[weapon];
      play(sound, { gain, rate });
    }
  });
  return flight && <primitive object={flight.root} />;
}

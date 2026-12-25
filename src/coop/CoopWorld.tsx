// What Ride Together adds to the world: the mark on your target, warnings, flashes where hits land, the gate,
// the wagon, ropes, and rings round riders who need help. All moved each frame from the view (view.ts).
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BARRIER, DOWN, GATE_POST, HOLD, PINNED, PULL, ROPE, WAGON_START } from '../../shared/coop';
import { clock, type OnlineSession } from '../net/session';
import { groundY, type Course } from '../sim/course';
import type { RaceState } from '../sim/race';
import { box, cyl, ico } from '../game/lowpoly';
import { lookOfMob } from './mobs';
import type { CoopView } from './view';

const MARKS = 8; // springing mobs marked at once
const BURSTS = 12;
const ROPES = 4;
const RINGS = 8;
const BARS = 12;
const BURST_TIME = 0.28;
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

const WOOD = new THREE.MeshLambertMaterial({ color: '#7a5433' });
const DARK = new THREE.MeshLambertMaterial({ color: '#4a3422' });
const IRON = new THREE.MeshLambertMaterial({ color: '#59616b' });
const CLOTH = new THREE.MeshLambertMaterial({ color: '#efe3c8' });
const ROPE_LOOK = new THREE.MeshLambertMaterial({ color: '#d8b878' });

const glowing = (color: string, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, fog: false });

/** So many of the same, hidden till they're wanted. */
function several(n: number, make: () => THREE.Object3D): THREE.Object3D[] {
  return Array.from({ length: n }, () => {
    const o = make();
    o.visible = false;
    return o;
  });
}

const mesh = (g: THREE.BufferGeometry, m: THREE.Material) => new THREE.Mesh(g, m);

/** Posts and a barred gate that lifts between them, right across the way through. */
function buildGate(halfWidth: number): { root: THREE.Group; bars: THREE.Group } {
  const root = new THREE.Group();
  const bars = new THREE.Group();
  const HIGH = 5;
  for (const x of [-5.6, 5.6]) root.add(mesh(box(1.2, HIGH + 1.6, 1.2).translate(x, HIGH / 2 + 0.3, 0), DARK));
  root.add(mesh(box(12.4, 0.8, 1).translate(0, HIGH + 1, 0), DARK));
  // A palisade from the posts to the edges.
  const stakes: THREE.BufferGeometry[] = [];
  for (let x = 6.8; x < halfWidth + 2; x += 1.1) for (const s of [-1, 1]) stakes.push(cyl(0.45, 0.5, 4, 6).translate(s * x, 1.6 + ((x * 7) % 1) * 0.5, 0));
  root.add(mesh(mergeGeometries(stakes), WOOD));
  const uprights: THREE.BufferGeometry[] = [];
  for (let x = -4.8; x <= 4.8; x += 0.96) uprights.push(box(0.26, HIGH, 0.26).translate(x, HIGH / 2, 0));
  bars.add(mesh(mergeGeometries(uprights), WOOD), mesh(mergeGeometries([1, 2.7, 4.4].map((y) => box(10, 0.3, 0.36).translate(0, y, 0))), IRON));
  root.add(bars);
  return { root, bars };
}

function buildWagon(): { root: THREE.Group; wheels: THREE.Object3D[] } {
  const root = new THREE.Group();
  root.add(mesh(box(1.9, 0.7, 3.2).translate(0, 1.15, 0), WOOD));
  root.add(mesh(cyl(1.05, 1.05, 3, 12).rotateX(Math.PI / 2).translate(0, 1.75, 0), CLOTH));
  root.add(mesh(box(0.14, 0.14, 2.4).translate(0, 0.8, 2.6), DARK));
  const wheels = [-1, 1].flatMap((x) =>
    [-1.1, 1.1].map((z) => {
      const wheel = new THREE.Group();
      wheel.add(mesh(new THREE.TorusGeometry(0.58, 0.09, 6, 16).rotateY(Math.PI / 2), DARK));
      for (let i = 0; i < 3; i++) wheel.add(mesh(box(0.08, 1.1, 0.1).rotateX((i * Math.PI) / 3), WOOD));
      wheel.position.set(x * 1.08, 0.65, z);
      root.add(wheel);
      return wheel;
    }),
  );
  return { root, wheels };
}

export function CoopWorld({ view, session, course, raceRef }: { view: CoopView; session: OnlineSession; course: Course; raceRef: RefObject<RaceState> }) {
  const made = useMemo(() => {
    const root = new THREE.Group();
    const flat = (inner: number, outer: number, colour: string) => mesh(new THREE.RingGeometry(inner, outer, 28).rotateX(-Math.PI / 2), glowing(colour, 0.9));
    const target = flat(0.82, 1, '#ffd23f');
    const marks = several(MARKS, () => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.ConeGeometry(0.16, 0.6, 6).rotateX(Math.PI).translate(0, 0.45, 0), glowing('#ff3b2f')), mesh(ico(0.13, 1), glowing('#ff3b2f')));
      return g;
    });
    const bursts = several(BURSTS, () => mesh(ico(0.5, 1), glowing('#ffffff', 0.8)));
    const ropes = several(ROPES, () => mesh(cyl(0.05, 0.05, 1, 5).translate(0, 0.5, 0), ROPE_LOOK));
    const rings = several(RINGS, () => flat(2.1, 2.5, '#ff5a4a'));
    const bars = several(BARS, () => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.PlaneGeometry(1.24, 0.2), glowing('#101a16', 0.75)), mesh(new THREE.PlaneGeometry(1.16, 0.12).translate(0.58, 0, 0.01), glowing('#ff6a4a')));
      g.children[1].position.x = -0.58;
      return g;
    });
    const { goal, halfWidth } = view.stage;
    // Every stage has something across the way: the gate itself, or a palisade gate that swings up when it's done.
    const gate = buildGate(halfWidth);
    gate.root.position.set(0, groundY(course, 0, BARRIER + 2), BARRIER + 2);
    const wagon = goal === 'wagon' ? buildWagon() : null;
    root.add(target, ...marks, ...bursts, ...ropes, ...rings, ...bars, gate.root);
    if (wagon) root.add(wagon.root);
    let post: THREE.Object3D | null = null;
    if (goal === 'gate') {
      post = mesh(cyl(0.18, 0.22, 3, 8).translate(0, 1.5, 0), DARK);
      post.position.set(GATE_POST.x, groundY(course, GATE_POST.x, GATE_POST.z), GATE_POST.z);
      root.add(post);
    }
    return { root, target, marks, bursts, ropes, rings, bars, gate, wagon, post, lift: 0, wagonZ: NaN };
  }, [course, view]);

  useEffect(
    () => () =>
      made.root.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return;
        o.geometry.dispose();
        if (o.material instanceof THREE.MeshBasicMaterial) o.material.dispose(); // the others are shared
      }),
    [made],
  );

  useFrame(({ camera }, delta) => {
    const race = raceRef.current;
    const now = clock();
    const dt = Math.min(delta, 0.1);
    const mobs = race.animals.filter((a) => a.remote && !a.hidden);
    const ground = (x: number, z: number) => groundY(course, x, z);
    /** Show the first of these for each item, and hide the rest. */
    const each = <T,>(pool: THREE.Object3D[], items: T[], show: (o: THREE.Object3D, item: T) => void) =>
      pool.forEach((o, i) => {
        o.visible = i < items.length;
        if (o.visible) show(o, items[i]);
      });
    const tall = (type: string) => lookOfMob(type).tall;

    const mark = mobs.find((a) => a.id === view.target);
    made.target.visible = !!mark;
    if (mark) {
      const size = lookOfMob(mark.type).ring;
      made.target.position.set(mark.x, ground(mark.x, mark.z) + 0.12, mark.z);
      made.target.scale.setScalar(size * (1 + 0.06 * Math.sin(now * 9)));
      (made.target.material as THREE.MeshBasicMaterial).color.set(mark.winding ? '#ff5a2a' : '#ffd23f');
    }
    each(made.marks, mobs.filter((a) => a.winding), (o, a) => {
      o.position.set(a.x, ground(a.x, a.z) + tall(a.type) + 0.45 + 0.1 * Math.sin(now * 20), a.z);
      o.scale.setScalar(a.type === 'wolf' ? 1 : 1.5);
    });
    each(made.bars, mobs.filter((a) => a.mode !== 'dead' && a.type !== 'bear' && (a.health ?? 1) < 1), (o, a) => {
      o.position.set(a.x, ground(a.x, a.z) + tall(a.type) + 0.2, a.z);
      o.quaternion.copy(camera.quaternion);
      o.children[1].scale.x = Math.max(0.01, a.health ?? 1);
    });
    each(made.bursts, view.bursts.filter((b) => now - b.at < BURST_TIME && race.animals[b.mob]), (o, b) => {
      const a = race.animals[b.mob];
      const t = (now - b.at) / BURST_TIME;
      o.position.set(a.x, ground(a.x, a.z) + tall(a.type) * 0.5, a.z);
      o.scale.setScalar((b.big ? 2.6 : 1.5) * (0.35 + t));
      const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial;
      m.color.set(b.colour);
      m.opacity = 0.85 * (1 - t);
    });

    // Riders, where they're drawn.
    const riders = [...view.riders].flatMap(([id, r]) => {
      const root = session.rigs.get(id)?.root;
      return root ? [{ ...r, at: root.position }] : [];
    });
    each(made.rings, riders.filter((r) => r.state === DOWN || r.state === PINNED), (o, r) => {
      o.position.set(r.at.x, ground(r.at.x, r.at.z) + 0.15, r.at.z);
      o.scale.setScalar(1 + 0.08 * Math.sin(now * 7));
      // Greener as they're helped up.
      ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set('#ff5a4a').lerp(_green, r.help);
    });

    const { gate, wagon } = made;
    const lift = view.goal.open ? 1 : view.stage.goal === 'gate' ? view.goal.part * 0.8 : 0;
    made.lift += (lift - made.lift) * Math.min(1, dt * 3);
    gate.bars.position.y = made.lift * 4.6;
    if (wagon) {
      const [x, z, h] = view.goal.ward ?? [0, WAGON_START, 0];
      const root = wagon.root;
      if (Number.isNaN(made.wagonZ)) root.position.set(x, 0, z);
      const k = Math.min(1, dt * 8);
      root.position.x += (x - root.position.x) * k;
      root.position.z += (z - root.position.z) * k;
      root.position.y = ground(root.position.x, root.position.z);
      root.rotation.y = h;
      if (!Number.isNaN(made.wagonZ)) for (const w of wagon.wheels) w.rotation.x += (root.position.z - made.wagonZ) / 0.6;
      made.wagonZ = root.position.z;
    }
    each(made.ropes, riders.filter((r) => r.state === ROPE || r.state === PULL || r.state === HOLD), (o, r) => {
      _a.set(r.at.x, r.at.y + 1.9, r.at.z);
      const bull = r.state === HOLD ? race.animals[r.on] : null;
      if (bull) _b.set(bull.x, ground(bull.x, bull.z) + 1.4, bull.z);
      else if (r.state === PULL && wagon) _b.copy(wagon.root.position).add(_b2.set(0, 0.9, 0));
      else _b.set(GATE_POST.x, ground(GATE_POST.x, GATE_POST.z) + 2.8, GATE_POST.z);
      _b.sub(_a);
      o.position.copy(_a);
      o.scale.set(1, _b.length(), 1);
      o.quaternion.setFromUnitVectors(UP, _b.normalize());
    });
  });
  return <primitive object={made.root} />;
}

const _green = new THREE.Color('#6fff8a');
const _b2 = new THREE.Vector3();

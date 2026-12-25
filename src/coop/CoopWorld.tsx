// What Ride Together adds to the world: the mark on your target, warnings, flashes where hits land, ropes, shields and
// health, and rings round riders who need help. All moved each frame from the view (view.ts). What's built, what falls,
// the mounted knights and the arrows to friends have files of their own.
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import * as THREE from 'three';
import { HOLD, PULL } from '../../shared/coop';
import { clock, type OnlineSession } from '../net/session';
import { groundY, type Course } from '../sim/course';
import type { RaceState } from '../sim/race';
import { cyl, ico } from '../game/lowpoly';
import type { QualitySettings } from '../game/quality';
import { disposeOf, glowing, mesh, ROPE } from './build/materials';
import { Built } from './Built';
import { Drops } from './Drops';
import { Knights, KNIGHTS } from './Knights';
import { lookOfMob } from './mobs';
import { Pointers } from './Pointers';
import { needsHelp, type CoopView } from './view';

const MARKS = 8; // springing mobs marked at once
const BURSTS = 12;
const ROPES = 4;
const RINGS = 8;
const BARS = 16;
const SHIELDS = 2;
const BURST_TIME = 0.28;
/** Over a house, the wagon or the ram (m). */
const KEPT_TALL = 6.6;
const UP = new THREE.Vector3(0, 1, 0);
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();

/** So many of the same, hidden till they're wanted. */
function several(n: number, make: () => THREE.Object3D): THREE.Object3D[] {
  return Array.from({ length: n }, () => {
    const o = make();
    o.visible = false;
    return o;
  });
}

interface Props {
  view: CoopView;
  session: OnlineSession;
  course: Course;
  raceRef: RefObject<RaceState>;
}

export function CoopWorld({ quality, ...props }: Props & { quality: QualitySettings }) {
  const { view, course, raceRef } = props;
  return (
    <>
      <Built view={view} course={course} raceRef={raceRef} shadows={quality.shadows} />
      <Knights course={course} raceRef={raceRef} fine={quality.detail} shadows={quality.shadows} />
      <Drops view={view} course={course} />
      <Marks {...props} />
      <Pointers view={view} session={props.session} raceRef={raceRef} />
    </>
  );
}

function Marks({ view, session, course, raceRef }: Props) {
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
    const ropes = several(ROPES, () => mesh(cyl(0.05, 0.05, 1, 5).translate(0, 0.5, 0), ROPE));
    const rings = several(RINGS, () => flat(2.1, 2.5, '#ff5a4a'));
    const bars = several(BARS, () => {
      const g = new THREE.Group();
      g.add(mesh(new THREE.PlaneGeometry(1.24, 0.2), glowing('#101a16', 0.75)), mesh(new THREE.PlaneGeometry(1.16, 0.12).translate(0.58, 0, 0.01), glowing('#ff6a4a')));
      g.children[1].position.x = -0.58;
      return g;
    });
    // Round what nothing can hurt just now.
    const shields = several(SHIELDS, () => {
      const g = new THREE.Group();
      const shell = glowing('#7fc4ff', 0.2);
      shell.side = THREE.DoubleSide;
      const lines = glowing('#bfe4ff', 0.4);
      lines.wireframe = true;
      g.add(mesh(ico(1, 3), shell), mesh(ico(1.01, 1), lines));
      return g;
    });
    root.add(target, ...marks, ...bursts, ...ropes, ...rings, ...bars, ...shields);
    return { root, target, marks, bursts, ropes, rings, bars, shields };
  }, []);
  useEffect(() => () => disposeOf(made.root), [made]);

  useFrame(({ camera }) => {
    const race = raceRef.current;
    const now = clock();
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
      o.scale.setScalar(lookOfMob(a.type).ring > 1.2 ? 1.5 : 1);
    });
    // The bosses' health is at the top of the screen.
    const hurt = mobs.filter((a) => a.mode !== 'dead' && a.type !== 'bear' && a.type !== 'blackknight' && (a.health ?? 1) < 1).map((a) => ({ x: a.x, z: a.z, up: tall(a.type) + 0.2, health: a.health ?? 1 }));
    const kept = (view.goal.wards ?? []).filter(([, , , health]) => health > 0 && health < 1).map(([x, z, , health]) => ({ x, z, up: KEPT_TALL, health }));
    each(made.bars, view.stage.goal === 'catapults' ? hurt : [...kept, ...hurt], (o, { x, z, up, health }) => {
      o.position.set(x, ground(x, z) + up, z);
      o.quaternion.copy(camera.quaternion);
      o.scale.setScalar(up === KEPT_TALL ? 2.4 : 1);
      o.children[1].scale.x = Math.max(0.01, health);
    });
    each(made.shields, mobs.filter((a) => a.safe), (o, a) => {
      const size = KNIGHTS.includes(a.type) ? 2.1 * (a.size ?? 1) : 2;
      o.position.set(a.x, ground(a.x, a.z) + size * 0.75, a.z);
      o.rotation.y = now * 0.8;
      o.scale.setScalar(size * (1 + 0.03 * Math.sin(now * 6)));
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
    each(made.rings, riders.filter(needsHelp), (o, r) => {
      o.position.set(r.at.x, ground(r.at.x, r.at.z) + 0.15, r.at.z);
      o.scale.setScalar(1 + 0.08 * Math.sin(now * 7));
      // Greener as they're helped up.
      ((o as THREE.Mesh).material as THREE.MeshBasicMaterial).color.set('#ff5a4a').lerp(_green, r.help);
    });

    each(made.ropes, riders.filter((r) => r.state === PULL || r.state === HOLD), (o, r) => {
      _a.set(r.at.x, r.at.y + 1.9, r.at.z);
      const mob = r.on >= 0 ? race.animals[r.on] : null; // or it's the wagon
      if (mob) _b.set(mob.x, ground(mob.x, mob.z) + 1.4, mob.z);
      else {
        const [x, z] = view.goal.wards?.[0] ?? [r.at.x, r.at.z];
        _b.set(x, ground(x, z) + 0.9, z);
      }
      _b.sub(_a);
      o.position.copy(_a);
      o.scale.set(1, _b.length(), 1);
      o.quaternion.setFromUnitVectors(UP, _b.normalize());
    });
  });
  return <primitive object={made.root} />;
}

const _green = new THREE.Color('#6fff8a');

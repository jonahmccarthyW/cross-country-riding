// The knights on horseback that missions have to beat: the jousting knights (src/joust) on the horses everyone rides.
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import * as THREE from 'three';
import type { HorseChoice } from '../../shared/horses';
import type { ArmourId } from '../../shared/kit';
import { DEFAULT_RIDER, RIDER_COLOURS, type RiderChoice } from '../../shared/riders';
import { animateHorse, createHorseRig, Horse, seatOf, STANDING } from '../game/Horse';
import { createRiderPose, poseRider } from '../game/Rider';
import { buildKnight, poseKnight, type KnightPose } from '../joust/armour';
import { bard } from '../joust/barding';
import { OPPONENTS } from '../joust/knights';
import type { Animal } from '../sim/content/animals';
import { groundY, type Course } from '../sim/course';
import { ease } from '../sim/math';
import type { RaceState } from '../sim/race';

interface Look {
  metal: ArmourId;
  horse: HorseChoice;
  rider: RiderChoice;
}

const [BLACK] = OPPONENTS.slice(-1);
const CHAMPIONS: Look[] = [
  { metal: 'red', horse: { breed: 'warmblood', coat: 'chestnut' }, rider: { ...DEFAULT_RIDER, silks: 'red', accent: 'yellow', pattern: 'quartered', skin: 's3', height: 'tall' } },
  { metal: 'blue', horse: { breed: 'andalusian', coat: 'grey' }, rider: { ...DEFAULT_RIDER, silks: 'blue', accent: 'white', pattern: 'stripes', skin: 's1', height: 'tall' } },
];

export const KNIGHTS = ['champion', 'blackknight'];
const lookOf = (a: Animal): Look => (a.type === 'blackknight' ? BLACK : CHAMPIONS[a.id % CHAMPIONS.length]);

export function Knight({ animal: a, course, fine, shadows }: { animal: Animal; course: Course; fine: boolean; shadows: boolean }) {
  const { metal, horse, rider } = lookOf(a);
  const rig = useMemo(createHorseRig, []);
  const knight = useMemo(() => buildKnight(rider, metal, shadows), [rider, metal, shadows]);
  useEffect(() => knight.dispose, [knight]);
  const dress = useMemo(() => bard(rider, metal, shadows), [rider, metal, shadows]);
  const now = useMemo(
    () => ({
      pose: { lower: 0, speed: 0, cycle: 0, visor: 1, recoil: 0, brace: 0, cheer: 0, target: new THREE.Vector3() } satisfies KnightPose,
      horse: { ...STANDING },
      fallen: createRiderPose(),
      /** Seconds since he was knocked off, and where from. */
      since: -1,
      from: new THREE.Vector3(),
    }),
    [],
  );
  const size = a.size ?? 1;

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const { root } = knight.rig;
    const lance = knight.lance.root;
    if (rig.root) rig.root.visible = !a.hidden;
    root.visible = lance.visible = !a.hidden;
    if (a.hidden) return;
    const { pose: p, horse: h } = now;
    const dead = a.mode === 'dead';
    for (const o of [rig.root, root, lance]) o?.scale.setScalar(size);
    Object.assign(h, { x: a.x, y: groundY(course, a.x, a.z), z: a.z, heading: a.heading, speed: dead ? 0 : a.speed });
    h.sinceRear = a.mode === 'slam' ? 0.8 - a.timer : Infinity;
    const [fx, fz] = [Math.sin(a.heading), Math.cos(a.heading)];
    h.slope = (groundY(course, a.x + fx, a.z + fz) - groundY(course, a.x - fx, a.z - fz)) / 2;
    animateHorse(rig, h, dt);
    const seat = seatOf(rig);
    root.visible = lance.visible = !!seat;
    if (!seat) return;
    if (dead) {
      if (now.since < 0) {
        now.since = 0;
        now.from.copy(root.position);
      }
      now.since += dt;
      const { from, since } = now;
      Object.assign(now.fallen, { mode: 'fallen', since, heading: a.heading, fromX: from.x, fromY: from.y, fromZ: from.z, x: from.x - fz * 1.3 - fx, y: h.y + 0.09, z: from.z + fx * 1.3 - fz });
      poseRider(knight.rig, now.fallen, dt);
      lance.position.y = Math.max(h.y + 0.06, lance.position.y - since * 9 * dt);
      return;
    }
    now.since = -1;
    p.speed = a.speed;
    p.cycle = rig.cycle;
    const levelled = a.mode === 'windup' || a.mode === 'charge';
    p.lower += ((levelled ? 1 : 0) - p.lower) * ease(9, dt);
    p.cheer += ((a.mode === 'slam' ? 1 : 0) - p.cheer) * ease(12, dt);
    // Dazed, he reels in the saddle.
    const reels = a.mode === 'dazed' ? 0.28 + 0.16 * Math.sin(performance.now() / 160) : 0;
    p.recoil += (reels - p.recoil) * ease(8, dt);
    p.brace += ((a.mode === 'charge' ? 1 : 0) - p.brace) * ease(6, dt);
    p.target.set(a.x + fx * 9 + fz * 0.4, h.y + 1.5, a.z + fz * 9 - fx * 0.4);
    poseKnight(knight, seat, p);
  });

  return (
    <>
      <Horse rig={rig} horse={horse} cloth={RIDER_COLOURS[rider.silks]} fine={fine} dress={dress} />
      <primitive object={knight.rig.root} />
      <primitive object={knight.lance.root} />
    </>
  );
}

export function Knights({ course, raceRef, fine, shadows }: { course: Course; raceRef: RefObject<RaceState>; fine: boolean; shadows: boolean }) {
  // The same animals for as long as this course is ridden.
  const knights = useMemo(() => raceRef.current.animals.filter((a) => a.remote && KNIGHTS.includes(a.type)), [course, raceRef]);
  return knights.map((a) => <Knight key={a.id} animal={a} course={course} fine={fine} shadows={shadows} />);
}

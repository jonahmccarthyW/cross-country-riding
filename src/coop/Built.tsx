// What stands on a mission's field, moved each frame: the gate and its walls, what the riders look after, and the
// winches, catapults and banners there are to hit (build/).
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import * as THREE from 'three';
import { BARRIER, type GoalKind, type MobKind } from '../../shared/coop';
import { clock } from '../net/session';
import type { Animal } from '../sim/content/animals';
import { groundY, type Course } from '../sim/course';
import type { RaceState } from '../sim/race';
import { buildCastle, buildPalisade, FLAME, type Gate } from './build/castle';
import { disposeOf, shadowed } from './build/materials';
import { buildBanner, buildCatapult, buildHouse, buildRam, buildWagon, buildWinch, type Thing } from './build/things';
import type { CoopView } from './view';

/** The gate is this far past where riders are stopped (m), and the castle's yard starts this far before it. */
const GATE_AT = BARRIER + 2;
const YARD = 352;

/** What there is to look after, by the job. */
const KEPT: Partial<Record<GoalKind, () => Thing>> = { wagon: buildWagon, raid: buildHouse, ram: buildRam };
const TO_HIT: Partial<Record<MobKind, () => Thing>> = { winch: buildWinch, catapult: buildCatapult, banner: buildBanner };

interface Placed {
  thing: Thing;
  /** The mob it is, or its place in what's looked after. */
  mob: Animal | null;
  ward: number;
  /** When it was broken, when it last struck, and where it was. */
  brokenAt: number;
  struckAt: number;
  z: number;
}

export function Built({ view, course, raceRef, shadows }: { view: CoopView; course: Course; raceRef: RefObject<RaceState>; shadows: boolean }) {
  const made = useMemo(() => {
    const { built, halfWidth, goal } = view.stage;
    const root = new THREE.Group();
    const floor = groundY(course, 0, GATE_AT);
    const gate: Gate =
      built === 'palisade'
        ? buildPalisade(halfWidth)
        : buildCastle({ halfWidth, ours: goal === 'catapults', back: built === 'castle' ? YARD : 0, ground: (x, along) => groundY(course, x, GATE_AT + along) - floor });
    gate.root.position.set(0, floor, GATE_AT);
    root.add(gate.root);
    const place = (thing: Thing, mob: Animal | null, ward: number): Placed => {
      thing.root.visible = false;
      root.add(thing.root);
      return { thing, mob, ward, brokenAt: -Infinity, struckAt: -Infinity, z: NaN };
    };
    const kept = KEPT[goal];
    const things = [
      ...raceRef.current.animals.flatMap((a) => (a.remote && TO_HIT[a.type as MobKind] ? [place(TO_HIT[a.type as MobKind]!(), a, -1)] : [])),
      ...(kept ? Array.from({ length: goal === 'raid' ? 3 : 1 }, (_, i) => place(kept(), null, i)) : []),
    ];
    const flames: THREE.Object3D[] = [];
    root.traverse((o) => void (o.name === FLAME && flames.push(o)));
    shadowed(root, shadows);
    return { root, gate, things, flames, lift: 0, blows: 0 };
  }, [course, view, raceRef, shadows]);
  useEffect(() => () => disposeOf(made.root), [made]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const now = clock();
    const { goal, stage } = view;
    // Up as it's wound, or when the way's open; a rammed one falls flat.
    const lift = goal.open ? 1 : stage.goal === 'gate' ? goal.part * 0.8 : 0;
    made.lift += (lift - made.lift) * Math.min(1, dt * 3);
    const { bars, high } = made.gate;
    if (stage.goal === 'ram') {
      bars.rotation.x = made.lift * Math.PI * 0.49;
      bars.position.y = made.lift * 0.2;
    } else bars.position.y = made.lift * high;
    made.flames.forEach((f, i) => f.scale.set(1, 1 + 0.2 * Math.sin(now * 13 + i * 2), 1));

    const struck = stage.goal === 'ram' && goal.n !== made.blows;
    made.blows = goal.n;
    for (const p of made.things) {
      const { root } = p.thing;
      const ward = goal.wards?.[p.ward];
      const { mob } = p;
      root.visible = mob ? !mob.hidden : !!ward;
      if (!root.visible) {
        p.z = NaN;
        continue;
      }
      const [x, z, heading, health] = mob ? [mob.x, mob.z, mob.heading, mob.health ?? 1] : ward!;
      const broken = mob ? mob.mode === 'dead' : health <= 0;
      if (!broken) p.brokenAt = Infinity;
      else if (p.brokenAt === Infinity) p.brokenAt = now;
      if (struck && ward) p.struckAt = now;
      // A catapult threw when a rock set off from it.
      if (mob?.type === 'catapult') for (const d of view.drops) if (d.what === 'rock' && Math.hypot(d.from[0] - x, d.from[1] - z) < 1) p.struckAt = Math.max(p.struckAt, d.at - d.secs);
      const first = Number.isNaN(p.z);
      const k = first ? 1 : Math.min(1, dt * 8);
      root.position.x += (x - root.position.x) * k;
      root.position.z += (z - root.position.z) * k;
      root.position.y = groundY(course, root.position.x, root.position.z);
      // The winches face the way they came; catapults, the wall they throw at.
      root.rotation.y = mob ? (mob.type === 'catapult' ? 0 : heading) : heading;
      const rolled = first ? 0 : root.position.z - p.z;
      p.z = root.position.z;
      p.thing.show({ health, broken, since: broken ? now - p.brokenAt : 0, sinceThrow: now - p.struckAt, rolled: Math.abs(rolled) < 1e-3 ? 0 : rolled, now }, dt);
    }
  });
  return <primitive object={made.root} />;
}

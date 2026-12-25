// Other players drawn in my world: their horse (solid: my horse bumps into it, see bumpHorses in the
// sim) and their rider, who may be on foot, riding double or thrown off.
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import type * as THREE from 'three';
import { RIDER_COLOURS } from '../../shared/riders';
import { clock, createGhostPose, ghostPose, noteMode, type OnlineSession, type Opponent } from '../net/session';
import { groundY, terrainY, type Course } from '../sim/course';
import { MODE_DOUBLE, MODE_FOOT } from '../sim/race';
import { animateHorse, createHorseRig, Horse, type HorsePose } from './Horse';
import { createPlacement, createRiderPose, placeRider, type RiderHolder } from './Rider';
import { DressedRider } from './outfits';
import { sinceStrike, Weapon } from './Weapon';

function Ghost({ opponent, course, session, fine }: { opponent: Opponent; course: Course; session: OnlineSession; fine: boolean }) {
  const rig = useMemo(createHorseRig, []);
  const rider = useMemo<RiderHolder>(() => ({ rig: null }), []);
  const tag = useRef<THREE.Group>(null);
  const g = useMemo(createGhostPose, []);
  const riderPose = useMemo(createRiderPose, []);
  const at = useMemo(createPlacement, []);
  const pose = useRef<HorsePose>({
    x: 0,
    y: 0,
    z: 0,
    heading: 0,
    speed: 0,
    vy: 0,
    air: 0,
    slope: 0,
    sinceHit: Infinity,
    stumble: 0,
    sinceKick: Infinity,
    sinceKicked: Infinity,
  });

  useEffect(() => {
    session.rigs.set(opponent.id, rig);
    return () => {
      if (session.rigs.get(opponent.id) === rig) session.rigs.delete(opponent.id);
    };
  }, [session, opponent.id, rig]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const now = clock();
    const visible = ghostPose(opponent, now, g);
    if (rig.root) rig.root.visible = visible;
    if (rider.rig) rider.rig.root.visible = visible;
    if (tag.current) tag.current.visible = visible;
    if (!visible) return;
    noteMode(opponent, g.m, now);
    const off = g.waits;

    // Their horse: ridden, or waiting where they got off.
    const p = pose.current;
    if (off) {
      p.x = g.hx;
      p.y = g.hy;
      p.z = g.hz;
      p.heading = g.hh;
      p.speed = 0;
      p.vy = 0;
    } else {
      p.x = g.x;
      p.y = g.y;
      p.z = g.z;
      p.heading = g.heading;
      p.speed = g.speed;
      p.vy = g.vy;
    }
    const ground = groundY(course, p.x, p.z);
    // Interpolation can cut a little under a crest: never draw below the ground.
    if (p.y < ground) p.y = ground;
    p.air = p.y - ground;
    p.sinceKick = now - opponent.kickAt;
    p.sinceKicked = now < opponent.hitAt ? Infinity : now - opponent.hitAt; // a blow on its way
    p.sinceThrown = now - opponent.thrownAt;
    p.slope = off ? 0 : terrainY(course, p.x + Math.sin(p.heading), p.z + Math.cos(p.heading)) - terrainY(course, p.x, p.z);
    animateHorse(rig, p, dt);

    // Their rider.
    const riderGround = groundY(course, g.x, g.z);
    if (rider.rig) {
      at.mode = g.m;
      at.x = g.x;
      at.y = g.m === MODE_FOOT ? riderGround : g.y;
      at.z = g.z;
      at.heading = g.heading;
      at.speed = g.speed;
      at.hop = g.y - riderGround;
      at.sinceThrown = now - opponent.thrownAt;
      at.thrownOnFoot = false;
      at.landY = riderGround;
      at.weapon = opponent.weapon;
      at.sinceAttack = sinceStrike(opponent);
      const carrier = g.m === MODE_DOUBLE ? (session.rigs.get(g.c) ?? null) : null;
      placeRider(rider.rig, riderPose, at, rig, carrier, dt);
    }
    // Name over the rider.
    if (tag.current) tag.current.position.set(g.x, Math.max(g.y, riderGround) + (g.m === MODE_FOOT ? 2.2 : 3.1), g.z);
  });

  return (
    <>
      <Horse fine={fine} rig={rig} horse={opponent.horse} cloth={RIDER_COLOURS[opponent.rider.cloth]} />
      <DressedRider holder={rider} rider={opponent.rider} kit={opponent.kit} />
      {opponent.weapon && <Weapon holder={rider} weapon={opponent.weapon} rider={opponent.rider} striker={opponent} />}
      <group ref={tag}>
        <Html center zIndexRange={[10, 0]}>
          <div className="name-tag" style={{ borderColor: RIDER_COLOURS[opponent.rider.silks] }}>
            {opponent.name}
          </div>
        </Html>
      </group>
    </>
  );
}

export function Ghosts({ session, course, fine }: { session: OnlineSession; course: Course; fine: boolean }) {
  return (
    <>
      {[...session.opponents.values()].map((o) => (
        <Ghost fine={fine} key={o.id} opponent={o} course={course} session={session} />
      ))}
    </>
  );
}

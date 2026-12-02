// Opponent horses drawn in my world, as solid horses: my horse bumps into them (see bumpHorses in the sim).
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { breedOf } from '../../shared/horses';
import { ghostPose, type GhostPose, type OnlineSession, type Opponent } from '../net/session';
import { groundY, terrainY, type Course } from '../sim/course';
import { animateHorse, createHorseRig, Horse, type HorsePose } from './Horse';

function Ghost({ opponent, session, course }: { opponent: Opponent; session: OnlineSession; course: Course }) {
  const rig = useMemo(createHorseRig, []);
  const pose = useRef<GhostPose & HorsePose>({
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

  useFrame((_, delta) => {
    const p = pose.current;
    const visible = ghostPose(opponent, session.viewTime, p);
    if (rig.root) rig.root.visible = visible;
    if (!visible) return;
    const ground = groundY(course, p.x, p.z);
    // Interpolation can cut a little under a crest: never draw below the ground.
    if (p.y < ground) p.y = ground;
    p.air = p.y - ground;
    p.sinceKick = session.viewTime - opponent.kickAt;
    p.sinceKicked = session.viewTime - opponent.hitAt;
    p.slope = terrainY(course, p.x + Math.sin(p.heading), p.z + Math.cos(p.heading)) - terrainY(course, p.x, p.z);
    animateHorse(rig, p, Math.min(delta, 0.1));
  });

  return (
    <Horse rig={rig} horse={opponent.horse}>
      <Html position={[0, 3.1 * breedOf(opponent.horse.breed).build.scale, 0]} center zIndexRange={[10, 0]}>
        <div className="name-tag" style={{ borderColor: opponent.color }}>
          {opponent.name}
        </div>
      </Html>
    </Horse>
  );
}

export function Ghosts({ session, course }: { session: OnlineSession; course: Course }) {
  return (
    <>
      {[...session.opponents.values()].map((o) => (
        <Ghost key={o.id} opponent={o} session={session} course={course} />
      ))}
    </>
  );
}

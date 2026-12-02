import { Canvas } from '@react-three/fiber';
import type { RefObject } from 'react';
import type { HorseChoice } from '../../shared/horses';
import type { OnlineSession } from '../net/session';
import type { Course } from '../sim/course';
import type { RaceInput, RaceState } from '../sim/race';
import type { HudRefs } from '../ui/Hud';
import { Animals } from './Animals';
import { Backdrop, Sun } from './Atmosphere';
import { BIOME_LOOKS } from './content/biomes';
import { Effects } from './Effects';
import { GameLoop } from './GameLoop';
import { Ghosts } from './Ghosts';
import { Horse, type HorseRig } from './Horse';
import { Obstacles } from './Obstacles';
import { QUALITY, type Quality } from './quality';
import { Scenery } from './Scenery';
import { Track } from './Track';

interface Props {
  course: Course;
  raceRef: RefObject<RaceState>;
  inputRef: RefObject<RaceInput>;
  session: OnlineSession | null;
  rig: HorseRig;
  horse: HorseChoice;
  hud: HudRefs;
  running: boolean;
  quality: Quality;
  onFinish: (time: number, penalty: number) => void;
}

export function Scene({ course, raceRef, inputRef, session, rig, horse, hud, running, quality, onFinish }: Props) {
  const q = QUALITY[quality];
  const look = BIOME_LOOKS[course.biome];
  return (
    // Remounts when the quality changes, so shadows and materials are set up fresh.
    <Canvas key={quality} className="scene" shadows={q.shadows ? 'percentage' : false} dpr={[1, q.dpr]} camera={{ fov: 60, near: 0.1, far: 420, position: [0, 3.2, -7] }}>
      <color attach="background" args={[look.haze]} />
      <fog attach="fog" args={[look.haze, ...look.fog]} />
      <Backdrop look={look} />
      <Sun raceRef={raceRef} quality={q} look={look} />
      <Track course={course} quality={q} />
      <Scenery course={course} quality={q} />
      <Obstacles course={course} quality={q} />
      <Animals raceRef={raceRef} quality={q} />
      <Horse rig={rig} horse={horse} />
      {session && <Ghosts session={session} course={course} />}
      <Effects raceRef={raceRef} course={course} quality={q} />
      <GameLoop raceRef={raceRef} inputRef={inputRef} session={session} rig={rig} hud={hud} running={running} onFinish={onFinish} />
    </Canvas>
  );
}

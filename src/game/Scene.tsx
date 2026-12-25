import { Canvas } from '@react-three/fiber';
import { useMemo, type RefObject } from 'react';
import type { HorseChoice } from '../../shared/horses';
import type { Kit, WeaponId } from '../../shared/kit';
import { CoopWorld } from '../coop/CoopWorld';
import { RIDER_COLOURS, type RiderChoice } from '../../shared/riders';
import type { OnlineSession } from '../net/session';
import type { Course } from '../sim/course';
import type { RaceInput, RaceState } from '../sim/race';
import type { HudRefs } from '../ui/Hud';
import { Animals } from './Animals';
import { Backdrop, Sun, VIEW } from './Atmosphere';
import type { Racer } from './content/animals';
import { courseLook } from './content/skies';
import { Effects } from './Effects';
import { GameLoop } from './GameLoop';
import { Ghosts } from './Ghosts';
import { Horse, type HorseRig } from './Horse';
import { KeepUp, useSharpness } from './KeepUp';
import { Obstacles } from './Obstacles';
import { QUALITY, type Quality } from './quality';
import { Rain } from './Rain';
import { Scenery } from './Scenery';
import { DressedRider } from './outfits';
import type { RiderHolder } from './Rider';
import { Reflections } from './shine';
import { Track } from './Track';
import { Weapon, type Striker } from './Weapon';
import { useWarmUp, WarmUp } from './WarmUp';

interface Props {
  course: Course;
  raceRef: RefObject<RaceState>;
  inputRef: RefObject<RaceInput>;
  session: OnlineSession | null;
  rig: HorseRig;
  horse: HorseChoice;
  rider: RiderChoice;
  kit: Kit;
  weapon: WeaponId | null;
  /** Everyone in this race, for the crowd's signs. */
  racers: Racer[];
  riderHolder: RiderHolder;
  hud: HudRefs;
  running: boolean;
  /** Behind a menu with a 3D picture of its own: not worth drawing every frame. */
  still: boolean;
  quality: Quality;
  onFinish: (time: number, penalty: number) => void;
}

/** Made again when the quality changes, so shadows and materials are set up fresh. */
export const Scene = (props: Props) => <World key={props.quality} {...props} />;

function World({ course, raceRef, inputRef, session, rig, horse, rider, kit, weapon, racers, riderHolder, hud, running, still, quality, onFinish }: Props) {
  const q = QUALITY[quality];
  const look = courseLook(course);
  const { frameloop, onReady } = useWarmUp(still);
  const me = useMemo<Striker>(() => ({ strike: null }), []);
  const sharpness = useSharpness(q.dpr);
  return (
    <Canvas className="scene" shadows={q.shadows ? 'percentage' : false} dpr={sharpness.dpr} frameloop={frameloop} camera={{ fov: 60, near: 0.3, far: VIEW, position: [0, 3.2, -7] }}>
      <color attach="background" args={[look.haze]} />
      <fog attach="fog" args={[look.haze, ...look.fog]} />
      <Backdrop look={look} />
      {q.detail && <Reflections look={look} />}
      <Sun raceRef={raceRef} quality={q} look={look} />
      <Track course={course} quality={q} />
      <Scenery course={course} quality={q} />
      <Obstacles course={course} quality={q} />
      <Animals course={course} raceRef={raceRef} racers={racers} quality={q} />
      <Horse rig={rig} horse={horse} cloth={RIDER_COLOURS[rider.cloth]} />
      <DressedRider holder={riderHolder} rider={rider} kit={kit} shadows={q.shadows} />
      {weapon && <Weapon holder={riderHolder} weapon={weapon} rider={rider} striker={me} />}
      {session && <Ghosts session={session} course={course} fine={q.detail} />}
      {session?.coop && <CoopWorld view={session.coop} session={session} course={course} raceRef={raceRef} quality={q} />}
      <Effects raceRef={raceRef} course={course} quality={q} />
      {look.rain && <Rain drops={q.particles * 4} />}
      <GameLoop raceRef={raceRef} inputRef={inputRef} session={session} rig={rig} rider={riderHolder} weapon={weapon} me={me} hud={hud} running={running} onFinish={onFinish} />
      <KeepUp {...sharpness} />
      <WarmUp onReady={onReady} />
    </Canvas>
  );
}

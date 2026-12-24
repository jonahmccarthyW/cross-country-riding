// Your horse and rider: a turning 3D preview, and the way into the menu they're picked from (HorseMenu).
import { Canvas, useFrame } from '@react-three/fiber';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { breedOf, coatOf, type HorseChoice } from '../../shared/horses';
import { RIDER_COLOURS, RIDER_PRESETS, sameRider, type RiderChoice } from '../../shared/riders';
import { animateHorse, createHorseRig, Horse, STANDING, type HorsePose } from '../game/Horse';
import { createPlacement, createRiderPose, placeRider, Rider, type RiderHolder } from '../game/Rider';
import { useWarmUp, WarmUp } from '../game/WarmUp';
import { HorseMenu } from './HorseMenu';

const PREVIEW_SPEED = 9; // canter on the spot

function Turntable({ horse, rider }: { horse: HorseChoice; rider: RiderChoice }) {
  const rig = useMemo(createHorseRig, []);
  const holder = useMemo<RiderHolder>(() => ({ rig: null }), []);
  const riderPose = useMemo(createRiderPose, []);
  const at = useMemo(createPlacement, []);
  const pose = useRef<HorsePose>({ ...STANDING, heading: 0.6, speed: PREVIEW_SPEED, spinning: true });
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const p = pose.current;
    p.heading += dt * 0.5;
    animateHorse(rig, p, dt);
    at.speed = p.speed;
    if (holder.rig) placeRider(holder.rig, riderPose, at, rig, null, dt);
  });
  return (
    <>
      <Horse rig={rig} horse={horse} cloth={RIDER_COLOURS[rider.cloth]} />
      <Rider holder={holder} rider={rider} />
    </>
  );
}

/** `children`: more to go in its Canvas. */
export function HorsePreview({ horse, rider, children }: { horse: HorseChoice; rider: RiderChoice; children?: ReactNode }) {
  const { frameloop, onReady } = useWarmUp();
  return (
    <Canvas className="horse-preview" frameloop={frameloop} dpr={[1, 2]} camera={{ fov: 35, position: [0, 1.9, 6] }} onCreated={({ camera }) => camera.lookAt(0, 1.3, 0)}>
      <hemisphereLight args={['#ffffff', '#4f8a3a', 1.2]} />
      <directionalLight position={[3, 6, 4]} intensity={1.6} />
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[2.2, 32]} />
        <meshLambertMaterial color="#5f9e45" />
      </mesh>
      <Turntable horse={horse} rider={rider} />
      {children}
      <WarmUp onReady={onReady} />
    </Canvas>
  );
}

export interface CharacterProps {
  horse: HorseChoice;
  onHorse: (h: HorseChoice) => void;
  rider: RiderChoice;
  onRider: (r: RiderChoice) => void;
}

/** What you ride and who you are, with the way to change them. `preview`: false where the horse can be seen already. */
export function CharacterPicker({ preview = true, ...character }: CharacterProps & { preview?: boolean }) {
  const { horse, rider } = character;
  const [choosing, setChoosing] = useState(false);
  const name = RIDER_PRESETS.find((p) => sameRider(p.rider, rider))?.name;
  return (
    <div className="panel character">
      {preview && (choosing ? <div className="horse-preview" /> : <HorsePreview horse={horse} rider={rider} />)}
      <button className="yours" onClick={() => setChoosing(true)}>
        <span>
          <strong>{breedOf(horse.breed).name}</strong>
          {coatOf(horse.coat).name}
          {name && `, ${name} rider`}
        </span>
        <b>Change</b>
      </button>
      {choosing && <HorseMenu {...character} onClose={() => setChoosing(false)} />}
    </div>
  );
}

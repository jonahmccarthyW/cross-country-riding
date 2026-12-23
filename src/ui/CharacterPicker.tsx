// Pick your horse and rider: a turning 3D preview, and arrows to flick through ready-made ones.
import { Canvas, useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { breedOf, coatOf, HORSE_PRESETS, type HorseChoice } from '../../shared/horses';
import { RIDER_COLOURS, RIDER_PRESETS, sameRider, type RiderChoice } from '../../shared/riders';
import { animateHorse, createHorseRig, Horse, type HorsePose } from '../game/Horse';
import { createPlacement, createRiderPose, placeRider, Rider, type RiderHolder } from '../game/Rider';

const PREVIEW_SPEED = 9; // canter on the spot

function Turntable({ horse, rider }: { horse: HorseChoice; rider: RiderChoice }) {
  const rig = useMemo(createHorseRig, []);
  const holder = useMemo<RiderHolder>(() => ({ rig: null }), []);
  const riderPose = useMemo(createRiderPose, []);
  const at = useMemo(createPlacement, []);
  const pose = useRef<HorsePose>({ x: 0, y: 0, z: 0, heading: 0.6, speed: PREVIEW_SPEED, vy: 0, air: 0, slope: 0, sinceHit: Infinity, stumble: 0, sinceKick: Infinity, sinceKicked: Infinity });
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

function HorsePreview({ horse, rider }: { horse: HorseChoice; rider: RiderChoice }) {
  return (
    <Canvas className="horse-preview" dpr={[1, 2]} camera={{ fov: 35, position: [0, 1.9, 6] }} onCreated={({ camera }) => camera.lookAt(0, 1.3, 0)}>
      <hemisphereLight args={['#ffffff', '#4f8a3a', 1.2]} />
      <directionalLight position={[3, 6, 4]} intensity={1.6} />
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[2.2, 32]} />
        <meshLambertMaterial color="#5f9e45" />
      </mesh>
      <Turntable horse={horse} rider={rider} />
    </Canvas>
  );
}

/** ‹ name ›: flick through a list, round and round. */
function Stepper({ label, name, index, count, onPick }: { label: string; name: string; index: number; count: number; onPick: (index: number) => void }) {
  return (
    <div className="stepper">
      <button onClick={() => onPick((index + count - 1) % count)} aria-label={`Previous ${label}`}>
        ‹
      </button>
      <span className="stepper-name">{name}</span>
      <button onClick={() => onPick((index + 1) % count)} aria-label={`Next ${label}`}>
        ›
      </button>
    </div>
  );
}

export interface CharacterProps {
  horse: HorseChoice;
  onHorse: (h: HorseChoice) => void;
  rider: RiderChoice;
  onRider: (r: RiderChoice) => void;
}

export function CharacterPicker({ horse, onHorse, rider, onRider }: CharacterProps) {
  const h = Math.max(0, HORSE_PRESETS.findIndex((p) => p.breed === horse.breed));
  const r = Math.max(0, RIDER_PRESETS.findIndex((p) => sameRider(p.rider, rider)));
  return (
    <div className="panel character">
      <HorsePreview horse={horse} rider={rider} />
      <Stepper label="horse" name={`${coatOf(horse.coat).name} ${breedOf(horse.breed).name}`} index={h} count={HORSE_PRESETS.length} onPick={(i) => onHorse(HORSE_PRESETS[i])} />
      <Stepper label="rider" name={`${RIDER_PRESETS[r].name} rider`} index={r} count={RIDER_PRESETS.length} onPick={(i) => onRider(RIDER_PRESETS[i].rider)} />
    </div>
  );
}

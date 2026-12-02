// Lobby horse picker: breed (looks only, every horse rides the same), coat colour and a turning 3D
// preview of the horse with your rider on it.
import { Canvas, useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BREEDS, breedOf, COATS, type HorseChoice } from '../../shared/horses';
import { RIDER_COLOURS, type RiderChoice } from '../../shared/riders';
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

export function HorsePicker({ horse, onChange, rider }: { horse: HorseChoice; onChange: (h: HorseChoice) => void; rider: RiderChoice }) {
  const breed = breedOf(horse.breed);
  return (
    <div className="horse-picker">
      <HorsePreview horse={horse} rider={rider} />
      <div className="breed-grid">
        {BREEDS.map((b) => (
          <button
            key={b.id}
            className={b.id === horse.breed ? 'active' : undefined}
            onClick={() => onChange({ ...horse, breed: b.id })}
          >
            <span className="breed-name">{b.name}</span>
            <span className="breed-height">{b.height}</span>
          </button>
        ))}
      </div>
      <p className="breed-blurb">{breed.blurb}</p>
      <div className="coats">
        {COATS.map((c) => (
          <button
            key={c.id}
            className={c.id === horse.coat ? 'coat active' : 'coat'}
            style={{ background: `linear-gradient(135deg, ${c.body} 60%, ${c.points} 60%)` }}
            onClick={() => onChange({ ...horse, coat: c.id })}
            aria-label={c.name}
            title={c.name}
          />
        ))}
      </div>
      <span className="coat-name">{COATS.find((c) => c.id === horse.coat)?.name}</span>
    </div>
  );
}

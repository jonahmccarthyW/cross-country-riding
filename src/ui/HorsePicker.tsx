// Lobby horse picker: breed (build + stats), coat colour and a turning 3D preview.
import { Canvas, useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BREEDS, breedOf, COATS, STAT_LABELS, type BreedStats, type HorseChoice } from '../../shared/horses';
import { animateHorse, createHorseRig, Horse, type HorsePose } from '../game/Horse';

const PREVIEW_SPEED = 9; // canter on the spot

function Turntable({ horse }: { horse: HorseChoice }) {
  const rig = useMemo(createHorseRig, []);
  const pose = useRef<HorsePose>({ x: 0, y: 0, z: 0, heading: 0.6, speed: PREVIEW_SPEED, vy: 0, air: 0, slope: 0, sinceHit: Infinity, stumble: 0 });
  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.1);
    const p = pose.current;
    p.heading += dt * 0.5;
    animateHorse(rig, p, dt);
  });
  return <Horse rig={rig} horse={horse} />;
}

function HorsePreview({ horse }: { horse: HorseChoice }) {
  return (
    <Canvas className="horse-preview" dpr={[1, 2]} camera={{ fov: 35, position: [0, 1.7, 5.6] }} onCreated={({ camera }) => camera.lookAt(0, 1.1, 0)}>
      <hemisphereLight args={['#ffffff', '#4f8a3a', 1.2]} />
      <directionalLight position={[3, 6, 4]} intensity={1.6} />
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[2.2, 32]} />
        <meshLambertMaterial color="#5f9e45" />
      </mesh>
      <Turntable horse={horse} />
    </Canvas>
  );
}

const STAT_KEYS = Object.keys(STAT_LABELS) as (keyof BreedStats)[];

export function HorsePicker({ horse, onChange }: { horse: HorseChoice; onChange: (h: HorseChoice) => void }) {
  const breed = breedOf(horse.breed);
  return (
    <div className="horse-picker">
      <HorsePreview horse={horse} />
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
      <div className="stats">
        {STAT_KEYS.map((k) => (
          <div key={k} className="stat">
            <span className="stat-name">{STAT_LABELS[k]}</span>
            <span className="stat-pips">
              {[1, 2, 3, 4, 5].map((n) => (
                <span key={n} className={n <= breed.stats[k] ? 'pip on' : 'pip'} />
              ))}
            </span>
          </div>
        ))}
      </div>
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

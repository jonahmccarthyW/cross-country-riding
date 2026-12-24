// Pick your horse and rider: a turning 3D preview, arrows to flick through breeds and ready-made riders,
// and a dot for each coat.
import { Canvas, useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import { BREEDS, breedOf, COATS, coatOf, type Coat, type CoatId, type HorseChoice } from '../../shared/horses';
import { RIDER_COLOURS, RIDER_PRESETS, sameRider, type RiderChoice } from '../../shared/riders';
import { animateHorse, createHorseRig, Horse, type HorsePose } from '../game/Horse';
import { createPlacement, createRiderPose, placeRider, Rider, type RiderHolder } from '../game/Rider';

const PREVIEW_SPEED = 9; // canter on the spot

function Turntable({ horse, rider }: { horse: HorseChoice; rider: RiderChoice }) {
  const rig = useMemo(createHorseRig, []);
  const holder = useMemo<RiderHolder>(() => ({ rig: null }), []);
  const riderPose = useMemo(createRiderPose, []);
  const at = useMemo(createPlacement, []);
  const pose = useRef<HorsePose>({ x: 0, y: 0, z: 0, heading: 0.6, speed: PREVIEW_SPEED, vy: 0, air: 0, slope: 0, sinceHit: Infinity, stumble: 0, sinceKick: Infinity, sinceKicked: Infinity, spinning: true });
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

const WHITE = '#f4f0e6';

/** What goes in a coat's corner: its mane's colour, or white if it has a lot of that. */
const corner = ({ marks, points }: Coat) => (marks?.pattern === 'patches' || marks?.pattern === 'leopard' || marks?.pattern === 'blanket' ? WHITE : points);

/** A dot for every coat: its body colour, with another in the corner. */
function CoatDots({ value, onPick }: { value: CoatId; onPick: (id: CoatId) => void }) {
  return (
    <div className="coat-dots">
      {COATS.map((c) => (
        <button
          key={c.id}
          className={c.id === value ? 'active' : undefined}
          style={{ background: `linear-gradient(135deg, ${c.body} 65%, ${corner(c)} 65%)` }}
          onClick={() => onPick(c.id)}
          aria-label={c.name}
          aria-pressed={c.id === value}
        />
      ))}
    </div>
  );
}

export interface CharacterProps {
  horse: HorseChoice;
  onHorse: (h: HorseChoice) => void;
  rider: RiderChoice;
  onRider: (r: RiderChoice) => void;
}

/** `preview`: false where the horse can be seen already. */
export function CharacterPicker({ horse, onHorse, rider, onRider, preview = true }: CharacterProps & { preview?: boolean }) {
  const h = Math.max(0, BREEDS.findIndex((b) => b.id === horse.breed));
  const r = Math.max(0, RIDER_PRESETS.findIndex((p) => sameRider(p.rider, rider)));
  return (
    <div className="panel character">
      {preview && <HorsePreview horse={horse} rider={rider} />}
      <Stepper label="horse" name={`${coatOf(horse.coat).name} ${breedOf(horse.breed).name}`} index={h} count={BREEDS.length} onPick={(i) => onHorse({ ...horse, breed: BREEDS[i].id })} />
      <CoatDots value={horse.coat} onPick={(coat) => onHorse({ ...horse, coat })} />
      <Stepper label="rider" name={`${RIDER_PRESETS[r].name} rider`} index={r} count={RIDER_PRESETS.length} onPick={(i) => onRider(RIDER_PRESETS[i].rider)} />
    </div>
  );
}

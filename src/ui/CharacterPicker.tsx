// Your horse and rider: a turning 3D preview, and the way into the menu they're picked from (HorseMenu).
import { Canvas, useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { breedOf, coatOf, type HorseChoice } from '../../shared/horses';
import { ARMOURS, WEAPONS, type ArmourId, type Kit } from '../../shared/kit';
import { lookOf, RIDER_COLOURS, riderOf, type RiderChoice, type RiderId } from '../../shared/riders';
import { animateHorse, createHorseRig, Horse, STANDING, type HorsePose } from '../game/Horse';
import { createPlacement, createRiderPose, placeRider, Rider, type RiderHolder } from '../game/Rider';
import { Weapon, type Striker } from '../game/Weapon';
import { buildKnight } from '../joust/armour';
import { bard } from '../joust/barding';
import { useWarmUp, WarmUp } from '../game/WarmUp';
import { HorseMenu } from './HorseMenu';

const PREVIEW_SPEED = 9; // canter on the spot

/** The rider in armour. */
function Knight({ holder, rider, armour }: { holder: RiderHolder; rider: RiderChoice; armour: ArmourId }) {
  const knight = useMemo(() => buildKnight(rider, armour, false), [rider, armour]);
  useLayoutEffect(() => {
    holder.rig = knight.rig;
    return knight.dispose;
  }, [holder, knight]);
  return <primitive object={knight.rig.root} />;
}

const IDLE: Striker = { strike: null };

function Turntable({ horse, rider, kit, gear }: { horse: HorseChoice; rider: RiderChoice; kit: Kit; gear: Gear }) {
  const armoured = gear === 'armour';
  const dress = useMemo(() => (armoured ? bard(rider, kit.armour, false) : undefined), [armoured, rider, kit.armour]);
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
    at.weapon = armoured ? null : kit.weapon;
    if (holder.rig) placeRider(holder.rig, riderPose, at, rig, null, dt);
  });
  return (
    <>
      <Horse rig={rig} horse={horse} cloth={RIDER_COLOURS[armoured ? rider.silks : rider.cloth]} dress={dress} />
      {armoured ? (
        <Knight holder={holder} rider={rider} armour={kit.armour} />
      ) : (
        <>
          <Rider holder={holder} rider={rider} />
          <Weapon holder={holder} weapon={kit.weapon} rider={rider} striker={IDLE} />
        </>
      )}
    </>
  );
}

/** `children`: more to go in its Canvas. */
export function HorsePreview({ horse, rider, kit, gear, children }: { horse: HorseChoice; rider: RiderId; kit: Kit; gear: Gear; children?: ReactNode }) {
  const { frameloop, onReady } = useWarmUp();
  return (
    <Canvas className="horse-preview" frameloop={frameloop} dpr={[1, 2]} camera={{ fov: 35, position: [0, 1.9, 6] }} onCreated={({ camera }) => camera.lookAt(0, 1.3, 0)}>
      <hemisphereLight args={['#ffffff', '#4f8a3a', 1.2]} />
      <directionalLight position={[3, 6, 4]} intensity={1.6} />
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[2.2, 32]} />
        <meshLambertMaterial color="#5f9e45" />
      </mesh>
      <Turntable horse={horse} rider={lookOf(rider)} kit={kit} gear={gear} />
      {children}
      <WarmUp onReady={onReady} />
    </Canvas>
  );
}

export type Gear = keyof Kit;

export interface CharacterProps {
  horse: HorseChoice;
  onHorse: (h: HorseChoice) => void;
  rider: RiderId;
  onRider: (r: RiderId) => void;
  kit: Kit;
  onKit: (k: Kit) => void;
  /** Which of the kit is used here. */
  gear?: Gear;
}

/** What you ride and who you are, with the way to change them. `preview`: false where the horse can be seen already. */
export function CharacterPicker({ preview = true, ...character }: CharacterProps & { preview?: boolean }) {
  const { horse, rider, kit, gear = 'weapon' } = character;
  const [choosing, setChoosing] = useState(false);
  return (
    <div className="panel character">
      {preview && (choosing ? <div className="horse-preview" /> : <HorsePreview horse={horse} rider={rider} kit={kit} gear={gear} />)}
      <button className="yours" onClick={() => setChoosing(true)}>
        <span>
          <strong>{breedOf(horse.breed).name}</strong>
          {coatOf(horse.coat).name}, {riderOf(rider).name} rider, {gear === 'weapon' ? WEAPONS[kit.weapon].name.toLowerCase() : `${ARMOURS[kit.armour].toLowerCase()} armour`}
        </span>
        <b>Change</b>
      </button>
      {choosing && <HorseMenu {...character} onClose={() => setChoosing(false)} />}
    </div>
  );
}

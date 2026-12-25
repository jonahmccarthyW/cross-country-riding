// Your horse and rider: a turning 3D preview, and the way into the menu they're picked from (HorseMenu).
import { Canvas, useFrame } from '@react-three/fiber';
import { useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { breedOf, coatOf, type HorseChoice } from '../../shared/horses';
import { ARMOURS, WEAPONS, type ArmourId, type Kit, weaponIn, type WeaponId } from '../../shared/kit';
import type { CourseKind } from '../../shared/settings';
import { lookOf, RIDER_COLOURS, riderOf, type RiderChoice, type RiderId } from '../../shared/riders';
import { animateHorse, createHorseRig, Horse, STANDING, type HorsePose } from '../game/Horse';
import { createPlacement, createRiderPose, placeRider, Rider, type RiderHolder } from '../game/Rider';
import { Weapon, type Striker } from '../game/Weapon';
import { buildKnight } from '../joust/armour';
import { bard } from '../joust/barding';
import { useWarmUp, WarmUp } from '../game/WarmUp';
import { WeaponPicture } from './Gear';
import { HorseMenu } from './HorseMenu';
import { Tile } from './Tile';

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

function Turntable({ horse, rider, kit, gear, kind }: { horse: HorseChoice; rider: RiderChoice; kit: Kit; gear: Gear; kind: CourseKind }) {
  const weapon = gear === 'armour' ? null : weaponIn(kind, kit);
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
    at.weapon = weapon;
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
          {weapon && <Weapon holder={holder} weapon={weapon} rider={rider} striker={IDLE} />}
        </>
      )}
    </>
  );
}

/** `children`: more to go in its Canvas. */
export function HorsePreview({ horse, rider, kit, gear, kind = 'xc', children }: { horse: HorseChoice; rider: RiderId; kit: Kit; gear: Gear; kind?: CourseKind; children?: ReactNode }) {
  const { frameloop, onReady } = useWarmUp();
  return (
    <Canvas className="horse-preview" frameloop={frameloop} dpr={[1, 2]} camera={{ fov: 35, position: [0, 1.9, 6] }} onCreated={({ camera }) => camera.lookAt(0, 1.3, 0)}>
      <hemisphereLight args={['#ffffff', '#4f8a3a', 1.2]} />
      <directionalLight position={[3, 6, 4]} intensity={1.6} />
      <mesh rotation-x={-Math.PI / 2}>
        <circleGeometry args={[2.2, 32]} />
        <meshLambertMaterial color="#5f9e45" />
      </mesh>
      <Turntable horse={horse} rider={lookOf(rider)} kit={kit} gear={gear} kind={kind} />
      {children}
      <WarmUp onReady={onReady} />
    </Canvas>
  );
}

export type Gear = keyof Kit; // weapons are picked right here, armour in the stable

export interface CharacterProps {
  horse: HorseChoice;
  onHorse: (h: HorseChoice) => void;
  rider: RiderId;
  onRider: (r: RiderId) => void;
  kit: Kit;
  onKit: (k: Kit) => void;
  /** Which of the kit is used here. */
  gear?: Gear;
  /** The race this is for: there are no weapons in a steeplechase. */
  kind?: CourseKind;
}

/** What you ride and who you are, with the way to change them. `preview`: false where the horse can be seen already. */
export function CharacterPicker({ preview = true, ...character }: CharacterProps & { preview?: boolean }) {
  const { horse, rider, kit, onKit, gear = 'weapon', kind = 'xc' } = character;
  const armed = weaponIn(kind, kit) !== null;
  const [choosing, setChoosing] = useState(false);
  return (
    <div className="panel character">
      {preview && (choosing ? <div className="horse-preview" /> : <HorsePreview horse={horse} rider={rider} kit={kit} gear={gear} kind={kind} />)}
      <button className="yours" onClick={() => setChoosing(true)}>
        <span>
          <strong>{breedOf(horse.breed).name}</strong>
          {coatOf(horse.coat).name}, {riderOf(rider).name} rider
          {gear === 'armour' && `, ${ARMOURS[kit.armour].toLowerCase()} armour`}
        </span>
        <b>Change</b>
      </button>
      {gear === 'weapon' && (
        <div className="picks">
          {(Object.keys(WEAPONS) as WeaponId[]).map((id) => (
            <Tile key={id} name={WEAPONS[id].name} active={armed && id === kit.weapon} disabled={!armed} onPick={() => onKit({ ...kit, weapon: id })}>
              <WeaponPicture weapon={id} />
            </Tile>
          ))}
          <p>{armed ? WEAPONS[kit.weapon].how : 'No weapons in a steeplechase.'}</p>
        </div>
      )}
      {choosing && <HorseMenu {...character} onClose={() => setChoosing(false)} />}
    </div>
  );
}

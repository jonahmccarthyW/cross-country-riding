// Runs the fixed-step sim inside useFrame and pushes the result to the
// horse rig, chase camera, HUD and (online) the server, through refs.
import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { clock, createGhostPose, ghostPose, liveGap, pushProgress, SEND_INTERVAL, type OnlineSession } from '../net/session';
import { groundY, terrainY } from '../sim/course';
import {
  bumpHorses,
  canDismount,
  canKick,
  dismount,
  FOOT_SPEED,
  leaveDouble,
  modeCode,
  MODE_RIDE,
  MOUNT_MAX_SPEED,
  MOUNT_REACH,
  mountOwn,
  nearOwnHorse,
  isWrongWay,
  kickAnimal,
  kickTarget,
  PENALTY_MISSED,
  PENALTY_REFUSAL,
  step,
  STEP,
  wrapAngle,
  type OtherHorse,
  type RaceInput,
  type RaceState,
} from '../sim/race';
import type { ClientMsg } from '../../shared/protocol';
import { formatTime, type HudRefs } from '../ui/Hud';
import { animateHorse, type HorsePose, type HorseRig } from './Horse';
import { createPlacement, createRiderPose, placeRider, type RiderHolder } from './Rider';

const CAM_BACK = 7;
const CAM_UP = 3.2;
const CAM_AHEAD = 8;
const CAM_BACK_FOOT = 4.2;

interface Props {
  raceRef: RefObject<RaceState>;
  inputRef: RefObject<RaceInput>;
  session: OnlineSession | null;
  rig: HorseRig;
  rider: RiderHolder;
  hud: HudRefs;
  running: boolean;
  onFinish: (time: number, penalty: number) => void;
}

/** HUD text, written only when it changes (a write every frame makes the browser lay the page out again). */
function setText(el: HTMLElement | null, text: string): void {
  if (el && el.textContent !== text) el.textContent = text;
}

const _pose = createGhostPose();
const NO_OTHERS: OtherHorse[] = [];
const FOOT_NAMES = ['STANDING', 'WALK', 'RUN'];

/** Other riders' horses where they're drawn now (still racing ones only). Reuses `out`. */
function otherHorses(session: OnlineSession, out: OtherHorse[]): OtherHorse[] {
  out.length = 0;
  const now = clock();
  for (const o of session.opponents.values()) {
    if (!ghostPose(o, now, _pose)) continue;
    out.push({ id: o.id, x: _pose.x, y: _pose.y, z: _pose.z, heading: _pose.heading, speed: _pose.speed, mode: _pose.m });
  }
  return out;
}

function sendState(session: OnlineSession, race: RaceState): void {
  session.lastSent = race.time;
  const m = modeCode(race);
  const msg: ClientMsg = { t: 'state', rt: race.time, x: race.x, y: race.y, z: race.z, h: race.heading, s: race.speed, p: race.penalty, m };
  if (race.mode !== 'ride') Object.assign(msg, { hx: race.horseX, hy: race.horseY, hz: race.horseZ, hh: race.horseHeading });
  session.send(msg);
}

/** A ridden horse close enough, and slow enough, to climb on behind its rider (online, on foot). */
function rideTarget(race: RaceState, session: OnlineSession): OtherHorse | null {
  let best: OtherHorse | null = null;
  let bestD = MOUNT_REACH;
  const taken = new Set(session.doubles.values());
  for (const o of race.others) {
    if (o.mode !== MODE_RIDE || o.speed > MOUNT_MAX_SPEED || taken.has(o.id)) continue;
    const d = Math.hypot(o.x - race.x, o.z - race.z);
    if (d <= bestD) {
      best = o;
      bestD = d;
    }
  }
  return best;
}

/** Riding double: sit where the other player's horse is drawn now. False if that horse is gone or riderless. */
function followCarrier(race: RaceState, session: OnlineSession): boolean {
  const o = session.opponents.get(race.carrier);
  if (!o || !ghostPose(o, clock(), _pose) || _pose.m !== MODE_RIDE) return false;
  race.x = _pose.x;
  race.y = _pose.y;
  race.z = _pose.z;
  race.heading = _pose.heading;
  race.speed = _pose.speed;
  race.vy = _pose.vy;
  race.ground = groundY(race.course, race.x, race.z);
  if (race.y < race.ground) race.y = race.ground;
  race.grounded = race.y - race.ground < 0.05;
  return true;
}

/** Get off, get on, or climb up behind another rider, as fits. */
function mountPressed(race: RaceState, session: OnlineSession | null): void {
  if (race.thrown > 0 || race.finished) return;
  if (race.mode === 'ride') dismount(race);
  else if (race.mode === 'double') {
    leaveDouble(race);
    session?.send({ t: 'dismount' });
  } else if (nearOwnHorse(race)) mountOwn(race);
  else if (session) {
    const target = rideTarget(race, session);
    if (target) session.send({ t: 'mount', target: target.id });
  }
}

/** What the GET OFF / GET ON button would do now. */
function mountAction(race: RaceState, session: OnlineSession | null): void {
  race.mountAction = '';
  race.mountName = '';
  if (race.thrown > 0 || race.finished) return;
  if (race.mode === 'ride') race.mountAction = canDismount(race) ? 'off' : '';
  else if (race.mode === 'double') race.mountAction = 'off';
  else if (nearOwnHorse(race)) race.mountAction = 'on';
  else if (session) {
    const target = rideTarget(race, session);
    if (target) {
      race.mountAction = 'with';
      race.mountName = session.opponents.get(target.id)?.name ?? '';
    }
  }
}

const _horse: HorsePose = { x: 0, y: 0, z: 0, heading: 0, speed: 0, vy: 0, air: 0, slope: 0, sinceHit: Infinity, stumble: 0, sinceKick: Infinity, sinceKicked: Infinity };

export function GameLoop({ raceRef, inputRef, session, rig, rider, hud, running, onFinish }: Props) {
  const acc = useRef(0);
  const lastRace = useRef<RaceState | null>(null);
  const reported = useRef(false);
  const camHeading = useRef(0);
  const camPos = useRef(new THREE.Vector3());
  const lookAt = useRef(new THREE.Vector3());
  const others = useRef<OtherHorse[]>([]);
  const riderPose = useRef(createRiderPose());
  const placement = useRef(createPlacement());
  const camBack = useRef(CAM_BACK);

  useFrame((state, delta) => {
    const race = raceRef.current;
    const cam = state.camera;
    const dt = Math.min(delta, 0.1);
    let snapCamera = false;

    if (race !== lastRace.current) {
      lastRace.current = race;
      acc.current = 0;
      reported.current = false;
      camHeading.current = race.heading;
      snapCamera = true;
    }

    if (session) session.rigs.set(session.myId, rig);
    if (running && !race.finished) {
      // Other riders' horses (online), for collisions, kicks and the animals.
      race.others = session ? otherHorses(session, others.current) : NO_OTHERS;
      if (race.mode === 'double' && race.thrown <= 0 && (!session || !followCarrier(race, session))) {
        leaveDouble(race); // their horse is gone, or they came off it
        session?.send({ t: 'dismount' });
      }
      race.loaded = !!session && [...session.doubles.values()].includes(session.myId);
      if (inputRef.current.mount) {
        inputRef.current.mount = false;
        mountPressed(race, session);
      }
      acc.current += dt;
      while (acc.current >= STEP && !race.finished) {
        step(race, inputRef.current, STEP);
        acc.current -= STEP;
        if (session) pushProgress(session.mine, race.time, race.z);
      }
      if (session && race.thrown <= 0) bumpHorses(race, race.others);
      // Kick: an animal in reach first, else (online) the nearest horse.
      const input = inputRef.current;
      if (input.kick) {
        input.kick = false;
        if (canKick(race)) {
          race.lastKickTime = race.time;
          if (!kickAnimal(race) && session) {
            const target = kickTarget(race, race.others);
            if (target) session.send({ t: 'kick', target: target.id });
          }
        }
      }
      if (session && race.time - session.lastSent >= SEND_INTERVAL) sendState(session, race);
      mountAction(race, session);
    } else {
      inputRef.current.kick = false;
      inputRef.current.mount = false;
      race.mountAction = '';
    }

    if (race.finished && !reported.current) {
      reported.current = true;
      if (session) sendState(session, race); // final position at the line
      onFinish(race.finishTime ?? race.time, race.penalty);
    }

    // Horse: ridden (or throwing you), or waiting where you got off.
    if (race.mode !== 'ride') {
      _horse.x = race.horseX;
      _horse.y = race.horseY;
      _horse.z = race.horseZ;
      _horse.heading = race.horseHeading;
      animateHorse(rig, _horse, dt);
    } else animateHorse(
      rig,
      {
        x: race.x,
        y: race.y,
        z: race.z,
        heading: race.heading,
        speed: race.speed,
        vy: race.vy,
        air: race.y - race.ground,
        slope: race.slope,
        sinceHit: race.time - Math.max(race.lastHitTime, race.lastRefusalTime),
        stumble: Math.max(race.stumble, race.refusal),
        sinceKick: race.time - race.lastKickTime,
        sinceKicked: race.time - Math.max(race.lastKickedTime, race.lastBiteTime, race.lastSpookTime),
        sinceThrown: race.time - race.lastThrownTime,
        sinceRear: race.time - race.lastRearTime,
      },
      dt,
    );

    // Rider
    if (rider.rig) {
      const at = placement.current;
      at.mode = modeCode(race);
      at.x = race.x;
      at.y = race.mode === 'foot' ? race.ground : race.y;
      at.z = race.z;
      at.heading = race.heading;
      at.speed = race.speed;
      at.hop = race.y - race.ground;
      at.sinceThrown = race.time - race.lastThrownTime;
      at.thrownOnFoot = race.mode === 'foot';
      at.landY = race.ground;
      const carrier = race.mode === 'double' && session ? (session.rigs.get(race.carrier) ?? null) : null;
      placeRider(rider.rig, riderPose.current, at, rig, carrier, dt);
    }

    // Chase camera (closer on foot)
    const k = snapCamera ? 1 : 1 - Math.exp(-5 * dt);
    const onFoot = race.mode === 'foot' && race.thrown <= 0;
    camBack.current += ((onFoot ? CAM_BACK_FOOT : CAM_BACK) - camBack.current) * (snapCamera ? 1 : 1 - Math.exp(-3 * dt));
    const back = camBack.current;
    const up = CAM_UP * (back / CAM_BACK);
    camHeading.current += wrapAngle(race.heading - camHeading.current) * k; // short way round
    const fx = Math.sin(camHeading.current);
    const fz = Math.cos(camHeading.current);
    // Follow the ground, with only part of each jump, so the view stays steady.
    const air = race.y - race.ground;
    const target = camPos.current.set(race.x - fx * back, race.ground + up + air * 0.5, race.z - fz * back);
    if (snapCamera) cam.position.copy(target);
    else cam.position.lerp(target, k);
    // Never sink into a hill behind the horse.
    const camFloor = terrainY(race.course, cam.position.x, cam.position.z) + 1.2;
    if (cam.position.y < camFloor) cam.position.y = camFloor;
    lookAt.current.set(race.x + fx * CAM_AHEAD, race.ground + 1.2 + air * 0.3, race.z + fz * CAM_AHEAD);
    cam.lookAt(lookAt.current);

    // HUD
    setText(hud.time, formatTime(race.time));
    setText(hud.distance, `${Math.max(0, Math.ceil(race.course.length - race.z))} m`);
    setText(hud.speed, `${Math.round(race.speed * 3.6)} km/h`);
    setText(hud.gait, race.mode === 'foot' ? `ON FOOT: ${FOOT_NAMES[Math.min(race.pace, FOOT_SPEED.length - 1)]}` : race.mode === 'double' ? 'RIDING DOUBLE' : race.gait.toUpperCase());
    setText(hud.penalty, race.penalty === 0 ? 'Clear' : `+${race.penalty} s`);
    if (hud.stamina) {
      const width = `${Math.round(race.stamina * 2) / 2}%`;
      if (hud.stamina.style.width !== width) hud.stamina.style.width = width;
      hud.stamina.classList.toggle('blown', race.blown);
      hud.stamina.classList.toggle('low', !race.blown && race.stamina < 30);
    }
    setText(hud.staminaPct, `${Math.round(race.stamina)}%`);
    if (hud.status) {
      let status = '';
      if (race.thrown > 0) status = `${race.thrownCause}: THROWN OFF! BACK TO THE CHECKPOINT`;
      else if (race.time - race.lastThrownTime < 4.5) status = 'BACK ON: TAP ▲ TO GO';
      else if (race.time - race.lastRearTime < 1.5) status = `${race.rearCause}: THE HORSE REARS!`;
      else if (race.time - race.lastBiteTime < 1.2) status = 'BITTEN!';
      else if (race.spook > 0) status = 'SPOOKED!';
      else if (race.time - race.alertTime < 2.5) status = race.alert;
      else if (race.time - race.lastKickedTime < 1.5) status = session?.kickedBy ? `KICKED BY ${session.kickedBy.toUpperCase()}!` : 'KICKED!';
      else if (race.time - race.lastMissTime < 1.5) status = `MISSED FENCE! +${PENALTY_MISSED} s`;
      else if (race.circle) status = race.time - race.lastRefusalTime < 6 ? `REFUSED! +${PENALTY_REFUSAL} s: CIRCLING BACK` : 'TOO SLOW: CIRCLING BACK';
      else if (race.inDitch) status = 'IN THE DITCH!';
      else if (race.stumble > 0) status = 'HIT!';
      else if (race.blown) status = 'OUT OF STAMINA: RECOVERING';
      else if (race.stamina < 30 && race.gait === 'gallop') status = 'STAMINA LOW: SLOW DOWN';
      else if (race.mode === 'double') status = `RIDING WITH ${(session?.opponents.get(race.carrier)?.name ?? '').toUpperCase()}`;
      else if (race.mode === 'foot') status = race.mountAction === 'on' ? 'GET ON YOUR HORSE' : race.mountAction === 'with' ? `RIDE WITH ${race.mountName.toUpperCase()}?` : '';
      else if (race.loaded) status = 'CARRYING A PASSENGER';
      else if (race.time < 4 && race.pace === 0) status = 'TAP ▲ TO GO';
      else if (race.nearCliff) status = 'CLIFF EDGE!';
      else if (race.patch) status = race.patch.label;
      else if (race.scraping) status = race.course.kind === 'xc' ? 'FIELD EDGE' : 'RAIL';
      else if (race.inWater) status = 'SPLASH';
      setText(hud.status, status);
    }
    if (hud.wrongWay) hud.wrongWay.classList.toggle('show', running && !race.finished && !race.circle && race.thrown <= 0 && race.spook <= 0 && isWrongWay(race));
    if (hud.gap) {
      const gap = session ? liveGap(session, race.time, race.penalty) : null;
      if (!gap) setText(hud.gap, '');
      else if (gap.seconds >= 0) setText(hud.gap, `+${gap.seconds.toFixed(1)}s behind ${gap.name}`);
      else setText(hud.gap, `${(-gap.seconds).toFixed(1)}s ahead of ${gap.name}`);
      hud.gap.classList.toggle('ahead', !!gap && gap.seconds < 0);
    }
  });

  return null;
}

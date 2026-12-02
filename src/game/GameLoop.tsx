// Runs the fixed-step sim inside useFrame and pushes the result to the
// horse rig, chase camera, HUD and (online) the server, through refs.
import { useFrame } from '@react-three/fiber';
import { useRef, type RefObject } from 'react';
import * as THREE from 'three';
import { ghostPose, liveGap, pushProgress, SEND_INTERVAL, type GhostPose, type OnlineSession } from '../net/session';
import { terrainY } from '../sim/course';
import {
  bumpHorses,
  canKick,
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
import { formatTime, type HudRefs } from '../ui/Hud';
import { animateHorse, type HorseRig } from './Horse';

const CAM_BACK = 7;
const CAM_UP = 3.2;
const CAM_AHEAD = 8;

interface Props {
  raceRef: RefObject<RaceState>;
  inputRef: RefObject<RaceInput>;
  session: OnlineSession | null;
  rig: HorseRig;
  hud: HudRefs;
  running: boolean;
  onFinish: (time: number, penalty: number) => void;
}

const _pose: GhostPose = { x: 0, y: 0, z: 0, heading: 0, speed: 0, vy: 0 };
const NO_OTHERS: OtherHorse[] = [];

/** Other riders' horses where they're drawn now (still racing ones only). Reuses `out`. */
function otherHorses(session: OnlineSession, out: OtherHorse[]): OtherHorse[] {
  out.length = 0;
  for (const o of session.opponents.values()) {
    if (!ghostPose(o, session.viewTime, _pose)) continue;
    out.push({ id: o.id, x: _pose.x, y: _pose.y, z: _pose.z, heading: _pose.heading, speed: _pose.speed });
  }
  return out;
}

function sendState(session: OnlineSession, race: RaceState): void {
  session.lastSent = race.time;
  session.send({ t: 'state', rt: race.time, x: race.x, y: race.y, z: race.z, h: race.heading, s: race.speed, p: race.penalty });
}

export function GameLoop({ raceRef, inputRef, session, rig, hud, running, onFinish }: Props) {
  const acc = useRef(0);
  const lastRace = useRef<RaceState | null>(null);
  const reported = useRef(false);
  const camHeading = useRef(0);
  const camPos = useRef(new THREE.Vector3());
  const lookAt = useRef(new THREE.Vector3());
  const others = useRef<OtherHorse[]>([]);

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

    if (running && !race.finished) {
      // Other riders' horses (online), for collisions, kicks and the animals.
      race.others = session ? otherHorses(session, others.current) : NO_OTHERS;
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
    } else {
      inputRef.current.kick = false;
    }
    if (session) {
      // Ghost clock follows my race time, and keeps running once I've finished.
      if (race.finished) session.viewTime += dt;
      else if (running) session.viewTime = race.time;
    }

    if (race.finished && !reported.current) {
      reported.current = true;
      if (session) sendState(session, race); // final position at the line
      onFinish(race.finishTime ?? race.time, race.penalty);
    }

    // Horse
    animateHorse(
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

    // Chase camera
    const k = snapCamera ? 1 : 1 - Math.exp(-5 * dt);
    camHeading.current += wrapAngle(race.heading - camHeading.current) * k; // short way round
    const fx = Math.sin(camHeading.current);
    const fz = Math.cos(camHeading.current);
    // Follow the ground, with only part of each jump, so the view stays steady.
    const air = race.y - race.ground;
    const target = camPos.current.set(race.x - fx * CAM_BACK, race.ground + CAM_UP + air * 0.5, race.z - fz * CAM_BACK);
    if (snapCamera) cam.position.copy(target);
    else cam.position.lerp(target, k);
    // Never sink into a hill behind the horse.
    const camFloor = terrainY(race.course, cam.position.x, cam.position.z) + 1.2;
    if (cam.position.y < camFloor) cam.position.y = camFloor;
    lookAt.current.set(race.x + fx * CAM_AHEAD, race.ground + 1.2 + air * 0.3, race.z + fz * CAM_AHEAD);
    cam.lookAt(lookAt.current);

    // HUD
    if (hud.time) hud.time.textContent = formatTime(race.time);
    if (hud.distance) hud.distance.textContent = `${Math.max(0, Math.ceil(race.course.length - race.z))} m`;
    if (hud.speed) hud.speed.textContent = `${Math.round(race.speed * 3.6)} km/h`;
    if (hud.gait) hud.gait.textContent = race.gait.toUpperCase();
    if (hud.penalty) hud.penalty.textContent = race.penalty === 0 ? 'Clear' : `+${race.penalty} s`;
    if (hud.stamina) {
      hud.stamina.style.width = `${race.stamina}%`;
      hud.stamina.classList.toggle('blown', race.blown);
      hud.stamina.classList.toggle('low', !race.blown && race.stamina < 30);
    }
    if (hud.staminaPct) hud.staminaPct.textContent = `${Math.round(race.stamina)}%`;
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
      else if (race.time < 4 && race.pace === 0) status = 'TAP ▲ TO GO';
      else if (race.nearCliff) status = 'CLIFF EDGE!';
      else if (race.patch) status = race.patch.label;
      else if (race.scraping) status = race.course.kind === 'xc' ? 'FIELD EDGE' : 'RAIL';
      else if (race.inWater) status = 'SPLASH';
      hud.status.textContent = status;
    }
    if (hud.wrongWay) hud.wrongWay.classList.toggle('show', running && !race.finished && !race.circle && race.thrown <= 0 && race.spook <= 0 && isWrongWay(race));
    if (hud.gap) {
      const gap = session ? liveGap(session, race.time, race.penalty) : null;
      if (!gap) hud.gap.textContent = '';
      else if (gap.seconds >= 0) hud.gap.textContent = `+${gap.seconds.toFixed(1)}s behind ${gap.name}`;
      else hud.gap.textContent = `${(-gap.seconds).toFixed(1)}s ahead of ${gap.name}`;
      hud.gap.classList.toggle('ahead', !!gap && gap.seconds < 0);
    }
  });

  return null;
}

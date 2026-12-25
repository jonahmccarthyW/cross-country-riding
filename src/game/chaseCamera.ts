// The camera behind the rider. It pulls back and widens with speed, floats up over a jump, dips on
// landing, leans into turns, and shakes a little at a gallop and when you're hit.
import * as THREE from 'three';
import { terrainY } from '../sim/course';
import { ease } from '../sim/math';
import { SPEED, wrapAngle, type RaceState } from '../sim/race';

const BACK = 7;
const BACK_GALLOP = 8.6;
const BACK_FOOT = 4.2;
const UP = 3.2 / BACK; // height, as a share of the distance back
const AHEAD = 8;
const FOV = 60;
const FOV_GALLOP = 71;
const LEAN = 0.035; // radians in a hard turn

export class ChaseCamera {
  private heading = 0;
  private back = BACK;
  /** 0 standing or walking .. 1 flat out, smoothed. */
  private rush = 0;
  private lean = 0;
  /** The dip after landing: a spring (m, m/s). */
  private dip = 0;
  private dipSpeed = 0;
  private wasFalling = 0;
  private readonly look = new THREE.Vector3();
  private readonly target = new THREE.Vector3();

  /** Follow the race. `snap`: jump straight there (a new race). `sinceBlow`: seconds since your blow landed: the view punches in. */
  update(cam: THREE.PerspectiveCamera, race: RaceState, dt: number, snap: boolean, sinceBlow = Infinity): void {
    if (snap) {
      this.heading = race.heading;
      this.rush = this.lean = this.dip = this.dipSpeed = this.wasFalling = 0;
    }
    const k = snap ? 1 : ease(5, dt);
    const riding = race.mode !== 'foot';
    const speed = riding && race.thrown <= 0 ? race.speed : 0;
    this.rush += (THREE.MathUtils.smoothstep(speed, SPEED.trot, SPEED.gallop) - this.rush) * (snap ? 1 : ease(1.8, dt));
    const back = riding || race.thrown > 0 ? BACK + (BACK_GALLOP - BACK) * this.rush : BACK_FOOT;
    this.back += (back - this.back) * (snap ? 1 : ease(3, dt));

    const turn = wrapAngle(race.heading - this.heading);
    this.heading += turn * k; // short way round
    this.lean += (Math.max(-1, Math.min(1, turn * 2.5)) * LEAN * this.rush - this.lean) * ease(4, dt);

    // Landing: a dip as deep as the fall was fast, springing back.
    const air = race.y - race.ground;
    if (race.grounded && this.wasFalling < -2) this.dipSpeed = Math.max(-3.2, this.wasFalling * 0.42);
    this.wasFalling = race.grounded ? 0 : race.vy;
    this.dipSpeed += (-90 * this.dip - 13 * this.dipSpeed) * dt;
    this.dip += this.dipSpeed * dt;

    const fx = Math.sin(this.heading);
    const fz = Math.cos(this.heading);
    // Follow the ground, with only part of each jump, so the view stays steady.
    this.target.set(race.x - fx * this.back, race.ground + this.back * UP + air * 0.6, race.z - fz * this.back);
    if (snap) cam.position.copy(this.target);
    else cam.position.lerp(this.target, k);
    // Never sink into a hill behind the horse.
    const floor = terrainY(race.course, cam.position.x, cam.position.z) + 1.2;
    if (cam.position.y < floor) cam.position.y = floor;

    const hit = race.time - Math.max(race.lastHitTime, race.lastBiteTime, race.lastKickedTime);
    const shake = this.rush ** 3 * 0.018 + (hit >= 0 && hit < 0.45 ? 0.16 * (1 - hit / 0.45) : 0);
    const t = race.time;
    this.look.set(
      race.x + fx * AHEAD + Math.sin(t * 23) * shake * fz,
      race.ground + 1.2 + air * 0.35 + this.dip + Math.sin(t * 29) * shake,
      race.z + fz * AHEAD - Math.sin(t * 23) * shake * fx,
    );
    cam.lookAt(this.look);
    cam.rotateZ(this.lean);

    // A jump opens the view a little too.
    const fov = FOV + (FOV_GALLOP - FOV) * this.rush + Math.min(1, air) * 3 - (sinceBlow < 0.12 ? 7 : 0);
    cam.fov += (fov - cam.fov) * (snap ? 1 : ease(sinceBlow < 0.12 ? 18 : 5, dt));
    cam.updateProjectionMatrix();
  }
}

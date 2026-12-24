// Pond life: ducks that take off as you come, and frogs that hop out of the way. Harmless.
import { range } from '../../rng';
import { distTo, headingTo, keepInWater, nearestHorse, paddle, speedToward, spotsInWater, turnToward } from './behaviour';
import type { AnimalDef } from './types';

const DUCK_NOTICE = 15;
const FLY_HEIGHT = 7;

export const duck: AnimalDef = {
  id: 'duck',
  comesRound(a) {
    // Back to its pond.
    a.mode = 'fly';
    a.timer = 0;
    a.goalX = a.homeX;
    a.goalZ = a.homeZ;
  },
  radius: 0.2,
  solid: false,
  spawn: spotsInWater,
  update(a, w, dt) {
    if (a.mode === 'fly') {
      a.timer -= dt;
      const landing = a.timer <= 0 && nearestHorse(a, w, 30) < 0;
      const home = headingTo(a, a.homeX, a.homeZ);
      turnToward(a, landing ? home : Math.atan2(a.goalX - a.x, a.goalZ - a.z), 1.6, dt);
      speedToward(a, 9, 8, dt);
      a.x += Math.sin(a.heading) * a.speed * dt;
      a.z += Math.cos(a.heading) * a.speed * dt;
      const near = distTo(a, { x: a.homeX, z: a.homeZ });
      const height = landing ? Math.min(FLY_HEIGHT, near * 0.35) : FLY_HEIGHT * a.nerve;
      a.alt += Math.max(-3 * dt, Math.min(4 * dt, height - a.alt));
      if (landing && near < 2 && a.alt < 0.6) {
        a.alt = 0;
        a.speed = 1;
        a.timer = 0;
        a.mode = 'idle';
      }
      return;
    }
    const i = nearestHorse(a, w, DUCK_NOTICE * a.nerve);
    if (i >= 0) {
      const away = headingTo(w.horses[i], a.x, a.z) + range(w.rng, -0.7, 0.7);
      a.goalX = a.x + Math.sin(away) * 200;
      a.goalZ = a.z + Math.cos(away) * 200;
      a.timer = range(w.rng, 5, 9);
      a.mode = 'fly';
      return;
    }
    paddle(a, w, 0.5, dt);
  },
};

const FROG_NOTICE = 7;

export const frog: AnimalDef = {
  id: 'frog',
  radius: 0.1,
  solid: false,
  spawn: spotsInWater,
  update(a, w, dt) {
    a.timer -= dt;
    if (a.mode === 'hop') {
      a.x += Math.sin(a.heading) * a.speed * dt;
      a.z += Math.cos(a.heading) * a.speed * dt;
      keepInWater(a);
      if (a.timer <= 0) {
        a.mode = 'idle';
        a.speed = 0;
        a.timer = range(w.rng, 1.5, 6) * (nearestHorse(a, w, FROG_NOTICE) >= 0 ? 0.1 : 1);
      }
      return;
    }
    if (a.timer > 0 && nearestHorse(a, w, FROG_NOTICE * 0.6) < 0) return;
    const i = nearestHorse(a, w, FROG_NOTICE);
    a.heading = i >= 0 ? headingTo(w.horses[i], a.x, a.z) + range(w.rng, -0.6, 0.6) : range(w.rng, -Math.PI, Math.PI);
    a.mode = 'hop';
    a.timer = 0.6;
    a.speed = 2.2;
  },
};

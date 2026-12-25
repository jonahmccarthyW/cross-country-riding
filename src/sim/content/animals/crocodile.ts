// Crocodiles cruise in ponds, water jumps and rivers with their eyes and back showing. One that has seen
// you coming turns to watch; go into the water near it and it hisses, then lunges in a straight line:
// steer or jump out of its way. The first bite slows you; a second one straight after throws you.
import { distToBody, headingTo, keepInWater, paddle, speedToward, spotsInWater, turnToward } from './behaviour';
import type { AnimalDef } from './types';

const NOTICE = 24; // m: it turns to watch a horse this close, and you're warned
const REACH = 7; // m: it goes for a horse in the water this close
const HISS_TIME = 0.9;
const LUNGE_SPEED = 9;
const LUNGE_TIME = 0.7;
const COOLDOWN = 2.4;

export const crocodile: AnimalDef = {
  id: 'crocodile',
  tough: true,
  radius: 0.5,
  solid: false,
  spawn: spotsInWater,
  update(a, w, dt) {
    a.cooldown = Math.max(0, a.cooldown - dt);
    const me = w.horses[0];
    const d = distToBody(a, me);
    if (a.mode === 'windup') {
      turnToward(a, headingTo(a, me.x, me.z), 4, dt);
      speedToward(a, 0, 6, dt);
      a.timer -= dt;
      if (!w.inWater || me.down) a.mode = 'watch';
      else if (a.timer <= 0) {
        a.mode = 'lunge';
        a.timer = LUNGE_TIME;
      }
    } else if (a.mode === 'lunge') {
      // It can't turn once it's going.
      speedToward(a, LUNGE_SPEED, 50, dt);
      a.x += Math.sin(a.heading) * a.speed * dt;
      a.z += Math.cos(a.heading) * a.speed * dt;
      a.timer -= dt;
      const caught = !me.down && me.air < 0.5 && d < crocodile.radius + 0.8;
      if (caught) w.bite(a, true);
      const edge = keepInWater(a);
      if (caught || edge || a.timer <= 0) {
        a.mode = 'idle';
        a.timer = 0;
        a.cooldown = COOLDOWN;
      }
    } else if (!me.down && d < NOTICE && a.cooldown <= 0) {
      if (a.mode !== 'watch') {
        a.mode = 'watch';
        if (a.alarm === 0) w.alert('CROCODILE IN THE WATER!');
        a.alarm = 1; // warned about this one
      }
      // Drifts closer, facing you.
      turnToward(a, headingTo(a, me.x, me.z), 1.5, dt);
      speedToward(a, d > REACH ? 0.8 : 0.2, 2, dt);
      a.x += Math.sin(a.heading) * a.speed * dt;
      a.z += Math.cos(a.heading) * a.speed * dt;
      keepInWater(a);
      if (w.inWater && d < REACH) {
        a.mode = 'windup';
        a.timer = HISS_TIME;
        w.alert('CROC! GET CLEAR!');
      }
    } else {
      a.mode = 'idle';
      paddle(a, w, 0.6, dt);
    }
  },
};

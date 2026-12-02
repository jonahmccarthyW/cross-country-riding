import { hunter } from './hunter';

/** Packs of 3–4 beside the lane. Faster than a canter, slower than a gallop. Two quick bites throw you. */
export const wolf = hunter({ id: 'wolf', radius: 0.4, sense: 30, speed: 13, giveUp: 12, throws: true, alert: 'WOLVES!', pack: [3, 4], near: 14, far: 35 });

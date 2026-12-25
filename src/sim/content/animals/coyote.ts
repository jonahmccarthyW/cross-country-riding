import { hunter } from './hunter';

/** Desert packs of 2–4: like wolves but smaller and a bit slower. Their bites do less harm. */
export const coyote = hunter({ id: 'coyote', radius: 0.35, sense: 25, speed: 12, giveUp: 8, damage: 20, alert: 'COYOTES!', pack: [2, 4], near: 14, far: 35 });

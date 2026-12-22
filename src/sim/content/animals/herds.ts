// Harmless animals that live in herds beside the lane. Solid ones make your horse spook if you hit one.
import { prey } from './behaviour';

/** Nervous, fast, and some bolt right across in front of you. */
export const deer = prey({ id: 'deer', radius: 0.45, solid: true, notice: 24, run: 11, walk: 1.1, spread: 9, gap: 1.6, cross: 0.3, herd: [4, 7], near: 9, far: 26 });
/** Bigger and bolder than deer, in small groups. */
export const stag = prey({ id: 'stag', radius: 0.55, solid: true, notice: 19, run: 10, walk: 1.1, spread: 10, gap: 2, cross: 0.2, herd: [1, 3], near: 10, far: 26 });
/** Bunch up and trot off late. */
export const sheep = prey({ id: 'sheep', radius: 0.45, solid: true, notice: 14, run: 6, walk: 0.7, spread: 6, gap: 1.2, cross: 0.1, herd: [6, 10], near: 8, far: 22 });
/** Hardly bothered until you're close. */
export const cow = prey({ id: 'cow', radius: 0.7, solid: true, notice: 9, run: 5, walk: 0.7, spread: 9, gap: 2.4, cross: 0, herd: [3, 6], near: 9, far: 24 });
/** Alone or in pairs, and gone in a flash. */
export const fox = prey({ id: 'fox', radius: 0.3, solid: false, notice: 17, run: 10, walk: 1.3, spread: 14, gap: 1.2, cross: 0.45, herd: [1, 2], near: 7, far: 20 });

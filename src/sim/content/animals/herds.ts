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
/** Stubborn: won't shift until you're nearly on it. */
export const donkey = prey({ id: 'donkey', radius: 0.55, solid: true, notice: 8, run: 7, walk: 0.8, spread: 8, gap: 1.8, cross: 0.05, herd: [1, 3], near: 8, far: 22 });
/** Curious mountain herds that all go together. */
export const alpaca = prey({ id: 'alpaca', radius: 0.45, solid: true, notice: 15, run: 9, walk: 0.9, spread: 7, gap: 1.4, cross: 0.15, herd: [3, 6], near: 8, far: 17 });
/** Rooting about, then off squealing in every direction. */
export const pig = prey({ id: 'pig', radius: 0.45, solid: true, notice: 10, run: 6.5, walk: 0.6, spread: 6, gap: 1.2, cross: 0.25, herd: [3, 6], near: 8, far: 20 });
/** A family of them that would rather run across you than round you. */
export const boar = prey({ id: 'boar', radius: 0.45, solid: true, notice: 14, run: 10, walk: 0.9, spread: 6, gap: 1.2, cross: 0.4, herd: [2, 5], near: 8, far: 22 });
/** Wild horses: nearly as fast as yours. */
export const wildhorse = prey({ id: 'wildhorse', radius: 0.7, solid: true, notice: 24, run: 14, walk: 1.3, spread: 11, gap: 2.6, cross: 0.12, herd: [4, 7], near: 11, far: 32 });
/** A loose sled dog or two. */
export const husky = prey({ id: 'husky', radius: 0.3, solid: false, notice: 13, run: 11, walk: 1.5, spread: 14, gap: 1.2, cross: 0.4, herd: [1, 3], near: 7, far: 20 });
/** A farm dog, off on its own. */
export const dog = prey({ id: 'dog', radius: 0.3, solid: false, notice: 11, run: 9, walk: 1.5, spread: 16, gap: 1.2, cross: 0.4, herd: [1, 1], near: 7, far: 18 });
export const zebra = prey({ id: 'zebra', radius: 0.6, solid: true, notice: 22, run: 13, walk: 1.2, spread: 10, gap: 2.2, cross: 0.2, herd: [3, 6], near: 10, far: 30 });
/** Alone or in pairs, and gone in a flash. */
export const fox = prey({ id: 'fox', radius: 0.3, solid: false, notice: 17, run: 10, walk: 1.3, spread: 14, gap: 1.2, cross: 0.45, herd: [1, 2], near: 7, far: 20 });

// Chance for things that are only for looks and sounds. (The sim uses sim/rng.ts, which repeats.)

export const between = (a: number, b: number) => a + (b - a) * Math.random();

export const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];

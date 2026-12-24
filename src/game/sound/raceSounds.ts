// What you hear during a race: hooves in step with the horse, its breathing, landings, water, the crowd
// near the finish, the place you're in, and the animals (louder nearer, and from the side they're on).
import type { BiomeId } from '../../../shared/settings';
import type { Animal } from '../../sim/content/animals';
import type { Course } from '../../sim/course';
import { SPEED, STAMINA_MAX, type RaceState } from '../../sim/race';
import { hoofFalls, type HorseRig } from '../Horse';
import { loop, play, type SoundName } from './player';

/** The sound of each place, and how hooves land there: loudness and pitch. */
const PLACES: Record<BiomeId, { ambience: SoundName; gain: number; hoof: number; pitch: number }> = {
  meadow: { ambience: 'birds', gain: 0.35, hoof: 1, pitch: 1 },
  forest: { ambience: 'birds', gain: 0.45, hoof: 0.85, pitch: 0.92 },
  swamp: { ambience: 'swamp', gain: 0.3, hoof: 0.8, pitch: 0.85 },
  mountain: { ambience: 'wind', gain: 0.5, hoof: 1, pitch: 1.2 },
  snow: { ambience: 'wind', gain: 0.6, hoof: 0.55, pitch: 0.75 },
  desert: { ambience: 'wind', gain: 0.35, hoof: 0.65, pitch: 0.8 },
};
const AMBIENCES: SoundName[] = [...new Set(Object.values(PLACES).map((p) => p.ambience)), 'rain'];

/** How loud one of the AMBIENCES is on this course: birds go quiet at night (crickets and frogs take over) and in the rain. */
function ambienceGain(sound: SoundName, course: Course): number {
  const place = PLACES[course.biome];
  if (sound === 'rain') return course.sky === 'rain' ? 0.5 : 0;
  const now = course.sky === 'night' && place.ambience === 'birds' ? 'swamp' : place.ambience;
  return now !== sound ? 0 : course.sky === 'rain' && now === 'birds' ? place.gain * 0.3 : place.gain;
}

/** Calls animals make now and then while they're calm: how often (s), and how loud. */
const CHATTER: Record<string, { sound: SoundName; every: number; gain: number }> = {
  sheep: { sound: 'sheep', every: 14, gain: 0.5 },
  cow: { sound: 'cow', every: 18, gain: 0.6 },
  duck: { sound: 'duck', every: 12, gain: 0.35 },
  frog: { sound: 'frog', every: 9, gain: 0.4 },
};

/** Sounds as an animal starts doing something: `type:mode`. */
const ON_MODE: Record<string, { sound: SoundName; gain: number }> = {
  'duck:fly': { sound: 'duck', gain: 0.6 },
  'wolf:stalk': { sound: 'howl', gain: 0.9 },
  'coyote:stalk': { sound: 'howl', gain: 0.6 },
  'wolf:chase': { sound: 'growl', gain: 0.8 },
  'coyote:chase': { sound: 'growl', gain: 0.5 },
  'bear:rear': { sound: 'bear', gain: 1 },
  'crocodile:windup': { sound: 'hiss', gain: 1 },
  'rattlesnake:rattle': { sound: 'rattle', gain: 0.8 },
  'rattlesnake:struck': { sound: 'hiss', gain: 0.8 },
  'bull:paw': { sound: 'cow', gain: 1 },
  'bull:charge': { sound: 'growl', gain: 0.7 },
  'wildhorse:flee': { sound: 'snort1', gain: 0.7 },
  'dog:look': { sound: 'growl', gain: 0.25 },
  'husky:look': { sound: 'growl', gain: 0.25 },
  'sheep:flee': { sound: 'sheep', gain: 0.5 },
};
/** The same call isn't made again this soon (s): a pack howls once, not four times over. */
const CALL_GAP = 1.6;
const EARSHOT = 60; // m
const CROWD_FROM = 260; // m before the finish
const CROWD_AFTER = 12; // s it takes to quieten once you've finished

const between = (a: number, b: number) => a + (b - a) * Math.random();
const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
export const HOOVES = ['hoof1', 'hoof2', 'hoof3', 'hoof4'] as const;
const SPLASHES = ['splash1', 'splash2'] as const;
const BREATHS = ['breath1', 'breath2', 'breath3'] as const;
const SNORTS = ['snort1', 'snort2'] as const;

/** Hooves: calls `strike` for each one that came down as the stride went from `before` to `now` (0..1). */
export function eachHoof(before: number, now: number, speed: number, strike: () => void): void {
  for (const at of hoofFalls(speed)) if (before <= now ? at > before && at <= now : at > before || at <= now) strike();
}

export class RaceSounds {
  private race: RaceState | null = null;
  private cycle = 0;
  private falling = 0;
  private wet = false;
  private breathIn = 1;
  private snortIn = 6;
  private hurtAt = -Infinity;
  /** Seconds since the finish. */
  private over = 0;
  private modes: string[] = [];
  private readonly lastCall = new Map<SoundName, number>();

  update(race: RaceState, rig: HorseRig, running: boolean, dt: number): void {
    if (race !== this.race) {
      this.race = race;
      this.falling = 0;
      this.wet = false;
      this.over = 0;
      this.hurtAt = -Infinity;
      this.modes = race.animals.map((a) => a.mode);
      this.lastCall.clear();
    }
    const place = PLACES[race.course.biome];
    const rush = running ? Math.max(0, race.speed - SPEED.trot) / (SPEED.gallop - SPEED.trot) : 0;
    for (const a of AMBIENCES) loop(a, (running ? ambienceGain(a, race.course) : 0) + (a === 'wind' ? rush * 0.35 : 0));
    const toGo = Math.abs(race.course.length - race.z);
    if (race.finished) {
      if (this.over === 0) play('cheer', { gain: 0.9 });
      this.over += dt;
    }
    const crowd = Math.max(0, 1 - toGo / CROWD_FROM) ** 2 * Math.max(0, 1 - this.over / CROWD_AFTER);
    loop('crowd', running || race.finished ? 0.5 * crowd : 0);
    if (!running) return;
    if (race.mode !== 'foot' && race.thrown <= 0) this.horse(race, rig, place, dt);
    this.animals(race, dt);
  }

  private horse(race: RaceState, rig: HorseRig, place: (typeof PLACES)[BiomeId], dt: number): void {
    const before = this.cycle;
    this.cycle = rig.cycle;
    if (race.grounded && race.speed > 0.4) {
      const loud = 0.25 + 0.6 * Math.min(1, race.speed / SPEED.gallop);
      eachHoof(before, this.cycle, race.speed, () => {
        if (race.inWater) play(pick(SPLASHES), { gain: loud * 0.5, rate: between(0.95, 1.3), pan: between(-0.2, 0.2) });
        else play(pick(HOOVES), { gain: loud * place.hoof * between(0.8, 1), rate: place.pitch * between(0.93, 1.07), pan: between(-0.15, 0.15) });
      });
    }

    // Landing from a jump: harder from higher.
    if (race.grounded && this.falling < -2) play('land', { gain: Math.min(1, -this.falling / 6), rate: between(0.92, 1.05) });
    this.falling = race.grounded ? 0 : race.vy;
    if (race.inWater && !this.wet && race.speed > 1) play('splash1', { gain: 0.9, rate: 0.8 });
    this.wet = race.inWater;

    // Breathing: quicker and heavier the more tired it is, and easing off once it slows.
    const tired = race.blown ? 1 : 1 - race.stamina / STAMINA_MAX;
    const effort = Math.min(1, tired * 0.9 + 0.25 * (race.speed / SPEED.gallop));
    this.breathIn -= dt;
    if (this.breathIn <= 0) {
      this.breathIn = (1.5 - effort * 0.85) * between(0.94, 1.06);
      play(pick(BREATHS), { gain: 0.04 + 0.6 * effort ** 2, rate: 0.72 + effort * 0.15 });
    }

    // A snort now and then, and when it's hurt or frightened.
    const hurt = Math.max(race.lastHitTime, race.lastBiteTime, race.lastSpookTime, race.lastRearTime, race.lastKickedTime);
    this.snortIn -= dt;
    if (hurt > this.hurtAt || this.snortIn <= 0) {
      play(pick(SNORTS), { gain: hurt > this.hurtAt ? 0.9 : 0.4, rate: between(0.9, 1.05) });
      this.hurtAt = Math.max(hurt, this.hurtAt);
      this.snortIn = between(14, 30);
    }
  }

  private animals(race: RaceState, dt: number): void {
    race.animals.forEach((a, i) => {
      const changed = a.mode !== this.modes[i];
      this.modes[i] = a.mode;
      const start = changed ? ON_MODE[`${a.type}:${a.mode}`] : undefined;
      if (start) this.call(race, a, start.sound, start.gain);
      else if (a.mode === 'rattle') this.call(race, a, 'rattle', 0.8); // keeps rattling
      const chat = CHATTER[a.type];
      if (chat && Math.random() < dt / chat.every) this.call(race, a, chat.sound, chat.gain);
    });
  }

  private call(race: RaceState, a: Animal, sound: SoundName, gain: number): void {
    const dx = a.x - race.x;
    const dz = a.z - race.z;
    const d = Math.hypot(dx, dz);
    if (d > EARSHOT || race.time - (this.lastCall.get(sound) ?? -Infinity) < CALL_GAP) return;
    this.lastCall.set(sound, race.time);
    // +x is on the left when facing +z, so the right-hand direction is (−cos, sin).
    const right = d > 0.1 ? (-dx * Math.cos(race.heading) + dz * Math.sin(race.heading)) / d : 0;
    play(sound, { gain: (gain * (1 - d / EARSHOT)) / (1 + (d / 18) ** 2), rate: 0.94 + ((a.id * 0.37) % 1) * 0.14, pan: right * 0.8 });
  }
}

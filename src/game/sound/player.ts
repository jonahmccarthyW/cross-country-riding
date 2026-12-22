// Plays the sounds in public/sounds: one-offs, and loops whose volume follows the race. Browsers only
// allow sound after a tap or key press, so it starts with the first one.
import { stored } from '../../stored';

export type SoundSetting = 'on' | 'off';
export const soundSetting = stored<SoundSetting>('steeplechase.sound', ['on', 'off']);

const NAMES = [
  'hoof1', 'hoof2', 'hoof3', 'hoof4', 'land', 'splash1', 'splash2', 'breath1', 'breath2', 'breath3', 'snort1', 'snort2', 'crowd', 'cheer',
  'birds', 'swamp', 'wind', 'duck', 'frog', 'cow', 'sheep', 'bear', 'growl', 'howl', 'rattle', 'hiss',
] as const;
export type SoundName = (typeof NAMES)[number];

interface PlayOptions {
  /** Loudness, 0..1. */
  gain?: number;
  /** Speed and pitch. */
  rate?: number;
  /** −1 left .. 1 right. */
  pan?: number;
}

const buffers = new Map<SoundName, AudioBuffer>();
const loops = new Map<SoundName, GainNode>();
let ctx: AudioContext | null = null;
let out: AudioNode | null = null;
let on = soundSetting.load() === 'on';

/** Below this nobody would hear it. */
const SILENT = 0.004;

function start(): void {
  if (ctx || !on) return;
  ctx = new AudioContext();
  const master = ctx.createGain();
  master.gain.value = 0.9;
  // Keeps many sounds at once from crackling.
  const limiter = ctx.createDynamicsCompressor();
  master.connect(limiter).connect(ctx.destination);
  out = master;
  const c = ctx;
  for (const name of NAMES) {
    fetch(`/sounds/${name}.mp3`)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${r.status}`))))
      .then((data) => c.decodeAudioData(data))
      .then((b) => void buffers.set(name, b))
      .catch((e) => console.warn(`Sound ${name} didn't load:`, e));
  }
}

/** Run or pause the sound to match the setting and whether the page is showing. */
function sync(): void {
  if (!ctx) return;
  void (on && !document.hidden ? ctx.resume() : ctx.suspend()).catch(() => {});
}

for (const event of ['pointerup', 'keydown', 'touchend']) {
  window.addEventListener(event, () => {
    start();
    if (ctx?.state !== 'running') sync();
  });
}
document.addEventListener('visibilitychange', sync);

export function setSound(value: SoundSetting): void {
  on = value === 'on';
  start();
  sync();
}

export function play(name: SoundName, { gain = 1, rate = 1, pan = 0 }: PlayOptions = {}): void {
  const buffer = buffers.get(name);
  if (!ctx || !out || !buffer || ctx.state !== 'running' || gain < SILENT) return;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.playbackRate.value = rate;
  const volume = ctx.createGain();
  volume.gain.value = gain;
  const panner = ctx.createStereoPanner();
  panner.pan.value = Math.max(-1, Math.min(1, pan));
  source.connect(volume).connect(panner).connect(out);
  source.start();
}

/** Keep a sound going round at this loudness (0 = silent). Changes are smooth. */
export function loop(name: SoundName, gain: number): void {
  if (!ctx || !out) return;
  let volume = loops.get(name);
  if (!volume) {
    const buffer = buffers.get(name);
    if (!buffer || gain < SILENT) return;
    volume = ctx.createGain();
    volume.gain.value = 0;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(volume).connect(out);
    source.start();
    loops.set(name, volume);
  }
  volume.gain.setTargetAtTime(gain, ctx.currentTime, 0.4);
}

// Plays the sounds in public/sounds: one-offs, and loops whose volume follows the race. Browsers only
// allow sound after a tap or key press, so it starts with the first one.
import { stored } from '../../stored';

export type SoundSetting = 'on' | 'off';
export const soundSetting = stored<SoundSetting>('steeplechase.sound', ['on', 'off']);

const NAMES = [
  'hoof1', 'hoof2', 'hoof3', 'hoof4', 'land', 'splash1', 'splash2', 'breath1', 'breath2', 'breath3', 'snort1', 'snort2', 'crowd', 'cheer',
  'birds', 'swamp', 'wind', 'duck', 'frog', 'cow', 'sheep', 'bear', 'growl', 'howl', 'rattle', 'hiss', 'clang', 'crack', 'fanfare',
] as const;
/** Rain and the alarm are made here rather than loaded. */
export type SoundName = (typeof NAMES)[number] | 'rain' | 'alarm';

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

/** Steady rain: hiss with the harshness taken off, and heavier drops here and there. */
function rainSound(c: AudioContext): AudioBuffer {
  const buffer = c.createBuffer(1, c.sampleRate * 5, c.sampleRate);
  const data = buffer.getChannelData(0);
  let low = 0;
  let drop = 0;
  for (let i = 0; i < data.length; i++) {
    const noise = Math.random() * 2 - 1;
    low += (noise - low) * 0.35;
    if (Math.random() < 60 / c.sampleRate) drop = 0.2 + 0.5 * Math.random();
    drop *= 0.996;
    data[i] = low * 0.35 + noise * drop * 0.3;
  }
  return buffer;
}

/** A horn's two notes, twice: a friend needs help. */
function alarmSound(c: AudioContext): AudioBuffer {
  const NOTE = 0.13;
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * NOTE * 4.6), c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    const t = i / c.sampleRate;
    const k = Math.floor(t / NOTE);
    const into = t - k * NOTE;
    const pitch = k % 2 ? 784 : 587;
    const loud = k > 3 ? 0 : Math.min(1, into / 0.01) * Math.min(1, (NOTE - into) / 0.03);
    // A few overtones, for brass.
    for (let n = 1; n <= 4; n++) data[i] += (Math.sin(2 * Math.PI * pitch * n * t) / n) * loud * 0.3;
  }
  return buffer;
}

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
  buffers.set('rain', rainSound(c));
  buffers.set('alarm', alarmSound(c));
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

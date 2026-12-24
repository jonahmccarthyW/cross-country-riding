// A practice run that teaches the joust: it slows down or stops at each thing to do until you've done it.
import { strike } from '../../shared/joust';
import { gapOf, offBeat, pointLance, SPUR_WINDOW, type Bout, type JoustInput } from './sim';

export interface Lesson {
  step: number;
  /** Spurs well timed, and seconds the dot has been on them. */
  spurs: number;
  lastSpur: number;
  onTarget: number;
}

export const createLesson = (): Lesson => ({ step: 0, spurs: 0, lastSpur: -1, onTarget: 0 });

const SPURS = 3;
/** They meet at the end of the run: stop to aim, and to brace, with this far to go (m). */
const AIM_AT = 64;
const BRACE_AT = 15;

/** Moves the lesson on. Returns how fast time should run: 0 = stopped, waiting for you. */
export function teach(l: Lesson, b: Bout, input: JoustInput, real: number): number {
  if (b.phase !== 'charge') return 1;
  const gap = gapOf(b);
  if (l.step === 0) {
    if (b.spur?.good && b.spur.at !== l.lastSpur) {
      l.lastSpur = b.spur.at;
      l.spurs++;
    }
    if (l.spurs >= SPURS || gap < AIM_AT) l.step = 1;
    return 0.5;
  }
  if (l.step === 1) {
    if (gap > AIM_AT) return 1;
    pointLance(b.me, input, real);
    input.spur = input.brace = false;
    l.onTarget = strike(b.me.x, b.me.y).zone === 'miss' ? 0 : l.onTarget + real;
    if (l.onTarget > 0.7) l.step = 2;
    return 0;
  }
  if (l.step === 2) {
    if (gap > BRACE_AT) {
      input.brace = false; // too soon
      return 0.6;
    }
    if (!input.brace) {
      pointLance(b.me, input, real);
      return 0;
    }
    l.step = 3;
  }
  return 1;
}

/** What to do now, and which control it's done with. */
export function lessonText(l: Lesson, b: Bout): { text: string; control: 'spur' | 'stick' | 'brace' | null } {
  const say = (text: string, control: 'spur' | 'stick' | 'brace' | null = null) => ({ text, control });
  if (b.phase === 'salute') return say('Practice run\nRide at the other knight and hit them with your lance');
  if (b.phase !== 'charge') return say('');
  const gap = gapOf(b);
  if (l.step === 0) return say(`1. Go fast\nTap SPUR each time the ring shrinks onto the button (${l.spurs} of ${SPURS})${offBeat(b.t) < SPUR_WINDOW ? '\nNOW!' : ''}`, 'spur');
  if (l.step === 1) return gap > AIM_AT ? say('Good! A slow lance scores nothing') : say('2. Aim\nMove the red dot onto the knight in the picture\nHead 3 points, shield 2, body 1', 'stick');
  if (l.step === 2) return gap > BRACE_AT ? say('Good! Keep the dot on them') : say("3. Hold on\nTap BRACE just before you meet, so they can't knock you off", 'brace');
  return say('');
}

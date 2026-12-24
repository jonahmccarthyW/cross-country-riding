// The joust's screens: who you're riding against, the target to aim at, the controls, and how it went.
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { PASSES, strike, TARGET, TOP_SPEED, ZONE_POINTS, type Zone } from '../../shared/joust';
import { setText } from '../game/hudText';
import { CharacterPicker, type CharacterProps } from '../ui/CharacterPicker';
import { TapButton } from '../ui/Controls';
import { HowToPlay } from '../ui/HowToPlay';
import { PauseMenu, RaceMenuButton } from '../ui/Screens';
import { listenKeys } from '../ui/useKeyboard';
import { lessonText, type Lesson } from './lesson';
import { BEAT, gapOf, offBeat, SPUR_WINDOW, type Bout, type JoustInput, type Side } from './sim';
import { Meter } from '../ui/Hud';

/** Written by the game loop every frame, with no React state. */
export interface JoustHudRefs {
  score: HTMLElement | null;
  pass: HTMLElement | null;
  target: HTMLElement | null;
  dot: SVGElement | null;
  speed: HTMLElement | null;
  spur: HTMLElement | null;
  stick: HTMLElement | null;
  brace: HTMLElement | null;
  word: HTMLElement | null;
}

export const createJoustHud = (): JoustHudRefs => ({ score: null, pass: null, target: null, dot: null, speed: null, spur: null, stick: null, brace: null, word: null });

const ZONE_NAMES: Record<Zone, string> = { helm: 'the head', shield: 'the shield', body: 'the body', miss: '' };

/** What a blow came to, in a few words. */
function blowText(s: Side): string {
  const b = s.blow;
  if (!b || b.zone === 'miss') return 'missed';
  if (b.unhorsed) return `hit ${ZONE_NAMES[b.zone]}: KNOCKED OFF!`;
  return b.broken ? `broke a lance on ${ZONE_NAMES[b.zone]}: +${b.points}` : `hit ${ZONE_NAMES[b.zone]} too slowly: no points`;
}

function wordFor(b: Bout): string {
  if (b.phase === 'past' || b.phase === 'over') return !b.me.blow ? '' : `You ${blowText(b.me)}\nThey ${blowText(b.foe)}`;
  if (b.phase === 'salute') return b.pass > PASSES ? 'A draw! Ride again' : b.t > 1.2 ? 'Get ready' : '';
  if (b.me.brace > 0) return 'BRACED';
  if (b.spur && b.t - b.spur.at < 0.45) return b.spur.good ? 'GOOD SPUR!' : 'OFF THE BEAT';
  // The first pass talks you through it.
  if (b.pass > 1) return '';
  const gap = gapOf(b);
  return gap > 100 ? 'GO FAST: tap SPUR as the ring closes' : gap > 45 ? 'AIM: put the red dot on the knight' : gap > 20 ? 'Get ready to BRACE' : b.me.braced ? '' : 'BRACE!';
}

export function updateJoustHud(r: JoustHudRefs, b: Bout, lesson: Lesson | null): void {
  const taught = lesson && lessonText(lesson, b);
  setText(r.score, `${b.me.points} – ${b.foe.points}`);
  setText(r.pass, lesson ? 'Practice' : b.pass > PASSES ? 'Decider' : `Round ${b.pass} of ${PASSES}`);
  setText(r.word, taught?.text || wordFor(b));
  r.word?.classList.toggle('lesson', !!taught?.text);
  r.stick?.classList.toggle('now', taught?.control === 'stick');
  const riding = b.phase === 'charge';
  if (r.target) {
    r.target.style.opacity = riding ? '1' : '0.35';
    r.target.dataset.zone = riding ? strike(b.me.x, b.me.y).zone : '';
  }
  r.dot?.setAttribute('transform', `translate(${(b.me.x * 100).toFixed(1)} ${(-b.me.y * 100).toFixed(1)})`);
  if (r.speed) r.speed.style.width = `${(b.me.speed / TOP_SPEED) * 100}%`;
  if (r.spur) {
    // The ring closes on the button as each stride comes round.
    r.spur.style.setProperty('--ring', riding ? `${1 + 0.75 * (1 - ((b.t / BEAT) % 1))}` : '1');
    r.spur.classList.toggle('now', riding && offBeat(b.t) < SPUR_WINDOW);
  }
  if (r.brace) {
    r.brace.classList.toggle('used', b.me.braced);
    r.brace.classList.toggle('now', taught ? taught.control === 'brace' : riding && !b.me.braced && gapOf(b) < (b.me.speed + b.foe.speed) * 0.85);
  }
}

/** The other knight to aim at, drawn to the sim's own measurements (cm). */
function Target({ refs }: { refs: JoustHudRefs }) {
  const { helm, shield, body } = TARGET;
  const c = (m: number) => m * 100;
  return (
    <div className="joust-target" ref={(e) => { refs.target = e; }}>
      <svg viewBox="-72 -72 144 116">
        <path className="body" d={`M${c(-body.w)} ${c(-body.top) + 8} Q0 ${c(-body.top) - 6} ${c(body.w)} ${c(-body.top) + 8} L${c(body.w) - 5} ${c(-body.bottom)} H${c(-body.w) + 5} Z`} />
        <path className="shield" d={`M${c(shield.x - shield.w)} ${c(-shield.y - shield.h)} H${c(shield.x + shield.w)} V${c(-shield.y + shield.h * 0.4)} Q${c(shield.x + shield.w * 0.8)} ${c(-shield.y + shield.h * 0.95)} ${c(shield.x)} ${c(-shield.y + shield.h)} Q${c(shield.x - shield.w * 0.8)} ${c(-shield.y + shield.h * 0.95)} ${c(shield.x - shield.w)} ${c(-shield.y + shield.h * 0.4)} Z`} />
        <circle className="helm" cx={c(helm.x)} cy={c(-helm.y)} r={c(helm.r)} />
        <path className="slit" d={`M-11 ${c(-helm.y) - 2} H11`} />
        <text x={c(helm.x)} y={c(-helm.y) + 11}>{ZONE_POINTS.helm}</text>
        <text x={c(shield.x)} y={c(-shield.y) + 4}>{ZONE_POINTS.shield}</text>
        <text x={-14} y={20}>{ZONE_POINTS.body}</text>
        <g ref={(e) => { refs.dot = e; }}>
          <circle className="dot-ring" r="7" />
          <circle className="dot" r="2.6" />
        </g>
      </svg>
    </div>
  );
}

export function JoustHud({ refs, foe }: { refs: JoustHudRefs; foe: string }) {
  return (
    <>
      <div className="hud joust-hud">
        <div className="hud-row">
          <span className="hud-gait">You</span>
          <span className="hud-time" ref={(e) => { refs.score = e; }} />
          <span className="hud-gait">{foe}</span>
        </div>
        <Meter label={<span ref={(e) => { refs.pass = e; }} />} fill={(e) => { refs.speed = e; }}>
          <span className="meter-label">SPEED</span>
        </Meter>
        <Target refs={refs} />
      </div>
      <div className="joust-word" ref={(e) => { refs.word = e; }} />
    </>
  );
}

const AIM_KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0], ArrowUp: [0, 1], KeyW: [0, 1], ArrowDown: [0, -1], KeyS: [0, -1] };
const STICK = 44; // px from the middle for full speed

/** Left thumb: a stick that moves the lance's point. Right thumb: spur and brace. */
export function JoustControls({ input, refs, onPause }: { input: JoustInput; refs: JoustHudRefs; onPause: () => void }) {
  const knob = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const held = new Set<string>();
    const aim = () => {
      input.x = input.y = 0;
      for (const k of held) {
        input.x += AIM_KEYS[k][0];
        input.y += AIM_KEYS[k][1];
      }
    };
    const down = (e: KeyboardEvent) => {
      if (AIM_KEYS[e.code]) {
        held.add(e.code);
        aim();
      } else if (e.code === 'Space') input.spur ||= !e.repeat;
      else if (e.code === 'KeyB' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') input.brace ||= !e.repeat;
      else return;
      e.preventDefault();
    };
    const up = (e: KeyboardEvent) => void (held.delete(e.code) && aim());
    return listenKeys(down, up, () => {
      held.clear();
      aim();
    });
  }, [input]);

  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
    const box = e.currentTarget.getBoundingClientRect();
    const dx = (e.clientX - box.left - box.width / 2) / STICK;
    const dy = (e.clientY - box.top - box.height / 2) / STICK;
    const far = Math.max(1, Math.hypot(dx, dy));
    input.x = dx / far;
    input.y = -dy / far;
    if (knob.current) knob.current.style.transform = `translate(${input.x * STICK}px, ${-input.y * STICK}px)`;
  };
  const letGo = () => {
    input.x = input.y = 0;
    if (knob.current) knob.current.style.transform = '';
  };
  return (
    <>
      <RaceMenuButton onOpen={onPause} />
      <div className="controls" onContextMenu={(e) => e.preventDefault()}>
        <div
          className="ctl joust-stick"
          ref={(e) => { refs.stick = e; }}
          onPointerDown={(e) => {
            e.preventDefault();
            e.currentTarget.setPointerCapture(e.pointerId);
            move(e);
          }}
          onPointerMove={move}
          onPointerUp={letGo}
          onPointerCancel={letGo}
          onLostPointerCapture={letGo}
        >
          <span>
            AIM
            <kbd>Arrows</kbd>
          </span>
          <div className="joust-knob" ref={knob} />
        </div>
        <div className="controls-actions">
          <TapButton input={input} k="brace" keyName="B" className="ctl-jump joust-brace" ref={(e) => { refs.brace = e; }}>
            BRACE
          </TapButton>
          <TapButton input={input} k="spur" keyName="Space" className="ctl-jump joust-spur" ref={(e) => { refs.spur = e; }}>
            SPUR
          </TapButton>
        </div>
      </div>
    </>
  );
}

export function JoustSetup({ onStart, onPractice, onFriend, connecting, onBack, ...character }: CharacterProps & { onStart: () => void; onPractice: () => void; onFriend: () => void; connecting: boolean; onBack: () => void }) {
  const [help, setHelp] = useState(false);
  if (help) return <HowToPlay joust onBack={() => setHelp(false)} />;
  return (
    <div className="overlay joust-setup">
      <h1>Joust</h1>
      <div className="menu-row">
        <button className="secondary" onClick={() => setHelp(true)}>
          How to play
        </button>
        <button className="secondary" onClick={onPractice} disabled={connecting}>
          Practice
        </button>
      </div>
      <CharacterPicker {...character} gear="armour" preview={false} />
      <div className="menu-row">
        <button className="secondary" onClick={onBack} disabled={connecting}>
          Back
        </button>
        <button className="secondary" onClick={onFriend} disabled={connecting}>
          {connecting ? 'Connecting…' : 'Play a friend'}
        </button>
        <button className="big" onClick={onStart} disabled={connecting}>
          Start
        </button>
      </div>
    </div>
  );
}

export function JoustPaused({ online, onResume, onQuit }: { online?: boolean; onResume: () => void; onQuit: () => void }) {
  return (
    <PauseMenu title={online ? 'Menu' : 'Paused'} resume="Keep jousting" onResume={onResume}>
      {online && <p>The joust keeps going while this is open.</p>}
      <button className="secondary" onClick={onQuit}>
        {online ? 'Give up (back to lobby)' : 'Leave the tournament'}
      </button>
    </PauseMenu>
  );
}

/** How the bout ended; what to do next is its children. `left`: the other player went. */
export function JoustOver({ title, won, left, them, bout: { me, foe }, children }: { title?: string; won: boolean; left?: boolean; them: string; bout: Bout; children: ReactNode }) {
  const fall = won ? me.blow?.unhorsed : foe.blow?.unhorsed;
  const how = left ? `${them} gave up.` : !fall ? `${won ? 'You' : them} broke the better lances.` : won ? `${them} was knocked off.` : `${them} knocked you off.`;
  return (
    <div className="overlay joust-setup">
      <h1>{title ?? (won ? 'You won!' : 'You lost')}</h1>
      <p className="result-time">
        {me.points} – {foe.points}
      </p>
      <p>{how}</p>
      {children}
    </div>
  );
}

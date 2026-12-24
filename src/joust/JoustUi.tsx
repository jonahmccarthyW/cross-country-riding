// The joust's screens: who you're riding against, the target to aim at, the controls, and how it went.
import { useEffect, useRef, type PointerEvent } from 'react';
import { CharacterPicker, type CharacterProps } from '../ui/CharacterPicker';
import { RaceMenuButton } from '../ui/Screens';
import { OPPONENTS, type Opponent } from './knights';
import { BEAT, gapOf, offBeat, PASSES, SPUR_WINDOW, strike, TARGET, TOP_SPEED, ZONE_POINTS, type Bout, type JoustInput, type Side, type Zone } from './sim';

/** Written by the game loop every frame, with no React state. */
export interface JoustHudRefs {
  score: HTMLElement | null;
  pass: HTMLElement | null;
  target: HTMLElement | null;
  dot: SVGElement | null;
  speed: HTMLElement | null;
  spur: HTMLElement | null;
  brace: HTMLElement | null;
  word: HTMLElement | null;
}

export const createJoustHud = (): JoustHudRefs => ({ score: null, pass: null, target: null, dot: null, speed: null, spur: null, brace: null, word: null });

const setText = (el: HTMLElement | null, text: string) => {
  if (el && el.textContent !== text) el.textContent = text;
};

const ZONE_NAMES: Record<Zone, string> = { helm: 'the helm', shield: 'the shield', body: 'the body', miss: '' };

/** What a blow came to, in a few words. */
function blowText(s: Side): string {
  const b = s.blow;
  if (!b || b.zone === 'miss') return 'missed';
  if (b.unhorsed) return `hit ${ZONE_NAMES[b.zone]}: UNHORSED!`;
  return b.broken ? `broke a lance on ${ZONE_NAMES[b.zone]}: +${b.points}` : `glanced off ${ZONE_NAMES[b.zone]}`;
}

function wordFor(b: Bout): string {
  if (b.phase === 'past' || b.phase === 'over') return `You ${blowText(b.me)}\nThey ${blowText(b.foe)}`;
  if (b.phase === 'salute') return b.pass > PASSES ? 'All square! Ride again' : b.t > 1.2 ? 'Get ready' : '';
  if (b.me.brace > 0) return 'BRACED';
  if (b.spur && b.t - b.spur.at < 0.45) return b.spur.good ? 'GOOD SPUR!' : 'OFF THE BEAT';
  return b.t < 2 ? 'Tap SPUR as the ring closes' : '';
}

export function updateJoustHud(r: JoustHudRefs, b: Bout): void {
  setText(r.score, `${b.me.points} – ${b.foe.points}`);
  setText(r.pass, b.pass > PASSES ? 'Decider' : `Pass ${b.pass} of ${PASSES}`);
  setText(r.word, wordFor(b));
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
    r.brace.classList.toggle('now', riding && !b.me.braced && gapOf(b) < (b.me.speed + b.foe.speed) * 0.85);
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

export function JoustHud({ refs, foe }: { refs: JoustHudRefs; foe: Opponent }) {
  return (
    <>
      <div className="hud joust-hud">
        <div className="hud-row">
          <span className="hud-gait">You</span>
          <span className="hud-time" ref={(e) => { refs.score = e; }} />
          <span className="hud-gait">{foe.name}</span>
        </div>
        <div className="stamina-row">
          <span className="stamina-label" ref={(e) => { refs.pass = e; }} />
          <div className="stamina">
            <div className="stamina-fill" ref={(e) => { refs.speed = e; }} />
          </div>
          <span className="stamina-label">SPEED</span>
        </div>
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
    const release = () => {
      held.clear();
      aim();
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', release);
      release();
    };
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
  const press = (what: 'spur' | 'brace') => (e: PointerEvent) => {
    e.preventDefault();
    input[what] = true;
  };
  return (
    <>
      <RaceMenuButton onOpen={onPause} />
      <div className="controls" onContextMenu={(e) => e.preventDefault()}>
        <div
          className="ctl joust-stick"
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
          <span>AIM</span>
          <div className="joust-knob" ref={knob} />
        </div>
        <div className="controls-actions">
          <button className="ctl ctl-jump joust-brace" onPointerDown={press('brace')} ref={(e) => { refs.brace = e; }}>
            BRACE
          </button>
          <button className="ctl ctl-jump joust-spur" onPointerDown={press('spur')} ref={(e) => { refs.spur = e; }}>
            SPUR
          </button>
        </div>
      </div>
    </>
  );
}

export function JoustSetup({ onStart, onBack, ...character }: CharacterProps & { onStart: () => void; onBack: () => void }) {
  return (
    <div className="overlay joust-setup">
      <h1>Joust</h1>
      <div className="panel">
        <p>Beat all {OPPONENTS.length} knights to win the tournament.</p>
        <p>
          <strong>Spur</strong> in time with the ring to go faster. <strong>Aim</strong> your lance. <strong>Brace</strong> just before you meet, or you may be knocked off.
        </p>
      </div>
      <CharacterPicker {...character} preview={false} />
      <div className="menu-row go">
        <button className="secondary" onClick={onBack}>
          Back
        </button>
        <button className="big" onClick={onStart}>
          Start
        </button>
      </div>
    </div>
  );
}

export function JoustPaused({ onResume, onQuit }: { onResume: () => void; onQuit: () => void }) {
  return (
    <div className="overlay">
      <h1>Paused</h1>
      <button className="big" onClick={onResume}>
        Keep jousting
      </button>
      <button className="secondary" onClick={onQuit}>
        Leave the tournament
      </button>
    </div>
  );
}

export function JoustOver({ won, round, me, foe, onNext, onQuit }: { won: boolean; round: number; me: Side; foe: Side; onNext: () => void; onQuit: () => void }) {
  const them = OPPONENTS[round];
  const champion = won && round === OPPONENTS.length - 1;
  const fall = won ? me.blow?.unhorsed : foe.blow?.unhorsed;
  return (
    <div className="overlay joust-setup">
      <h1>{champion ? 'Champion!' : won ? 'You won!' : 'You lost'}</h1>
      <p className="result-time">
        {me.points} – {foe.points}
      </p>
      <p>{fall ? (won ? `${them.name} was knocked off.` : `${them.name} knocked you off.`) : `${won ? 'You' : them.name} broke the better lances.`}</p>
      {won && !champion && <p>Next: {OPPONENTS[round + 1].name}</p>}
      {!champion && (
        <button className="big" onClick={onNext}>
          {won ? 'Next knight' : 'Try again'}
        </button>
      )}
      <button className={champion ? 'big' : 'secondary'} onClick={onQuit}>
        {champion ? 'Finish' : 'Leave the tournament'}
      </button>
    </div>
  );
}

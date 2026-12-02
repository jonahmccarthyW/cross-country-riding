import { useEffect, useRef, type PointerEvent } from 'react';
import type { RaceInput } from '../sim/race';
import { useKeyboard } from './useKeyboard';

/** Knob travel (px) from the centre of the stick. */
const RADIUS = 56;
/** No steering inside this fraction of the travel, so a thumb resting near the middle goes straight. */
const DEAD = 0.15;
/** Push this far up or down (fraction of travel), mostly straight, to change pace. */
const PACE_PUSH = 0.7;
/** Holding the stick up or down keeps changing pace this often (ms). */
const PACE_REPEAT_MS = 450;

type PaceDir = 'faster' | 'slower' | null;

/**
 * Left thumb: one stick. Left / right steers (more push, sharper turn). Push up for one pace faster,
 * down for one slower; hold it there to keep going. Let go and the horse keeps its pace and goes straight.
 * The stick appears wherever the thumb lands in the left part of the screen.
 */
function Joystick({ input }: { input: RaceInput }) {
  const base = useRef<HTMLDivElement>(null);
  const knob = useRef<HTMLDivElement>(null);
  const touch = useRef<{ id: number; x: number; y: number } | null>(null);
  const paceDir = useRef<PaceDir>(null);
  const repeat = useRef<ReturnType<typeof setInterval> | null>(null);

  const setPace = (dir: PaceDir) => {
    if (dir === paceDir.current) return;
    paceDir.current = dir;
    if (repeat.current) clearInterval(repeat.current);
    repeat.current = null;
    if (!dir) return;
    input[dir] = true;
    repeat.current = setInterval(() => {
      input[dir] = true;
    }, PACE_REPEAT_MS);
  };

  const release = () => {
    touch.current = null;
    input.steer = 0;
    setPace(null);
    if (knob.current) knob.current.style.transform = '';
    if (base.current) base.current.classList.remove('active');
    if (base.current) base.current.style.left = base.current.style.top = '';
  };
  useEffect(() => release, []); // stop steering and pace repeats when the controls go away

  const move = (clientX: number, clientY: number) => {
    const t = touch.current;
    if (!t) return;
    let dx = (clientX - t.x) / RADIUS;
    let dy = (clientY - t.y) / RADIUS;
    const len = Math.hypot(dx, dy);
    if (len > 1) {
      dx /= len;
      dy /= len;
    }
    if (knob.current) knob.current.style.transform = `translate(${dx * RADIUS}px, ${dy * RADIUS}px)`;
    const ax = Math.abs(dx);
    input.steer = ax < DEAD ? 0 : Math.sign(dx) * ((ax - DEAD) / (1 - DEAD));
    const mostlyUpDown = Math.abs(dy) >= PACE_PUSH && ax < Math.abs(dy) * 0.7;
    setPace(mostlyUpDown ? (dy < 0 ? 'faster' : 'slower') : null);
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (touch.current) return; // one thumb at a time
    e.currentTarget.setPointerCapture(e.pointerId);
    const zone = e.currentTarget.getBoundingClientRect();
    touch.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
    if (base.current) {
      base.current.style.left = `${e.clientX - zone.left}px`;
      base.current.style.top = `${e.clientY - zone.top}px`;
      base.current.classList.add('active');
    }
  };
  const moved = (e: PointerEvent<HTMLDivElement>) => {
    if (touch.current?.id === e.pointerId) move(e.clientX, e.clientY);
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    if (touch.current?.id === e.pointerId) release();
  };

  return (
    <div className="stick-zone" onPointerDown={down} onPointerMove={moved} onPointerUp={up} onPointerCancel={up} onLostPointerCapture={up}>
      <div className="stick-base" ref={base}>
        <span className="stick-hint stick-hint-up">▲ faster</span>
        <span className="stick-hint stick-hint-down">▼ slower</span>
        <div className="stick-knob" ref={knob} />
      </div>
    </div>
  );
}

/** Left thumb: the stick (pace and steering). Right thumb: jump. */
export function Controls({ input }: { input: RaceInput }) {
  useKeyboard(input);
  const jump = (e: PointerEvent<HTMLButtonElement>) => {
    e.preventDefault();
    input.jump = true;
  };
  return (
    <div className="controls" onContextMenu={(e) => e.preventDefault()}>
      <Joystick input={input} />
      <button className="ctl ctl-jump" onPointerDown={jump}>
        JUMP
      </button>
    </div>
  );
}

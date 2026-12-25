// Arrows at the edge of the screen to every friend out of sight, red and beating when they need help, and to what the
// job is about. Plain page elements over the picture, moved each frame.
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, type RefObject } from 'react';
import * as THREE from 'three';
import type { MobKind } from '../../shared/coop';
import type { OnlineSession } from '../net/session';
import type { RaceState } from '../sim/race';
import { GOAL_WORDS } from './goals';
import { needsHelp, type CoopView } from './view';

/** Room kept clear at the sides, and of the meters and the buttons: this much (px), or this share of a low screen. */
const SIDE = 46;
const TOP = { most: 205, share: 0.3 };
const FOOT = { most: 320, share: 0.41 };
/** Between the buttons there's room lower down: this near the middle (share of the width), to this far up (px). */
const GAP = { half: 0.16, foot: 110 };
/** Each takes about this much (px). */
const [WIDE, HIGH] = [76, 58];
/** Things this near need no arrow (m). */
const NEAR = 14;

const ORDER = ['help', 'friend', 'job'] as const;

interface At {
  key: string;
  text: string;
  kind: (typeof ORDER)[number];
  x: number;
  y: number;
  z: number;
}

interface Pointer {
  root: HTMLElement;
  arrow: HTMLElement;
  text: Text;
  far: Text;
}

function build(): Pointer {
  const root = document.createElement('div');
  const arrow = document.createElement('i');
  const words = document.createElement('b');
  const [text, far] = [new Text(), new Text()];
  words.append(text, document.createElement('br'), far);
  root.append(arrow, words);
  return { root, arrow, text, far };
}

const say = (t: Text, words: string) => void (t.data !== words && (t.data = words));
const _v = new THREE.Vector3();

export function Pointers({ view, session, raceRef }: { view: CoopView; session: OnlineSession; raceRef: RefObject<RaceState> }) {
  const canvas = useThree((s) => s.gl.domElement);
  const layer = useMemo(() => Object.assign(document.createElement('div'), { className: 'coop-pointers' }), []);
  const made = useMemo(() => new Map<string, Pointer>(), []);
  useEffect(() => {
    canvas.parentElement?.append(layer);
    return () => layer.remove();
  }, [canvas, layer]);

  useFrame(({ camera, size }) => {
    const race = raceRef.current;
    const list: At[] = [];
    for (const [id, r] of view.riders) {
      const root = session.rigs.get(id)?.root;
      if (id === session.myId || !root) continue;
      const { x, y, z } = root.position;
      list.push({ key: `r${id}`, text: session.racers.find((o) => o.id === id)?.name ?? '', kind: needsHelp(r) ? 'help' : 'friend', x, y: y + 1.5, z });
    }
    const { finds, keeps } = GOAL_WORDS[view.stage.goal];
    if (!view.goal.open) {
      for (const a of race.animals) {
        if (!a.remote) break;
        const text = finds?.[a.type as MobKind];
        if (text && !a.hidden && a.mode !== 'dead') list.push({ key: `m${a.id}`, text, kind: 'job', x: a.x, y: race.y + 1.5, z: a.z });
      }
      if (keeps) view.goal.wards?.forEach(([x, z, , health], i) => void (health > 0 && list.push({ key: `w${i}`, text: `${keeps} ${Math.ceil(health * 100)}%`, kind: 'job', x, y: race.y + 1.5, z })));
    }

    const top = Math.min(TOP.most, size.height * TOP.share);
    const foot = Math.min(FOOT.most, size.height * FOOT.share);
    // Friends first: what's next to one makes room for it.
    list.sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
    const placed: [number, number][] = [];
    const shown = new Set<string>();
    for (const at of list) {
      const d = Math.hypot(at.x - race.x, at.z - race.z);
      _v.set(at.x, at.y, at.z).applyMatrix4(camera.matrixWorldInverse);
      const [right, back] = [_v.x, _v.z];
      _v.applyMatrix4(camera.projectionMatrix);
      const inSight = back < 0 && Math.abs(_v.x) < 0.9 && Math.abs(_v.y) < 0.9;
      // One who needs help is pointed at even in sight, till you're there.
      if (inSight ? at.kind !== 'help' || d < NEAR : at.kind === 'job' && d < NEAR) continue;
      shown.add(at.key);
      let p = made.get(at.key);
      if (!p) {
        made.set(at.key, (p = build()));
        layer.append(p.root);
      }
      // As on a compass: ahead is up, behind is down.
      let angle = Math.atan2(right, -back);
      const [w, h] = [size.width / 2 - SIDE, (size.height - top - GAP.foot) / 2];
      let px = size.width / 2;
      let py = top + h;
      if (inSight) {
        px += (_v.x * size.width) / 2;
        py = Math.max(top, (size.height * (1 - _v.y)) / 2 - 90);
        angle = Math.PI; // down at them
      } else if (back < 0) {
        // Ahead, but off to one side: at that side, as high as it is.
        const side = Math.sign(_v.x) || 1;
        px += side * w;
        py = Math.min(size.height - foot, Math.max(top, (size.height * (1 - _v.y)) / 2));
        angle = (side * Math.PI) / 2;
      } else {
        const [sx, sy] = [Math.sin(angle), -Math.cos(angle)];
        const k = Math.min(w / Math.max(1e-3, Math.abs(sx)), h / Math.max(1e-3, Math.abs(sy)));
        px += sx * k;
        py += sy * k;
        if (Math.abs(px - size.width / 2) > size.width * GAP.half) py = Math.min(py, size.height - foot);
      }
      while (placed.some(([x, y]) => Math.abs(x - px) < WIDE && Math.abs(y - py) < HIGH)) py += 8;
      placed.push([px, py]);
      p.root.className = at.kind;
      p.root.style.transform = `translate(${px.toFixed(1)}px, ${py.toFixed(1)}px) translate(-50%, -50%)`;
      p.arrow.style.transform = `rotate(${angle.toFixed(2)}rad)`;
      say(p.text, at.kind === 'help' ? `HELP ${at.text}!` : at.text);
      say(p.far, `${Math.round(d)} m`);
    }
    for (const [key, p] of made) p.root.hidden = !shown.has(key);
  });
  return null;
}

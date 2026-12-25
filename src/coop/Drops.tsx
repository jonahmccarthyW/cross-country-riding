// Rocks, arrows and blows on the ground: a red ring fills up where each is about to land, so there's time to get clear.
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { DropKind } from '../../shared/coop';
import { cone, cyl, ico } from '../game/lowpoly';
import { play } from '../game/sound/player';
import { clock } from '../net/session';
import { groundY, type Course } from '../sim/course';
import { disposeOf, glowing, mesh } from './build/materials';
import type { CoopView, Drop } from './view';

const MOST = 14; // at once
const BLAST = 0.5; // s
const UP = new THREE.Vector3(0, 1, 0);

/** How high each climbs on its way (m), and how loud it lands. */
const FLIES: Record<DropKind, { climbs: number; from: number; gain: number; rate: number }> = {
  rock: { climbs: 17, from: 6, gain: 1, rate: 0.5 },
  arrows: { climbs: 9, from: 1.7, gain: 0.35, rate: 1.5 },
  fire: { climbs: 0, from: 34, gain: 0.7, rate: 0.7 },
  slam: { climbs: 0, from: 0, gain: 1, rate: 0.4 },
};

const STONE = new THREE.MeshLambertMaterial({ color: '#77736b', flatShading: true });
const SHAFT = new THREE.MeshLambertMaterial({ color: '#8a6440' });

interface Mark {
  root: THREE.Group;
  rim: THREE.Mesh;
  fill: THREE.Mesh;
  blast: THREE.Mesh;
  /** What's in the air, by its kind. */
  flying: Record<DropKind, THREE.Object3D>;
  /** The one last heard landing. */
  heard: Drop | null;
}

function sheaf(lit: boolean): THREE.Object3D {
  const g = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const a = mesh(cyl(0.02, 0.02, 0.9, 4), lit ? glowing('#ffd75e') : SHAFT);
    a.position.set(Math.cos(i * 2.4) * 0.35 * Math.sqrt(i), (i % 3) * 0.3, Math.sin(i * 2.4) * 0.35 * Math.sqrt(i));
    g.add(a);
    if (lit) {
      const flame = mesh(cone(0.12, 0.8, 5).rotateX(Math.PI), glowing('#ff6a12', 0.8));
      flame.position.copy(a.position).setY(a.position.y - 0.2);
      g.add(flame);
    }
  }
  return g;
}

function buildMark(): Mark {
  const root = new THREE.Group();
  const flat = (g: THREE.BufferGeometry, colour: string, opacity: number) => mesh(g.rotateX(-Math.PI / 2), glowing(colour, opacity));
  const rim = flat(new THREE.RingGeometry(0.93, 1, 40), '#ff3b2f', 0.95);
  const fill = flat(new THREE.CircleGeometry(1, 40), '#ff3b2f', 0.3);
  const blast = flat(new THREE.RingGeometry(0.72, 1, 40), '#ffe2a8', 0.9);
  const flying = { rock: mesh(ico(0.75, 1), STONE), arrows: sheaf(false), fire: sheaf(true), slam: new THREE.Group() };
  root.add(rim, fill, blast, ...Object.values(flying));
  root.visible = false;
  return { root, rim, fill, blast, flying, heard: null };
}

const _was = new THREE.Vector3();

export function Drops({ view, course }: { view: CoopView; course: Course }) {
  const { all, marks } = useMemo(() => {
    const marks = Array.from({ length: MOST }, buildMark);
    const all = new THREE.Group();
    all.add(...marks.map((m) => m.root));
    return { all, marks };
  }, []);
  useEffect(() => () => disposeOf(all), [all]);

  useFrame(({ camera }) => {
    const now = clock();
    const live = view.drops.filter((d) => now - d.at < BLAST).slice(-MOST);
    marks.forEach((m, i) => {
      const d = live[i];
      m.root.visible = !!d;
      if (!d) return;
      const { climbs, from, gain, rate } = FLIES[d.what];
      const y = groundY(course, d.x, d.z);
      const p = Math.min(1, 1 - (d.at - now) / d.secs);
      const after = (now - d.at) / BLAST;
      m.rim.visible = m.fill.visible = after < 0;
      m.blast.visible = after >= 0;
      for (const o of [m.rim, m.fill, m.blast]) o.position.set(d.x, y + 0.14, d.z);
      m.rim.scale.setScalar(d.r);
      m.fill.scale.setScalar(Math.max(0.01, d.r * p));
      m.blast.scale.setScalar(d.r * (0.4 + 0.7 * Math.max(0, after)));
      (m.blast.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - Math.max(0, after));
      for (const [what, o] of Object.entries(m.flying)) o.visible = what === d.what && after < 0;
      const o = m.flying[d.what];
      const [x0, z0] = d.what === 'fire' ? [d.x + 6, d.z + 14] : d.from;
      const y0 = groundY(course, d.from[0], d.from[1]) + from;
      _was.copy(o.position);
      o.position.set(x0 + (d.x - x0) * p, y0 + (y - y0) * p + climbs * 4 * p * (1 - p), z0 + (d.z - z0) * p);
      if (d.what === 'rock') o.rotation.set(now * 6, now * 4, 0);
      else {
        _was.subVectors(o.position, _was);
        if (_was.lengthSq() > 1e-6) o.quaternion.setFromUnitVectors(UP, _was.normalize());
      }
      if (after >= 0 && m.heard !== d) {
        m.heard = d;
        play('land', { gain: gain / (1 + (Math.hypot(d.x - camera.position.x, d.z - camera.position.z) / 25) ** 2), rate });
      }
    });
  });
  return <primitive object={all} />;
}

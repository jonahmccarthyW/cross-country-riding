// Draws lots of copies of the scenery models quickly: they're grouped into stretches of the course, so
// only what's in view is drawn. Further off, lighter models stand in for the full ones, each fading over by itself.
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import { setDetail, type ModelPart, type Models, type Role } from './models';

export interface Placed {
  model: string;
  x: number;
  y: number;
  z: number;
  rot: number;
  scale: [number, number, number];
  /** Multiplies the model's colours. */
  color: THREE.Color;
  /** Its parts' own colours (a spectator's shirt and skin). */
  roles?: Partial<Record<Role, THREE.Color>>;
}

/** Length of one stretch (m). */
const STRETCH = 40;
/** Things lower than this are only drawn this close (m). */
const SMALL = 0.75;
const SMALL_RANGE = 85;

interface Batch {
  z: number;
  near: THREE.InstancedMesh[];
  far: THREE.InstancedMesh[];
  range: number;
  swap: [number, number] | null;
}

const UP = new THREE.Vector3(0, 1, 0);

function makeBatches(items: Placed[], models: Models, view: number, detail: boolean, shadows: boolean): Batch[] {
  const groups = new Map<string, Placed[]>();
  for (const it of items) {
    const key = `${it.model}|${Math.floor(it.z / STRETCH)}`;
    const list = groups.get(key);
    if (list) list.push(it);
    else groups.set(key, [it]);
  }
  const m = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  const pos = new THREE.Vector3();
  const scale = new THREE.Vector3();
  const out: Batch[] = [];
  for (const [key, list] of groups) {
    const model = models(list[0].model);
    const matrices = new Float32Array(list.length * 16);
    list.forEach((it, i) => m.compose(pos.set(it.x, it.y, it.z), q.setFromAxisAngle(UP, it.rot), scale.set(...it.scale)).toArray(matrices, i * 16));
    const shared = new THREE.InstancedBufferAttribute(matrices, 16);
    const small = model.height < SMALL;
    const mesh = (p: ModelPart, near: boolean) => {
      const im = new THREE.InstancedMesh(p.geometry, p.material, list.length);
      im.instanceMatrix = shared;
      list.forEach((it, i) => im.setColorAt(i, it.roles?.[p.role] ?? it.color));
      im.castShadow = shadows && near && !small;
      im.receiveShadow = shadows;
      im.computeBoundingSphere();
      return im;
    };
    const near = detail ? model.near.map((p) => mesh(p, true)) : [];
    const far = detail && !model.swap ? near : model.far.map((p) => mesh(p, !detail));
    out.push({ z: (Number(key.split('|')[1]) + 0.5) * STRETCH, near: detail ? near : far, far, range: small ? SMALL_RANGE : view, swap: detail ? model.swap : null });
  }
  return out;
}

/** `view`: how far you can see (m). `detail`: use the full models up close. */
export function Scatter({ items, models, view, detail, shadows }: { items: Placed[]; models: Models; view: number; detail: boolean; shadows: boolean }) {
  const { group, batches } = useMemo(() => {
    const list = makeBatches(items, models, view, detail, shadows);
    const g = new THREE.Group();
    for (const b of list) g.add(...new Set([...b.near, ...b.far]));
    return { group: g, batches: list };
  }, [items, models, view, detail, shadows]);
  useEffect(() => () => batches.forEach((b) => [...b.near, ...b.far].forEach((m) => m.dispose())), [batches]);
  setDetail(detail);
  useFrame(({ camera }) => {
    for (const b of batches) {
      const d = Math.abs(camera.position.z - b.z);
      const half = STRETCH / 2;
      const shown = d < b.range + half;
      // While a stretch is part way over, both versions are drawn, each leaving the other's gaps.
      for (const m of b.far) m.visible = shown && (!b.swap || d + half > b.swap[0]);
      if (b.swap) for (const m of b.near) m.visible = shown && d - half < b.swap[1];
    }
  });
  return <primitive object={group} />;
}

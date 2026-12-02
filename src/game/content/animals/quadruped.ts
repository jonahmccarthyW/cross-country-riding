// A low-poly four-legged animal built from boxes: body, head, snout, ears, tail and four legs.
import * as THREE from 'three';

export interface QuadrupedShape {
  /** Body width, height, length (m). */
  body: [number, number, number];
  /** Hip height: leg length (m). */
  legLength: number;
  legThick: number;
  head: [number, number, number];
  snout?: [number, number, number];
  ears?: [number, number, number];
  tail?: [number, number, number];
  /** Head held this far above the top of the body (m). */
  headUp?: number;
  colour: string;
  /** Underside, snout and ear colour. */
  light?: string;
  dark?: string;
}

function box(size: [number, number, number], colour: string, at: [number, number, number]): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(...size), new THREE.MeshLambertMaterial({ color: colour, flatShading: true }));
  m.position.set(...at);
  m.castShadow = true;
  return m;
}

export function quadruped(q: QuadrupedShape): THREE.Group {
  const g = new THREE.Group();
  const [bw, bh, bl] = q.body;
  const hipY = q.legLength;
  const bodyY = hipY + bh / 2 - 0.05;
  const body = box([bw, bh, bl], q.colour, [0, bodyY, 0]);
  body.name = 'body';
  g.add(body);
  if (q.light) g.add(box([bw * 0.8, 0.05, bl * 0.8], q.light, [0, bodyY - bh / 2, 0]));
  // Head on a neck pivot, so it can be raised or lowered.
  const neck = new THREE.Group();
  neck.name = 'neck';
  neck.position.set(0, bodyY + bh * 0.3, bl / 2);
  const [hw, hh, hl] = q.head;
  neck.add(box([hw, hh, hl], q.colour, [0, q.headUp ?? 0.1, hl * 0.4]));
  if (q.snout) neck.add(box(q.snout, q.light ?? q.colour, [0, (q.headUp ?? 0.1) - hh * 0.15, hl * 0.4 + hl / 2 + q.snout[2] / 2]));
  if (q.ears) {
    for (const s of [-1, 1]) neck.add(box(q.ears, q.dark ?? q.colour, [s * hw * 0.3, (q.headUp ?? 0.1) + hh / 2 + q.ears[1] / 2, hl * 0.2]));
  }
  g.add(neck);
  if (q.tail) {
    const tail = box(q.tail, q.dark ?? q.colour, [0, bodyY + bh * 0.2, -bl / 2 - q.tail[2] / 2]);
    tail.rotation.x = 0.5;
    tail.name = 'tail';
    g.add(tail);
  }
  const lx = bw / 2 - q.legThick / 2;
  const lz = bl / 2 - q.legThick;
  [
    [-lx, lz],
    [lx, lz],
    [-lx, -lz],
    [lx, -lz],
  ].forEach(([x, z], i) => {
    const leg = new THREE.Group();
    leg.name = `leg${i}`;
    leg.position.set(x, hipY, z);
    leg.add(box([q.legThick, q.legLength, q.legThick], q.dark ?? q.colour, [0, -q.legLength / 2, 0]));
    g.add(leg);
  });
  return g;
}

/** Lying down: body lowered, legs folded. `k` 0 = standing, 1 = lying. */
export function lie(model: THREE.Group, legLength: number, k: number): void {
  model.position.y -= legLength * 0.75 * k;
  for (let i = 0; i < 4; i++) {
    const leg = model.getObjectByName(`leg${i}`);
    if (leg) leg.rotation.x = (i < 2 ? -1.3 : 1.3) * k + leg.rotation.x * (1 - k);
  }
}

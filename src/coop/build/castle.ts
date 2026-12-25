// What's built across the way at the end of every fight, with a gate that lifts: a palisade, or a castle's wall and
// gatehouse; and the walls that go all round when the fight is inside the castle.
import * as THREE from 'three';
import { box, cone, cyl } from '../../game/lowpoly';
import { BLUE, DARK, fitPicture, glowing, GOLD, IRON, joined, mesh, RED, textured, WOOD } from './materials';

const HIGH = 5; // the gate
const WALL = 7.5;
const THICK = 2.4;
const DEEP = 6; // below the ground, which rises and falls
const PICTURE = 4; // m of wall in one of the stone picture

export interface Gate {
  root: THREE.Group;
  /** What lifts to let them through, and how high. */
  bars: THREE.Group;
  high: number;
}

/** Bars from post to post, `wide` across. */
function portcullis(wide: number, upright: THREE.Material): THREE.Group {
  const bars = new THREE.Group();
  const uprights: THREE.BufferGeometry[] = [];
  for (let x = -wide / 2 + 0.2; x <= wide / 2; x += 0.96) uprights.push(box(0.24, HIGH, 0.24).translate(x, HIGH / 2 + 0.2, 0), cone(0.15, 0.4, 4).rotateX(Math.PI).translate(x, 0.02, 0));
  bars.add(joined(uprights, upright), joined([1, 2.7, 4.4].map((y) => box(wide, 0.26, 0.32).translate(0, y, 0)), IRON));
  return bars;
}

/** Posts and a barred gate between them, and stakes from there to the field's edges. */
export function buildPalisade(halfWidth: number): Gate {
  const root = new THREE.Group();
  root.add(joined([...[-5.6, 5.6].map((x) => box(1.2, HIGH + 1.6, 1.2).translate(x, HIGH / 2 + 0.3, 0)), box(12.4, 0.8, 1).translate(0, HIGH + 1, 0)], DARK));
  const stakes: THREE.BufferGeometry[] = [];
  for (let x = 6.8; x < halfWidth + 2; x += 1.1) {
    for (const s of [-1, 1]) {
      const top = 3.6 + ((x * 7) % 1) * 0.5;
      stakes.push(cyl(0.45, 0.5, 4, 6).translate(s * x, top - 2, 0), cone(0.45, 0.5, 6).translate(s * x, top + 0.25, 0));
    }
  }
  root.add(joined(stakes, WOOD));
  const bars = portcullis(10, WOOD);
  root.add(bars);
  return { root, bars, high: 4.6 };
}

const block = (w: number, h: number, d: number, x: number, y: number, z: number) => fitPicture(box(w, h, d).translate(x, y, z), PICTURE);

/** A straight wall along x from a to b with teeth along its outer side, its walk at WALL. */
function wallAlong(a: number, b: number, ground: (x: number) => number): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  const step = 8;
  for (let x = a; x < b - 0.1; x += step) {
    const w = Math.min(step, b - x);
    const y = ground(x + w / 2);
    out.push(block(w + 0.02, WALL + DEEP, THICK, x + w / 2, y + (WALL - DEEP) / 2, 0), block(w + 0.02, 0.35, THICK + 0.5, x + w / 2, y + WALL - 0.5, 0));
    for (let k = 0.9; k < w; k += 2) out.push(block(1.15, 1.1, 0.5, x + k, y + WALL + 0.55, -THICK / 2 + 0.2));
  }
  return out;
}

interface Tower {
  stone: THREE.BufferGeometry[];
  roof: THREE.BufferGeometry[];
  dark: THREE.BufferGeometry[];
}

/** A round tower, wider at the top, with teeth, and a pointed roof if it has one. */
function tower(r: number, high: number, x: number, y: number, z: number, roofed: boolean): Tower {
  const stone: THREE.BufferGeometry[] = [];
  const round = (r0: number, r1: number, h: number, at: number, open = false) => {
    const g = new THREE.CylinderGeometry(r1, r0, h, 18, 1, open).translate(x, at, z);
    const uv = g.getAttribute('uv');
    const around = Math.max(1, Math.round((Math.PI * 2 * r) / PICTURE));
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * around, (uv.getY(i) * h) / PICTURE);
    stone.push(g);
  };
  round(r * 1.12, r, high + DEEP, y + (high - DEEP) / 2);
  round(r, r * 1.16, 0.8, y + high + 0.4);
  round(r * 1.16, r * 1.16, 0.9, y + high + 1.25);
  const teeth = Math.round(r * 3.4);
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    stone.push(fitPicture(box(0.95, 1, 0.45).translate(0, y + high + 2.1, r * 1.02).rotateY(a).translate(x, 0, z), PICTURE));
  }
  // Arrow slits, seen from both sides.
  const dark = [0, Math.PI].flatMap((a) => [0.35, 0.68].map((k) => box(0.22, 1.3, 0.3).translate(0, y + high * k, r * 1.05).rotateY(a).translate(x, 0, z)));
  const roof = roofed ? [cone(r * 1.35, r * 2.1, 18).translate(x, y + high + 1.6 + r * 1.05, z)] : [];
  return { stone, roof, dark };
}

function gatehouse(): THREE.BufferGeometry {
  const s = new THREE.Shape([[-8, -DEEP], [8, -DEEP], [8, WALL + 2.5], [-8, WALL + 2.5]].map(([x, y]) => new THREE.Vector2(x, y)));
  const arch = new THREE.Path();
  arch.moveTo(-5, -DEEP + 0.1).lineTo(5, -DEEP + 0.1).lineTo(5, 3).absellipse(0, 3, 5, 3.1, 0, Math.PI, false, 0).lineTo(-5, -DEEP + 0.1);
  s.holes.push(arch);
  return fitPicture(new THREE.ExtrudeGeometry(s, { depth: THICK + 1.6, bevelEnabled: false, curveSegments: 14 }).translate(0, 0, -(THICK + 1.6) / 2), PICTURE);
}

/** A long banner hung on a wall facing −z, its foot a point. */
function hanging(x: number, y: number, z: number): { cloth: THREE.BufferGeometry; mark: THREE.BufferGeometry } {
  const cloth = new THREE.Shape([[-0.75, 0], [0.75, 0], [0.75, -3.1], [0, -3.8], [-0.75, -3.1]].map(([a, b]) => new THREE.Vector2(a, b)));
  // A crown.
  const mark = new THREE.Shape([[-0.42, -1.9], [0.42, -1.9], [0.5, -1.1], [0.2, -1.45], [0, -1], [-0.2, -1.45], [-0.5, -1.1]].map(([a, b]) => new THREE.Vector2(a, b)));
  return { cloth: new THREE.ShapeGeometry(cloth).translate(x, y, z), mark: new THREE.ShapeGeometry(mark).translate(x, y, z - 0.03) };
}

/** Flames of a torch, for someone to make flicker. */
export const FLAME = 'flame';
function torch(x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.add(mesh(cyl(0.06, 0.09, 0.8, 6).rotateX(-0.35), DARK));
  const flame = new THREE.Group();
  flame.name = FLAME;
  flame.position.set(0, 0.45, -0.16);
  flame.add(mesh(cone(0.2, 0.7, 7).translate(0, 0.3, 0), glowing('#ff7a1a', 0.85)), mesh(cone(0.11, 0.42, 7).translate(0, 0.2, 0), glowing('#ffe08a', 0.95)), mesh(new THREE.CircleGeometry(1.5, 16).rotateY(Math.PI).translate(0, 0.2, 0.3), glowing('#ff8a2a', 0.13)));
  g.add(flame);
  return g;
}

interface CastleOptions {
  halfWidth: number;
  /** Its height at (x, along), from the gate's own ground: `along` is how far past the gate (m). */
  ground: (x: number, along: number) => number;
  /** Ours (blue), or theirs (red). */
  ours: boolean;
  /** Walls down both sides and across behind the start, `back` metres before the gate. */
  back: number;
}

/** The gate's wall across the way; with `back`, the whole of the castle's yard. */
export function buildCastle({ halfWidth, ground, ours, back }: CastleOptions): Gate {
  const root = new THREE.Group();
  const stone: THREE.BufferGeometry[] = [gatehouse()];
  const roof: THREE.BufferGeometry[] = [];
  const dark: THREE.BufferGeometry[] = [];
  const cloths: THREE.BufferGeometry[] = [];
  const marks: THREE.BufferGeometry[] = [];
  const add = (t: Tower) => {
    stone.push(...t.stone);
    roof.push(...t.roof);
    dark.push(...t.dark);
  };
  const hang = (x: number, y: number, z: number, turn = 0) => {
    const h = hanging(0, 0, 0);
    for (const [g, list] of [[h.cloth, cloths], [h.mark, marks]] as const) list.push(g.rotateY(turn).translate(x, y, z));
  };
  const teeth = [-6.4, -3.9, -1.3, 1.3, 3.9, 6.4].map((x) => block(1.3, 1.1, 0.6, x, WALL + 3, -(THICK + 1.6) / 2 + 0.3));
  stone.push(...teeth);
  const side = halfWidth + 2.2;
  const reach = back ? side : side + 45; // out in the open it goes on past the field
  for (const s of [-1, 1]) {
    add(tower(2.7, WALL + 4.2, s * 8.4, 0, 0, true));
    const across = wallAlong(10, reach, (x) => ground(s * x, 0));
    stone.push(...(s > 0 ? across : across.map((g) => g.rotateY(Math.PI))));
    add(tower(3.4, WALL + 3, s * side, ground(s * side, 0), 0, !!back));
    hang(s * 3.7, WALL + 2, -(THICK + 1.6) / 2 - 0.05);
    hang(s * (halfWidth * 0.62), WALL + ground(s * halfWidth * 0.62, 0) - 0.9, -THICK / 2 - 0.3);
    root.add(torch(s * 5.6, 3.3, -(THICK + 1.6) / 2 - 0.2), torch(s * halfWidth * 0.42, 3.4 + ground(s * halfWidth * 0.42, 0), -THICK / 2 - 0.25));
    // The keep's towers, rising behind.
    add(tower(5, 19, s * 26, ground(s * 26, 30) - 1, 46, true));
    if (!back) continue;
    // Down the side: the same wall, turned so that along it is back toward the start.
    const turn = (s * Math.PI) / 2; // to face in
    stone.push(...wallAlong(0, back, (d) => ground(s * side, -d)).map((g) => g.rotateY(Math.PI / 2).translate(s * side, 0, 0)));
    for (let d = 55; d < back; d += 55) {
      add(tower(2.6, WALL + 2.4, s * (side + 0.8), ground(s * side, -d), -d, false));
      hang(s * (side - THICK / 2 - 0.3), WALL + ground(s * side, -d + 20) - 0.9, -d + 20, turn);
      const t = torch(0, 3.4 + ground(s * side, -d + 34), 0);
      t.position.set(s * (side - THICK / 2 - 0.3), t.position.y, -d + 34);
      t.rotation.y = turn;
      root.add(t);
    }
    add(tower(3.4, WALL + 3, s * side, ground(s * side, -back), -back, true));
  }
  if (back) stone.push(...wallAlong(-side, side, (x) => ground(x, -back)).map((g) => g.translate(0, 0, -back)));
  const { stone: walls } = textured();
  root.add(joined(stone, walls), joined(roof, ours ? BLUE : RED), joined(dark, DARK), joined(cloths, ours ? BLUE : RED), joined(marks, GOLD));
  const bars = portcullis(10.2, IRON);
  root.add(bars);
  return { root, bars, high: 5.2 };
}

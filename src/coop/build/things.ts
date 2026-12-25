// The things missions are about: houses, the wagon, the ram, and the winches, catapults and banners there are to hit.
import * as THREE from 'three';
import { box, cone, cyl, ico } from '../../game/lowpoly';
import { BLACK, CANVAS, DARK, fitPicture, glowing, GOLD, IRON, joined, mesh, PLASTER, RED, ROPE, textured, WOOD } from './materials';

/** How something is just now. */
export interface State {
  /** Share of its health left. */
  health: number;
  broken: boolean;
  /** Seconds since it was broken, and since it last threw something. */
  since: number;
  sinceThrow: number;
  /** How far it has rolled since the last look (m), and the local clock (s). */
  rolled: number;
  now: number;
}

export interface Thing {
  root: THREE.Object3D;
  /** How tall it is, for what's drawn over it (m). */
  tall: number;
  show(s: State, dt: number): void;
}

const ease = (from: number, to: number, rate: number, dt: number) => from + (to - from) * Math.min(1, dt * rate);

const wheel = (r: number, x: number, z: number, wide = 0.09) => {
  const g = new THREE.Group();
  g.add(mesh(new THREE.TorusGeometry(r - wide, wide, 6, 18).rotateY(Math.PI / 2), DARK));
  g.add(joined([0, 1, 2].map((i) => box(wide * 0.9, r * 1.85, wide * 1.2).rotateX((i * Math.PI) / 3)), WOOD), mesh(cyl(wide * 1.4, wide * 1.4, wide * 3, 8).rotateZ(Math.PI / 2), IRON));
  g.position.set(x, r, z);
  return g;
};

/** Flames `size` metres high at each of these places, each its own shape so they lick about. */
function fire(at: [number, number, number][], size: number): { root: THREE.Group; show(by: number, now: number): void } {
  const root = new THREE.Group();
  const outer = glowing('#ff6a12', 0.8);
  const inner = glowing('#ffd75e', 0.9);
  const smoke = glowing('#2b2624', 0.35);
  const tongues = at.map(([x, y, z], i) => {
    const g = new THREE.Group();
    const k = size * (0.75 + ((i * 0.37) % 0.5));
    g.add(mesh(cone(0.32 * k, k, 7).translate(0, k * 0.45, 0), outer), mesh(cone(0.18 * k, k * 0.6, 7).translate(0, k * 0.28, 0), inner), mesh(ico(0.4 * k, 1), smoke));
    g.position.set(x, y, z);
    root.add(g);
    return g;
  });
  return {
    root,
    show(by, now) {
      root.visible = by > 0;
      if (!by) return;
      tongues.forEach((g, i) => {
        // They catch one after another.
        const on = THREE.MathUtils.clamp(by * tongues.length - i, 0, 1);
        g.visible = on > 0;
        g.scale.set(on * (1 + 0.14 * Math.sin(now * 11 + i * 2)), on * (1 + 0.25 * Math.sin(now * 15 + i * 1.7)), on);
        g.rotation.y = now * 2 + i;
        const puff = (now * 0.45 + i * 0.31) % 1;
        g.children[2].position.set(Math.sin(i + now) * 0.3, size * (0.9 + puff * 2.4), 0.3 * puff);
        g.children[2].scale.setScalar(0.5 + puff * 1.6);
      });
      smoke.opacity = 0.32;
    },
  };
}

/** A timber-framed cottage with a thatched roof, its door facing +z. It burns, and falls in when it's gone. */
export function buildHouse(): Thing {
  const root = new THREE.Group();
  const [W, D, H] = [6.4, 5, 3];
  const { stone, planks, thatch } = textured();
  root.add(mesh(fitPicture(box(W + 0.2, 1.8, D + 0.2).translate(0, -0.4, 0), 4), stone), mesh(box(W, H, D).translate(0, H / 2, 0), PLASTER));
  const beams: THREE.BufferGeometry[] = [];
  for (const z of [-1, 1]) {
    for (const x of [-W / 2, -W / 6, W / 6, W / 2]) beams.push(box(0.24, H, 0.16).translate(x, H / 2, (z * D) / 2));
    for (const y of [0.6, 1.75, H]) beams.push(box(W + 0.2, 0.2, 0.16).translate(0, y, (z * D) / 2));
    for (const x of [-1, 1]) beams.push(box(0.16, 1.7, 0.12).rotateZ(x * 0.75).translate((x * W) / 3, 2.35, (z * D) / 2));
  }
  for (const x of [-1, 1]) {
    for (const z of [-D / 4, D / 4]) beams.push(box(0.16, H, 0.2).translate((x * W) / 2, H / 2, z));
    for (const y of [0.6, 1.75, H]) beams.push(box(0.16, 0.2, D).translate((x * W) / 2, y, 0));
  }
  root.add(joined(beams, DARK), mesh(box(1.1, 1.9, 0.2).translate(0, 0.95, D / 2 + 0.04), planks));
  const panes = [-W / 3, W / 3].flatMap((x) => [-1, 1].map((z) => box(0.75, 0.7, 0.2).translate(x, 1.25, (z * D) / 2)));
  root.add(joined(panes, new THREE.MeshBasicMaterial({ color: '#ffc566' })));
  // The roof: two thick slopes of thatch and plaster gables.
  const roof = new THREE.Group();
  roof.position.y = H;
  const [RISE, OVER] = [2.7, 0.7];
  const half = D / 2 + OVER;
  const slope = Math.hypot(half, RISE);
  const tilt = Math.atan2(RISE, half);
  for (const s of [-1, 1]) roof.add(mesh(fitPicture(box(W + 1.2, 0.42, slope + 0.2), 2.2).rotateX(s * tilt).translate(0, RISE / 2 + 0.05, (s * half) / 2), thatch));
  roof.add(mesh(cyl(0.3, 0.3, W + 1.3, 8).rotateZ(Math.PI / 2).translate(0, RISE + 0.12, 0), thatch));
  const gable = new THREE.Shape([[-D / 2, 0], [D / 2, 0], [0, RISE - 0.4]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const s of [-1, 1]) roof.add(mesh(new THREE.ExtrudeGeometry(gable, { depth: 0.1, bevelEnabled: false }).rotateY(Math.PI / 2).translate((s * W) / 2 - 0.05, 0, 0), PLASTER));
  root.add(roof, mesh(fitPicture(box(0.9, 3.6, 0.9).translate(W / 3, H + 1.7, -0.9), 4), stone));
  const flames = fire([[-2, H + 1.4, 1.4], [1.6, H + 1.6, -1.3], [0, H + 2.7, 0], [2.6, H + 0.8, 1.8], [-2.7, H + 1.9, -0.8], [0.8, 1.8, 2.7], [-1.6, 1.4, 2.7]], 2.2);
  root.add(flames.root);
  let fallen = 0;
  return {
    root,
    tall: H + RISE + 0.6,
    show({ health, broken, since, now }, dt) {
      flames.show(broken ? Math.max(0, 1 - since / 25) : health < 0.97 ? 0.15 + (1 - health) * 0.85 : 0, now);
      fallen = ease(fallen, broken ? 1 : 0, 1.5, dt);
      // The fire comes down with the roof.
      flames.root.position.y = -fallen * 2;
      roof.position.y = H - fallen * 2.1;
      roof.scale.y = 1 - fallen * 0.75;
      roof.rotation.z = fallen * 0.1;
    },
  };
}

export function buildWagon(): Thing {
  const root = new THREE.Group();
  root.add(mesh(box(1.9, 0.7, 3.2).translate(0, 1.15, 0), textured().planks));
  // Hoops under the canvas.
  root.add(mesh(cyl(1.05, 1.05, 3, 16).rotateX(Math.PI / 2).translate(0, 1.75, 0), CANVAS), joined([-1.45, -0.5, 0.5, 1.45].map((z) => new THREE.TorusGeometry(1.06, 0.05, 5, 20).translate(0, 1.75, z)), WOOD));
  root.add(mesh(box(0.14, 0.14, 2.4).translate(0, 0.8, 2.6), DARK));
  const wheels = [-1, 1].flatMap((x) => [-1.1, 1.1].map((z) => wheel(0.65, x * 1.08, z)));
  root.add(...wheels);
  return { root, tall: 3, show: ({ rolled }) => wheels.forEach((w) => void (w.rotation.x += rolled / 0.65)) };
}

/** A log with an iron ram's head, swung from ropes under a roof of hides, on wheels. */
export function buildRam(): Thing {
  const root = new THREE.Group();
  const LONG = 5.6;
  root.add(joined([...[-1.25, 1.25].map((x) => box(0.28, 0.28, LONG).translate(x, 0.95, 0)), ...[-2.3, 0, 2.3].map((z) => box(2.7, 0.24, 0.28).translate(0, 0.95, z))], DARK));
  const frame: THREE.BufferGeometry[] = [];
  for (const z of [-2.3, 0, 2.3]) for (const s of [-1, 1]) frame.push(box(0.2, 2.75, 0.2).rotateZ(s * 0.42).translate(s * 0.68, 2.25, z));
  frame.push(cyl(0.14, 0.14, LONG + 0.2, 8).rotateX(Math.PI / 2).translate(0, 3.45, 0));
  root.add(joined(frame, WOOD));
  const hides = [-1, 1].map((s) => box(0.12, 2.35, LONG + 0.1).rotateZ(s * 0.52).translate(s * 0.72, 2.65, 0));
  root.add(joined(hides, textured().planks), joined([-2.4, -0.8, 0.8, 2.4].flatMap((z) => [-1, 1].map((s) => box(0.16, 2.4, 0.16).rotateZ(s * 0.52).translate(s * 0.78, 2.68, z))), IRON));
  const swing = new THREE.Group();
  swing.position.y = 3.4;
  swing.add(joined([-1.7, 1.7].flatMap((z) => [-0.2, 0.2].map((x) => cyl(0.035, 0.035, 1.9, 5).translate(x, -0.95, z))), ROPE));
  swing.add(mesh(cyl(0.36, 0.33, 6.2, 12).rotateX(Math.PI / 2).translate(0, -1.95, 0.3), WOOD), joined([-1.7, 0, 1.7].map((z) => cyl(0.39, 0.39, 0.2, 12).rotateX(Math.PI / 2).translate(0, -1.95, z)), IRON));
  // The head: a blunt snout and curled horns.
  const head = [cyl(0.42, 0.3, 0.95, 10).rotateX(Math.PI / 2).translate(0, -1.95, 3.75), ...[-1, 1].map((s) => new THREE.TorusGeometry(0.27, 0.09, 7, 14, 5).rotateY(Math.PI / 2).translate(s * 0.44, -1.8, 3.55))];
  swing.add(joined(head, IRON));
  root.add(swing);
  const wheels = [-1, 1].flatMap((x) => [-2, 2].map((z) => wheel(0.75, x * 1.5, z, 0.13)));
  root.add(...wheels);
  const flames = fire([[0.8, 2.8, -1.6], [-0.8, 2.8, 0.6], [0.5, 3.2, 1.8], [-0.5, 3.2, -0.6]], 1.4);
  root.add(flames.root);
  return {
    root,
    tall: 4.2,
    show({ health, rolled, sinceThrow, now }) {
      wheels.forEach((w) => void (w.rotation.x += rolled / 0.75));
      // Drawn back, then a blow (it "throws" with each blow it lands); else it sways as it rolls.
      const back = Math.max(0, 1 - Math.abs(sinceThrow - 0.1) / 0.5);
      swing.position.z = rolled ? 0.12 * Math.sin(now * 3) : -0.5 + back * 1.9;
      flames.show(health < 0.7 ? (0.7 - health) / 0.7 : 0, now);
    },
  };
}

/** A post each side of a drum of rope, with spokes to strike. It turns as it's wound, and its flag goes up when it's full. */
export function buildWinch(): Thing {
  const root = new THREE.Group();
  root.add(joined([...[-0.95, 0.95].flatMap((x) => [box(0.32, 2.5, 0.42).translate(x, 1.05, 0), box(0.24, 0.24, 2).translate(x, 0.12, 0), box(0.18, 1.5, 0.18).rotateX(0.7).translate(x, 0.7, -0.5)]), box(2.4, 0.26, 0.3).translate(0, 2.3, 0)], DARK));
  const drum = new THREE.Group();
  drum.position.y = 1.35;
  drum.add(mesh(cyl(0.3, 0.3, 1.9, 12).rotateZ(Math.PI / 2), WOOD));
  drum.add(joined([-1.25, 1.25].flatMap((x) => [0, 1, 2, 3].map((i) => box(0.1, 1.9, 0.1).rotateX((i * Math.PI) / 4).translate(x, 0, 0))), WOOD));
  const coil = joined(Array.from({ length: 9 }, (_, i) => new THREE.TorusGeometry(0.35, 0.05, 5, 16).rotateY(Math.PI / 2).translate((i - 4) * 0.1, 0, 0)), ROPE);
  drum.add(coil);
  root.add(drum, mesh(cyl(0.04, 0.05, 3.2, 6).translate(0.95, 3, 0), DARK));
  const flag = mesh(new THREE.ShapeGeometry(new THREE.Shape([[0, 0], [1.3, -0.35], [0, -0.7]].map(([x, y]) => new THREE.Vector2(x, y)))), new THREE.MeshBasicMaterial({ color: '#58d06a', side: THREE.DoubleSide }));
  root.add(flag);
  let wound = 0;
  return {
    root,
    tall: 3,
    show({ health, broken, now }, dt) {
      const to = broken ? 1 : 1 - health;
      const next = ease(wound, to, 6, dt);
      drum.rotation.x += (next - wound) * 40;
      wound = next;
      coil.scale.set(1, 0.9 + wound * 0.6, 0.9 + wound * 0.6);
      flag.position.set(0.98, 2.9 + 1.6 * wound, 0);
      flag.visible = wound > 0.05;
      flag.rotation.y = 0.35 * Math.sin(now * 3);
    },
  };
}

/** A long arm with a cup, a box of stones at its short end, thrown over a tall frame. */
export function buildCatapult(): Thing {
  const root = new THREE.Group();
  const all = new THREE.Group();
  root.add(all);
  const frame: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1]) {
    frame.push(box(0.34, 0.34, 4.6).translate(x, 0.75, 0));
    for (const s of [-1, 1]) frame.push(box(0.24, 3.3, 0.24).rotateX(s * 0.42).translate(x, 2.1, s * -0.65));
  }
  for (const z of [-1.9, 0, 1.9]) frame.push(box(2.3, 0.28, 0.3).translate(0, 0.75, z));
  all.add(joined(frame, WOOD), mesh(cyl(0.13, 0.13, 2.5, 8).rotateZ(Math.PI / 2).translate(0, 3.45, 0), IRON));
  const wheels = [-1, 1].flatMap((x) => [-1.6, 1.6].map((z) => wheel(0.6, x * 1.35, z, 0.11)));
  all.add(...wheels);
  const arm = new THREE.Group();
  arm.position.y = 3.45;
  arm.add(mesh(box(0.3, 0.3, 5.4).translate(0, 0, -1.6), DARK), joined([-0.2, -1.6, -3].map((z) => box(0.36, 0.36, 0.16).translate(0, 0, z)), ROPE));
  arm.add(mesh(new THREE.SphereGeometry(0.55, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).translate(0, 0.5, -4.1), IRON));
  const rock = mesh(ico(0.42, 1).translate(0, 0.55, -4.1), new THREE.MeshLambertMaterial({ color: '#77736b', flatShading: true }));
  arm.add(rock, joined([box(1.2, 1.1, 1.1).translate(0, -0.7, 1.15)], textured().planks), joined([-0.4, 0.4].map((x) => box(0.12, 1.2, 1.2).translate(x, -0.7, 1.15)), IRON));
  all.add(arm);
  const flames = fire([[0.6, 1.2, -1], [-0.6, 1.4, 0.9], [0, 2.2, 0]], 1.3);
  root.add(flames.root);
  const [COCKED, THROWN] = [-0.62, 0.95];
  let down = 0;
  return {
    root,
    tall: 4.4,
    show({ broken, since, sinceThrow, now }, dt) {
      // Over in an instant, then wound slowly back.
      const swing = sinceThrow < 0.18 ? sinceThrow / 0.18 : Math.max(0, 1 - (sinceThrow - 0.6) / 1.4);
      const angle = COCKED + (THROWN - COCKED) * Math.min(1, swing);
      down = ease(down, broken ? 1 : 0, 3, dt);
      arm.rotation.x = angle * (1 - down) - 0.4 * down;
      arm.position.y = 3.45 - down * 1.7;
      all.rotation.z = down * 0.26;
      all.position.y = -0.25 * down;
      rock.visible = !broken && swing <= 0;
      flames.show(broken ? Math.max(0, 1 - since / 20) : 0, now);
    },
  };
}

/** The Black Knight's banner: it falls when it's beaten. */
export function buildBanner(): Thing {
  const root = new THREE.Group();
  const pole = new THREE.Group();
  root.add(joined([cyl(0.5, 0.75, 0.5, 8).translate(0, 0.1, 0)], textured().stone), pole);
  pole.add(mesh(cyl(0.07, 0.09, 6, 8).translate(0, 3, 0), DARK), mesh(cone(0.13, 0.45, 6).translate(0, 6.2, 0), GOLD), mesh(box(1.9, 0.09, 0.09).translate(0, 5.6, 0), DARK));
  const cloth = new THREE.PlaneGeometry(1.8, 3, 6, 10).translate(0, 4.05, 0);
  const rest = cloth.getAttribute('position').clone();
  pole.add(mesh(cloth, BLACK), mesh(cloth, RED));
  pole.children[4].scale.set(0.62, 1, 1); // a red stripe down the black, just proud of it on both sides
  pole.children[4].position.z = 0.02;
  const back = pole.children[4].clone();
  back.position.z = -0.02;
  const glow = mesh(new THREE.TorusGeometry(1.5, 0.07, 6, 36).rotateX(Math.PI / 2).translate(0, 0.25, 0), glowing('#ff3b2f', 0.8));
  pole.add(back);
  root.add(glow);
  let down = 0;
  return {
    root,
    tall: 6.4,
    show({ broken, now }, dt) {
      down = ease(down, broken ? 1 : 0, broken ? 4 : 2, dt);
      pole.rotation.x = down * 1.45;
      glow.visible = !broken;
      glow.scale.setScalar(1 + 0.12 * Math.sin(now * 5));
      const pos = cloth.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const free = 1 - (rest.getY(i) - 2.55) / 3; // it hangs from the top
        pos.setZ(i, 0.28 * free * Math.sin(now * 3.4 + rest.getY(i) * 1.7 + rest.getX(i)));
      }
      pos.needsUpdate = true;
    },
  };
}

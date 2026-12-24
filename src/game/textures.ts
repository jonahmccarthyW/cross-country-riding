// Textures drawn on canvases at start-up (no image files). Each is seamless, drawn once and shared;
// `tex(name, rx, ry)` hands out a copy with its own repeat that shares the same image on the GPU.
import * as THREE from 'three';

export type TextureName = 'grass' | 'dirt' | 'bark' | 'logEnd' | 'planks' | 'brush' | 'earth' | 'stripes' | 'water' | 'dot' | 'sand' | 'snow' | 'straw';

type Ctx = CanvasRenderingContext2D;

// Seeded so textures look the same every visit.
let seed = 1;
function rnd(): number {
  seed = (seed * 16807) % 2147483647;
  return (seed - 1) / 2147483646;
}
const between = (a: number, b: number) => a + (b - a) * rnd();

function hsl(h: number, s: number, l: number, a = 1): string {
  return `hsla(${h}, ${s}%, ${l}%, ${a})`;
}

/** Call draw at (x, y) and at its wrapped copies, so marks near an edge continue on the other side. */
function wrapped(size: number, x: number, y: number, r: number, draw: (x: number, y: number) => void): void {
  for (const dx of [-size, 0, size]) {
    for (const dy of [-size, 0, size]) {
      const px = x + dx;
      const py = y + dy;
      if (px + r < 0 || px - r > size || py + r < 0 || py - r > size) continue;
      draw(px, py);
    }
  }
}

function blotches(ctx: Ctx, size: number, count: number, rMin: number, rMax: number, colour: () => string): void {
  for (let i = 0; i < count; i++) {
    const r = between(rMin, rMax);
    const c = colour();
    wrapped(size, rnd() * size, rnd() * size, r, (x, y) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, c);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.fillRect(x - r, y - r, r * 2, r * 2);
    });
  }
}

function strokes(ctx: Ctx, size: number, count: number, len: [number, number], angle: [number, number], width: number, colour: () => string): void {
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const l = between(len[0], len[1]);
    const a = between(angle[0], angle[1]);
    const dx = Math.cos(a) * l;
    const dy = Math.sin(a) * l;
    ctx.strokeStyle = colour();
    ctx.lineWidth = width;
    wrapped(size, rnd() * size, rnd() * size, l, (x, y) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + dx, y + dy);
      ctx.stroke();
    });
  }
}

function speckles(ctx: Ctx, size: number, count: number, rMax: number, colour: () => string): void {
  for (let i = 0; i < count; i++) {
    const r = between(0.6, rMax);
    ctx.fillStyle = colour();
    wrapped(size, rnd() * size, rnd() * size, r, (x, y) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });
  }
}

const PAINTERS: Record<TextureName, { size: number; paint: (ctx: Ctx, s: number) => void; srgb?: boolean }> = {
  grass: {
    size: 1024,
    paint(ctx, s) {
      ctx.fillStyle = hsl(95, 42, 33);
      ctx.fillRect(0, 0, s, s);
      blotches(ctx, s, 60, 60, 200, () => hsl(between(80, 110), 45, between(27, 40), 0.3));
      // Blades: shaded ones underneath, sunlit ones on top.
      strokes(ctx, s, 9000, [6, 16], [-Math.PI / 2 - 0.9, -Math.PI / 2 + 0.9], 2, () => hsl(between(88, 112), between(38, 52), between(22, 31), 0.7));
      strokes(ctx, s, 9000, [5, 14], [-Math.PI / 2 - 0.7, -Math.PI / 2 + 0.7], 1.6, () => hsl(between(78, 104), between(38, 56), between(33, 46), 0.7));
      speckles(ctx, s, 350, 2.2, () => hsl(between(44, 62), 42, between(38, 54), 0.5));
    },
  },
  sand: {
    size: 512,
    paint(ctx, s) {
      ctx.fillStyle = hsl(38, 52, 68);
      ctx.fillRect(0, 0, s, s);
      blotches(ctx, s, 45, 40, 110, () => hsl(between(30, 44), 50, between(58, 76), 0.35));
      // Wind ripples
      strokes(ctx, s, 700, [20, 50], [-0.15, 0.15], 2, () => hsl(36, 45, between(56, 64), 0.25));
      speckles(ctx, s, 3000, 1.2, () => hsl(between(25, 45), between(25, 50), between(45, 80), 0.6));
    },
  },
  snow: {
    size: 512,
    paint(ctx, s) {
      ctx.fillStyle = hsl(205, 30, 93);
      ctx.fillRect(0, 0, s, s);
      blotches(ctx, s, 45, 40, 120, () => hsl(between(200, 215), 35, between(84, 97), 0.4));
      speckles(ctx, s, 1500, 1.4, () => hsl(205, 25, between(96, 100), 0.8));
      speckles(ctx, s, 400, 1.2, () => hsl(210, 30, between(78, 86), 0.4));
    },
  },
  dirt: {
    size: 512,
    paint(ctx, s) {
      ctx.fillStyle = hsl(30, 38, 42);
      ctx.fillRect(0, 0, s, s);
      blotches(ctx, s, 50, 30, 90, () => hsl(between(24, 36), 35, between(30, 50), 0.4));
      // Hoof-churned scuffs
      strokes(ctx, s, 500, [5, 14], [0, Math.PI * 2], 3, () => hsl(28, 35, between(28, 36), 0.35));
      speckles(ctx, s, 2500, 1.8, () => hsl(between(25, 40), between(15, 35), between(25, 60), 0.7));
      speckles(ctx, s, 120, 3.5, () => hsl(35, 10, between(55, 70), 0.8)); // small stones
    },
  },
  bark: {
    size: 256,
    paint(ctx, s) {
      ctx.fillStyle = hsl(28, 30, 26);
      ctx.fillRect(0, 0, s, s);
      strokes(ctx, s, 400, [20, 70], [Math.PI / 2 - 0.08, Math.PI / 2 + 0.08], 3, () => hsl(28, between(20, 35), between(14, 34), 0.8));
      speckles(ctx, s, 300, 2, () => hsl(80, 20, between(30, 40), 0.4)); // lichen
    },
  },
  logEnd: {
    size: 128,
    paint(ctx, s) {
      ctx.fillStyle = hsl(34, 45, 58);
      ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = hsl(30, 40, 42, 0.6);
      for (let r = 6; r < s / 2; r += between(4, 8)) {
        ctx.lineWidth = between(1, 2);
        ctx.beginPath();
        ctx.arc(s / 2, s / 2, r, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.lineWidth = 7;
      ctx.strokeStyle = hsl(28, 30, 24);
      ctx.beginPath();
      ctx.arc(s / 2, s / 2, s / 2 - 3, 0, Math.PI * 2);
      ctx.stroke();
    },
  },
  planks: {
    size: 256,
    paint(ctx, s) {
      ctx.fillStyle = hsl(30, 40, 40);
      ctx.fillRect(0, 0, s, s);
      strokes(ctx, s, 500, [30, 120], [-0.03, 0.03], 1.5, () => hsl(28, 40, between(28, 48), 0.6));
      // Seams between planks
      ctx.fillStyle = hsl(25, 35, 20, 0.9);
      for (let y = 0; y < s; y += s / 4) ctx.fillRect(0, y, s, 3);
      speckles(ctx, s, 40, 2.5, () => hsl(25, 30, 22, 0.8)); // knots
    },
  },
  brush: {
    size: 256,
    paint(ctx, s) {
      ctx.fillStyle = hsl(105, 40, 18);
      ctx.fillRect(0, 0, s, s);
      strokes(ctx, s, 1600, [10, 30], [-Math.PI / 2 - 0.3, -Math.PI / 2 + 0.3], 1.5, () =>
        rnd() < 0.35 ? hsl(30, 30, between(20, 32), 0.9) : hsl(between(90, 120), 45, between(20, 40), 0.9),
      );
      speckles(ctx, s, 900, 2.5, () => hsl(between(85, 115), 50, between(28, 46), 0.85));
    },
  },
  earth: {
    size: 256,
    paint(ctx, s) {
      ctx.fillStyle = hsl(28, 32, 30);
      ctx.fillRect(0, 0, s, s);
      blotches(ctx, s, 25, 20, 60, () => hsl(26, 30, between(20, 38), 0.45));
      strokes(ctx, s, 120, [8, 25], [0, Math.PI * 2], 1.2, () => hsl(30, 25, between(40, 50), 0.5)); // roots
      speckles(ctx, s, 600, 2.4, () => hsl(30, between(5, 25), between(25, 60), 0.75));
    },
  },
  straw: {
    size: 256,
    paint(ctx, s) {
      ctx.fillStyle = hsl(44, 58, 52);
      ctx.fillRect(0, 0, s, s);
      strokes(ctx, s, 2200, [10, 34], [-0.35, 0.35], 1.6, () => hsl(between(38, 50), between(45, 70), between(36, 72), 0.85));
      // Twine round the bale
      ctx.fillStyle = hsl(28, 40, 28, 0.9);
      for (const x of [0.25, 0.75]) ctx.fillRect(x * s - 2, 0, 4, s);
    },
  },
  stripes: {
    size: 64,
    paint(ctx, s) {
      // Four bands along the length (v): red, white, red, white.
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i % 2 === 0 ? '#d62f2f' : '#f6f6f2';
        ctx.fillRect(0, (i * s) / 4, s, s / 4);
      }
    },
  },
  water: {
    size: 256,
    paint(ctx, s) {
      ctx.fillStyle = hsl(205, 55, 42);
      ctx.fillRect(0, 0, s, s);
      blotches(ctx, s, 30, 20, 60, () => hsl(between(195, 215), 55, between(36, 52), 0.5));
      strokes(ctx, s, 220, [10, 30], [-0.2, 0.2], 1.6, () => hsl(200, 60, between(65, 85), 0.5)); // ripples
    },
  },
  dot: {
    size: 64,
    paint(ctx, s) {
      const g = ctx.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.5, 'rgba(255,255,255,0.6)');
      g.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, s, s);
    },
    srgb: false,
  },
};

const base = new Map<TextureName, THREE.CanvasTexture>();
const copies = new Map<string, THREE.Texture>();

function baseTexture(name: TextureName): THREE.CanvasTexture {
  let t = base.get(name);
  if (t) return t;
  const p = PAINTERS[name];
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = p.size;
  const ctx = canvas.getContext('2d')!;
  seed = name.length * 7919 + p.size; // same marks every time
  p.paint(ctx, p.size);
  t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = p.srgb === false ? THREE.NoColorSpace : THREE.SRGBColorSpace;
  t.anisotropy = 8;
  base.set(name, t);
  return t;
}

/** Shared texture with this repeat (1, 1 = once per UV unit). */
export function tex(name: TextureName, rx = 1, ry = 1): THREE.Texture {
  const key = `${name}:${rx}:${ry}`;
  let t = copies.get(key);
  if (t) return t;
  t = baseTexture(name).clone();
  t.repeat.set(rx, ry);
  t.needsUpdate = true;
  copies.set(key, t);
  return t;
}

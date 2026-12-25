// Textures: photos (public/textures) for the ground, bark and boards, the rest drawn on canvases. Each is
// seamless, made once and shared; `tex(name, rx, ry)` hands out a copy with its own repeat that shares the
// same image on the GPU. A photo is a plain colour until it has loaded.
import * as THREE from 'three';

/** What the ground can be made of: each has a second picture of its bumps. */
export type GroundName = 'grass' | 'dirt' | 'sand' | 'snow';
export type TextureName = GroundName | `${GroundName}Bumps` | 'bark' | 'logEnd' | 'planks' | 'brush' | 'earth' | 'stripes' | 'dot' | 'straw' | 'stone';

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

interface Painter {
  size: number;
  paint: (ctx: Ctx, s: number) => void;
  srgb?: boolean;
  /** Its photo goes over the top once it has loaded. */
  photo?: boolean;
}

const plain = (colour: string) => (ctx: Ctx, s: number) => {
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, s, s);
};
const photo = (size: number, colour: string): Painter => ({ size, paint: plain(colour), photo: true });
const bumps: Painter = { ...photo(1024, 'rgb(128, 128, 255)'), srgb: false };

const PAINTERS: Record<TextureName, Painter> = {
  grass: photo(1024, 'rgb(80, 109, 47)'),
  dirt: photo(1024, 'rgb(146, 108, 70)'),
  sand: photo(1024, 'rgb(214, 186, 133)'),
  snow: photo(1024, 'rgb(233, 239, 245)'),
  grassBumps: bumps,
  dirtBumps: bumps,
  sandBumps: bumps,
  snowBumps: bumps,
  earth: photo(512, 'rgb(101, 76, 53)'),
  bark: photo(512, 'rgb(88, 68, 50)'),
  planks: photo(512, 'rgb(142, 104, 68)'),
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
  stone: {
    // Dressed blocks in courses, each its own shade, worn at the edges. Square metres: 4 by 4.
    size: 512,
    paint(ctx, s) {
      ctx.fillStyle = hsl(36, 8, 34);
      ctx.fillRect(0, 0, s, s);
      const rows = 8;
      const high = s / rows;
      for (let r = 0; r < rows; r++) {
        const blocks = 5;
        const shift = (r % 2) * 0.5 + between(-0.1, 0.1);
        for (let k = 0; k < blocks; k++) {
          const w = s / blocks;
          const x = ((k + shift) * w + s) % s;
          const l = between(50, 66);
          const h = between(28, 42);
          for (const at of [x, x - s]) {
            ctx.fillStyle = hsl(h, 9, l);
            ctx.beginPath();
            ctx.roundRect(at + 2, r * high + 2, w - 4, high - 4, 6);
            ctx.fill();
            // Lit along the top, dark along the foot.
            ctx.fillStyle = hsl(h, 10, l + 9, 0.6);
            ctx.fillRect(at + 5, r * high + 3, w - 10, 3);
            ctx.fillStyle = hsl(h, 10, l - 16, 0.5);
            ctx.fillRect(at + 5, (r + 1) * high - 7, w - 10, 4);
          }
        }
      }
      speckles(ctx, s, 2600, 2.2, () => hsl(36, 8, between(36, 74), 0.35));
      speckles(ctx, s, 70, 9, () => hsl(88, 24, 34, 0.12)); // lichen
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
  if (p.photo) {
    const image = new Image();
    image.onload = () => {
      ctx.drawImage(image, 0, 0, p.size, p.size);
      for (const c of [t!, ...copies.values()]) if (c.source === t!.source) c.needsUpdate = true;
    };
    image.src = `/textures/${name}.jpg`;
  }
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

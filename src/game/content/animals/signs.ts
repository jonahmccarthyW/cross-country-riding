// Signs people in the crowd hold up for the riders in this race.
import * as THREE from 'three';

/** Someone in this race, as named on the signs. */
export interface Racer {
  name: string;
  colour: string;
}

const CHEERS = [
  { text: 'GO GO GO!', colour: '#d33b3b' },
  { text: 'RIDE ON!', colour: '#2f6fd1' },
  { text: 'FASTER!', colour: '#2e9e5b' },
];

/** What sign number `n` says: mostly the racers, in turn, with a general cheer now and then. */
export function signFor(n: number, racers: Racer[]): { text: string; colour: string } {
  const named = racers.filter((r) => r.name.trim());
  const cheers = Math.floor(n / 4);
  if (named.length === 0) return CHEERS[n % CHEERS.length];
  if (n % 4 === 3) return CHEERS[cheers % CHEERS.length];
  const r = named[(n - cheers) % named.length];
  return { text: `GO ${r.name.trim().toUpperCase()}!`, colour: r.colour };
}

const W = 256;
const H = 160;
/** Kept between races: everyone with the same sign shares it. */
const pictures = new Map<string, THREE.MeshLambertMaterial>();

/** A white card with a coloured edge: a racing horse and rider over the words. */
function picture(text: string, colour: string): THREE.MeshLambertMaterial {
  const key = `${colour}|${text}`;
  const made = pictures.get(key);
  if (made) return made;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  g.fillStyle = '#fbfaf4';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = colour;
  g.lineWidth = 14;
  g.strokeRect(7, 7, W - 14, H - 14);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#1b1b1b';
  g.font = '72px sans-serif';
  g.fillText('🏇', W / 2, 58);
  let size = 46;
  do g.font = `900 ${size}px sans-serif`;
  while (g.measureText(text).width > W - 36 && --size > 14);
  g.fillText(text, W / 2, 118, W - 36);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshLambertMaterial({ map });
  pictures.set(key, material);
  return material;
}

const STICK = new THREE.CylinderGeometry(0.02, 0.02, 1.3, 6).translate(0, 0.5, 0);
// High enough over the hand that the card clears their head even with the arm down.
const CARD = new THREE.BoxGeometry(1.2, 0.75, 0.03).translate(0, 1.45, 0.03);
const WOOD = new THREE.MeshLambertMaterial({ color: '#b08a5a' });
const PAPER = new THREE.MeshLambertMaterial({ color: '#e9e6da' });

/** Give a person sign number `n`, held in their left hand (see moveSign). */
export function addSign(model: THREE.Object3D, n: number, racers: Racer[]): void {
  const { text, colour } = signFor(n, racers);
  const sign = new THREE.Group();
  sign.name = 'sign';
  sign.add(new THREE.Mesh(STICK, WOOD), new THREE.Mesh(CARD, [PAPER, PAPER, PAPER, PAPER, picture(text, colour), PAPER]));
  sign.userData.hand = model.getObjectByName('PalmL') ?? model.getObjectByName('WristL');
  model.add(sign);
}

/** Keep their sign, if they have one, upright in their hand. */
export function moveSign(model: THREE.Object3D): void {
  const sign = model.children.find((c) => c.name === 'sign');
  const hand = sign?.userData.hand as THREE.Object3D | undefined;
  if (sign && hand) model.worldToLocal(hand.getWorldPosition(sign.position));
}

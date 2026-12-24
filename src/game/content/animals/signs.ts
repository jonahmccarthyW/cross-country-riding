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
  return { text: `GO ${r.name.trim().toUpperCase()}`, colour: r.colour };
}

const W = 480;
const H = 300;
/** Kept between races: everyone with the same sign shares it. */
const pictures = new Map<string, THREE.MeshBasicMaterial>();

/** A board in the rider's colour: a racing horse and rider, and the words as big as they'll go. */
function picture(text: string, colour: string): THREE.MeshBasicMaterial {
  const key = `${colour}|${text}`;
  const made = pictures.get(key);
  if (made) return made;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d')!;
  g.fillStyle = colour;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 16;
  g.strokeRect(8, 8, W - 16, H - 16);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  g.fillStyle = '#ffffff';
  g.font = '110px sans-serif';
  g.fillText('🏇', W / 2, 86);
  let size = 130;
  do g.font = `900 ${size}px sans-serif`;
  while (g.measureText(text).width > W - 56 && --size > 30);
  // Outlined, so it reads on a pale colour too.
  g.strokeStyle = '#141414';
  g.lineWidth = 16;
  g.strokeText(text, W / 2, 208, W - 56);
  g.fillText(text, W / 2, 208, W - 56);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  const material = new THREE.MeshBasicMaterial({ map }); // as bright in the shade as in the sun
  pictures.set(key, material);
  return material;
}

/** Height of a hand hanging down (m). */
const HAND_LOW = 0.8;
/** The sign goes up and down by this much of what the hand does, so it's steady enough to read. */
const BOB = 0.35;
const STICK = new THREE.CylinderGeometry(0.025, 0.025, 1.7, 6).translate(0, 0.6, 0);
// High enough that the board clears their head even with the arm down.
const CARD = new THREE.BoxGeometry(2.4, 1.5, 0.04).translate(0, 1.8, 0.04);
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
  if (!sign || !hand) return;
  model.worldToLocal(hand.getWorldPosition(sign.position));
  sign.position.y = HAND_LOW + (sign.position.y - HAND_LOW) * BOB;
}

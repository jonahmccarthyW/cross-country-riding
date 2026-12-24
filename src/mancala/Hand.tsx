/** A finger, from its knuckle at x, y: how far it leans, how long it is, and how wide at each end. */
interface Finger {
  x: number;
  y: number;
  lean: number;
  long: number;
  base: number;
  tip: number;
}

/** The thumb first: it's furthest under the hand. */
const FINGERS: Finger[] = [
  { x: 37, y: 122, lean: -36, long: 56, base: 21, tip: 13 },
  { x: 33, y: 92, lean: -5, long: 61, base: 15, tip: 11.5 },
  { x: 48, y: 89, lean: 0, long: 69, base: 15.5, tip: 12 },
  { x: 62.5, y: 91, lean: 4, long: 63, base: 15, tip: 11.5 },
  { x: 75, y: 97, lean: 12, long: 49, base: 13, tip: 10 },
];

/** Pointing up from 0, 0, narrowing to a round tip, a little fuller at the joint. */
function fingerShape({ long, base, tip }: Finger): string {
  const [b, t, top] = [base / 2, tip / 2, tip / 2 - long];
  return `M${-b} 6 C${-b} ${-long * 0.25} ${-t * 1.2} ${-long * 0.4} ${-t * 1.12} ${-long * 0.55} L${-t} ${top} A${t} ${t} 0 0 1 ${t} ${top} L${t * 1.12} ${-long * 0.55} C${t * 1.2} ${-long * 0.4} ${b} ${-long * 0.25} ${b} 6 Z`;
}

const BACK = 'M25.5 96 C25 87 31 84 40 83 C50 80 60 82 69 87 C78 90 82 95 81 102 C80 118 72 128 70 142 L70 166 H35 L35 142 C31 128 27 114 25.5 96 Z';

/** A hand and arm seen from above, fingers pointing up. The arm is long enough to reach in from off the screen. */
export function Hand() {
  const shape = (
    <>
      {FINGERS.map((f) => (
        <g key={f.x} transform={`translate(${f.x} ${f.y}) rotate(${f.lean})`}>
          <g className="finger">
            <path d={fingerShape(f)} fill="url(#hand-finger)" />
            <g className="detail">
              <path className="crease" d={`M${-f.tip * 0.28} ${-f.long * 0.55} q${f.tip * 0.28} -2 ${f.tip * 0.56} 0`} />
              <rect className="nail" x={-f.tip * 0.3} y={1.6 - f.long} width={f.tip * 0.6} height={f.tip * 0.72} rx={f.tip * 0.28} />
            </g>
          </g>
        </g>
      ))}
      <path d={BACK} fill="url(#hand-back)" />
    </>
  );
  return (
    <svg viewBox="0 0 100 700" aria-hidden>
      <defs>
        <linearGradient id="hand-finger" x2="0" y2="1">
          <stop offset="0" stopColor="#f4bd9f" />
          <stop offset="0.6" stopColor="#e9b48f" />
        </linearGradient>
        <linearGradient id="hand-back" x2="0" y2="1">
          <stop offset="0.1" stopColor="#e9b48f" />
          <stop offset="1" stopColor="#d1946f" />
        </linearGradient>
        <linearGradient id="hand-round">
          <stop offset="0" stopColor="#fff" stopOpacity="0.16" />
          <stop offset="0.35" stopOpacity="0" />
          <stop offset="1" stopOpacity="0.38" />
        </linearGradient>
      </defs>
      {/* The same shape in a darker colour behind it, a little bigger. (Safari can't be relied on for filters inside an svg.) */}
      <g className="outline">{shape}</g>
      {shape}
      {/* Knuckles */}
      <path className="crease" d="M29 94 q4 -4 8 -1 M44 90 q4.5 -4 9 0 M59 92 q4 -3 8 1 M72 98 q3.5 -2 6 2" />
      {['', 'url(#hand-round)'].map((fill) => (
        <path key={fill} className="sleeve" style={fill ? { fill } : undefined} d="M27 158 H79 C83 230 90 300 94 400 L98 700 H4 L10 400 C14 300 23 230 27 158 Z" />
      ))}
      <path className="fold" d="M31 186 q16 11 34 5 M76 214 q-15 12 -30 8 M22 262 q19 13 40 5 M86 318 q-19 13 -40 7" />
      {['', 'url(#hand-round)'].map((fill) => (
        <rect key={fill} className="cuff" style={fill ? { fill } : undefined} x="24" y="146" width="58" height="19" rx="6" />
      ))}
      <circle className="button" cx="71" cy="155.5" r="2.6" />
    </svg>
  );
}

/** The same shape in a darker colour, nudged each way behind it. (Safari can't be relied on for filters inside an svg.) */
const OUTLINE = ['1.6 0', '-1.6 0', '0 1.6', '0 -1.6'];

/** A hand seen from above, fingers pointing up. */
export function Hand() {
  const fingers = (
    <>
      <path d="M35 78 L33 30" strokeWidth="15" />
      <path d="M50 74 L50 21" strokeWidth="15.5" />
      <path d="M64 78 L66 28" strokeWidth="14.5" />
      <path d="M76 88 L81 46" strokeWidth="12.5" />
      <path d="M36 112 Q14 98 13 66" strokeWidth="16" />
      <path d="M42 88 Q56 80 70 90 L66 118 Q54 126 44 118 Z" strokeWidth="24" />
      <path d="M54 120 L54 150" strokeWidth="36" />
    </>
  );
  return (
    <svg viewBox="0 0 100 200" aria-hidden>
      {OUTLINE.map((move) => (
        <g key={move} className="outline" transform={`translate(${move})`}>
          {fingers}
        </g>
      ))}
      <g className="skin">{fingers}</g>
      <path className="sleeve" d="M30 152 H78 L84 200 H24 Z" />
      <rect className="cuff" x="27" y="143" width="54" height="13" rx="6" />
    </svg>
  );
}

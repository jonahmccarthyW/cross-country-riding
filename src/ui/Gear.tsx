// Pictures of what you carry, for the menu it's picked from.
import type { ReactNode } from 'react';
import type { ArmourId, WeaponId } from '../../shared/kit';
import { FINISHES } from '../joust/armour';

const DRAWN: Record<WeaponId, ReactNode> = {
  lasso: (
    <g fill="none" stroke="#c9a566" strokeWidth="4" strokeLinecap="round">
      <ellipse cx="50" cy="24" rx="27" ry="13" />
      <path d="M72 32 C86 48 60 50 46 54 S34 66 48 68" />
    </g>
  ),
  sword: (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M82 8 L38 47 L43 52 L86 12 Z" fill="#dfe4ec" stroke="#8a93a3" strokeWidth="1.5" />
      <path d="M31 42 L48 59" stroke="#e0a83c" strokeWidth="5" />
      <path d="M38 52 L25 64" stroke="#5b3420" strokeWidth="6" />
    </g>
  ),
  book: (
    <g>
      <path d="M14 56 L50 63 L86 56 V28 L50 35 L14 28 Z" fill="#5a2f96" />
      <path d="M18 52 Q34 49 50 58 Q66 49 82 52 V25 Q66 22 50 31 Q34 22 18 25 Z" fill="#f3ead2" />
      <path d="M50 4 Q64 16 59 26 Q56 33 50 33 Q44 33 41 26 Q38 18 46 14 Q46 9 50 4 Z" fill="#ff6a1a" />
      <path d="M50 16 Q57 22 54 28 Q50 32 46 28 Q44 22 50 16 Z" fill="#ffe08a" />
    </g>
  ),
  lance: (
    <g strokeLinecap="round">
      <path d="M12 66 L88 9" stroke="#f2f0ea" strokeWidth="6" />
      <path d="M12 66 L88 9" stroke="#2f6fd3" strokeWidth="6" strokeDasharray="7 9" strokeLinecap="butt" />
      <path d="M27 44 L39 59 L43 43 Z" fill="#dfe4ec" stroke="#8a93a3" strokeWidth="1.5" strokeLinejoin="round" />
    </g>
  ),
};

export const WeaponPicture = ({ weapon }: { weapon: WeaponId }) => (
  <svg className="gear" viewBox="0 0 100 75" aria-hidden>
    {DRAWN[weapon]}
  </svg>
);

/** A breastplate in this colour. */
export function ArmourPicture({ armour }: { armour: ArmourId }) {
  const { plate, lame, trim } = FINISHES[armour];
  const [p, l, t] = [plate, lame, trim].map((m) => `#${m.color.getHexString()}`);
  return (
    <svg className="gear" viewBox="0 0 100 75" aria-hidden>
      <path d="M33 10 Q50 22 67 10 L76 16 Q71 30 74 44 Q64 54 50 56 Q36 54 26 44 Q29 30 24 16 Z" fill={p} stroke={t} strokeWidth="2.5" strokeLinejoin="round" />
      <path d="M50 19 V55" stroke="#fff" strokeOpacity="0.45" strokeWidth="3" />
      <path d="M29 50 Q50 64 71 50 L75 65 Q50 78 25 65 Z" fill={l} stroke={t} strokeWidth="2" strokeLinejoin="round" />
    </svg>
  );
}

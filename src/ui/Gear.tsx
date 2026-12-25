// Pictures of what you carry, for the menu it's picked from.
import type { ReactNode } from 'react';
import type { ArmourId, OutfitId, WeaponId } from '../../shared/kit';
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
  hammer: (
    <g strokeLinecap="round" strokeLinejoin="round">
      <path d="M22 68 L62 26" stroke="#5b3420" strokeWidth="6" />
      <path d="M44 14 L60 0 L88 30 L72 44 Z" fill="#c9ced8" stroke="#8a93a3" strokeWidth="1.5" />
      <path d="M49 10 L77 39 M56 4 L84 34" stroke="#e0a83c" strokeWidth="4" />
    </g>
  ),
  bow: (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M30 6 Q34 20 54 26 Q72 32 78 50 Q80 62 92 66" stroke="#8a5d38" strokeWidth="6" />
      <path d="M30 6 L92 66" stroke="#efe6d2" strokeWidth="1.5" />
      <path d="M44 54 L76 20" stroke="#c9a566" strokeWidth="3" />
      <path d="M69 18 L82 13 L78 27 Z" fill="#dfe4ec" />
      <path d="M44 54 L34 56 M44 54 L43 64 M48 50 L38 52 M48 50 L47 60" stroke="#cf3b35" strokeWidth="2.5" />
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

/** Their hats tell them apart. */
const HATS: Record<OutfitId, ReactNode> = {
  rider: (
    <g>
      <path d="M24 46 Q22 14 50 14 Q78 14 76 46 Z" fill="#1d2b55" />
      <path d="M46 14 H54 V46 H46 Z" fill="#f2f0ea" />
      <path d="M22 46 Q50 38 78 46 Q92 50 90 56 Q50 48 22 54 Z" fill="#14203f" />
    </g>
  ),
  knight: (
    <g stroke="#7f8794" strokeWidth="1.5" strokeLinejoin="round">
      <path d="M50 14 Q62 -2 84 12 Q72 10 60 20 Z" fill="#cf3b35" stroke="none" />
      <path d="M28 40 Q28 13 50 13 Q72 13 72 40 V58 Q50 72 28 58 Z" fill="#d3d8e0" />
      <path d="M26 36 L50 42 L74 36 V46 L50 60 L26 46 Z" fill="#a4abb6" />
      <path d="M31 42 L47 46 M69 42 L53 46" stroke="#14171c" strokeWidth="3.5" strokeLinecap="round" />
    </g>
  ),
  wizard: (
    <g>
      <path d="M30 54 Q38 24 56 10 Q66 4 80 12 Q68 14 66 26 L72 54 Z" fill="#5a2f96" />
      <path d="M30 54 L33 44 Q52 50 70 44 L72 54 Q50 60 30 54 Z" fill="#e0a83c" />
      <ellipse cx="51" cy="57" rx="40" ry="9" fill="#432172" />
      <path d="M32 52 Q51 59 71 52 L70 47 Q51 54 33 47 Z" fill="#e0a83c" />
      <path d="M52 22 l2.6 5.6 6 .7 -4.4 4.2 1.1 6 -5.3 -3 -5.3 3 1.1 -6 -4.4 -4.2 6 -.7 Z" fill="#f4e2b0" />
    </g>
  ),
  cowboy: (
    <g>
      <path d="M31 48 Q30 16 41 15 Q50 22 59 15 Q70 16 69 48 Z" fill="#8a5f38" />
      <path d="M31 42 Q50 49 69 42 V50 Q50 57 31 50 Z" fill="#43291a" />
      <path d="M6 38 Q18 54 50 54 Q82 54 94 38 Q92 66 50 66 Q8 66 6 38 Z" fill="#a0713f" />
    </g>
  ),
};

export const OutfitPicture = ({ outfit }: { outfit: OutfitId }) => (
  <svg className="gear" viewBox="0 0 100 75" aria-hidden>
    {HATS[outfit]}
  </svg>
);

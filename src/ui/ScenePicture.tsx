// A small picture of a place under a sky, in the colours it's really drawn in, for the menu it's picked from.
import type { ReactNode } from 'react';
import type { BiomeId, SkyId } from '../../shared/settings';
import { courseLook } from '../game/content/skies';

const fir = (x: number, y: number, s: number, fill: string) => <path key={x} d={`M${x} ${y - 30 * s} l${11 * s} ${17 * s} h${-5 * s} l${8 * s} ${13 * s} h${-28 * s} l${8 * s} ${-13 * s} h${-5 * s} Z`} fill={fill} />;

/** What each place is known by. The ground starts about 48 down. */
const LANDMARKS: Record<BiomeId, ReactNode> = {
  meadow: (
    <g>
      <path d="M71 40 V56 M24 46 V56" stroke="#5b4026" strokeWidth="4" />
      <circle cx="71" cy="33" r="13" fill="#3f7a35" />
      <circle cx="24" cy="42" r="8" fill="#4c8a3c" />
      <path d="M34 61 H60 M34 67 H60 M37 57 V71 M57 57 V71" stroke="#f4efe0" strokeWidth="2.5" />
    </g>
  ),
  forest: <g>{[fir(12, 58, 1.1, '#23492f'), fir(32, 54, 0.9, '#2d5a38'), fir(68, 54, 1, '#2d5a38'), fir(88, 60, 1.3, '#1d3f28'), fir(50, 66, 1.2, '#275233')]}</g>,
  swamp: (
    <g fill="none" strokeLinecap="round">
      <ellipse cx="42" cy="63" rx="30" ry="6" fill="#4d6058" />
      <path d="M74 60 V26 M74 42 L62 30 M74 36 L85 24 M66 34 V26" stroke="#4a3f33" strokeWidth="3.5" />
      <path d="M14 64 V46 M20 65 V50 M26 66 V47" stroke="#5d6b2c" strokeWidth="2" />
      <path d="M14 48 V43 M20 52 V47 M26 49 V44" stroke="#6b4526" strokeWidth="4" />
    </g>
  ),
  mountain: (
    <g>
      <path d="M-4 56 L28 12 L48 40 L66 20 L104 56 Z" fill="#7d8794" />
      <path d="M28 12 L18 26 L25 23 L30 28 L38 26 Z M66 20 L57 30 L65 29 L69 33 L77 30 Z" fill="#f4f8fc" />
    </g>
  ),
  snow: (
    <g>
      {[fir(18, 58, 1.1, '#5f7f86'), fir(80, 60, 1.3, '#5f7f86')]}
      <path d="M18 25 l8 12 l-8 -3 l-8 3 Z M80 21 l9 14 l-9 -4 l-9 4 Z" fill="#fff" />
      <circle cx="48" cy="61" r="8" fill="#fff" />
      <circle cx="48" cy="49" r="5.5" fill="#fff" />
      <path d="M48 50 L56 51" stroke="#e8802c" strokeWidth="2" />
    </g>
  ),
  desert: (
    <g fill="none" strokeLinecap="round" strokeLinejoin="round">
      <path d="M-4 52 L4 34 H26 L32 52 Z" fill="#b5653f" />
      <path d="M66 64 V26 M66 48 H54 V36 M66 42 H78 V32" stroke="#4c7a3f" strokeWidth="7" />
    </g>
  ),
};

/** What's in each sky: behind the place, and in front of it. */
const SKY: Record<SkyId, { behind?: ReactNode; front?: ReactNode }> = {
  day: { behind: <circle cx="50" cy="15" r="7" fill="#fff3b0" /> },
  sunset: { behind: <circle cx="50" cy="42" r="13" fill="#ffd27a" />, front: <rect width="100" height="75" fill="#c9502f" opacity="0.2" /> },
  night: {
    behind: (
      <g fill="#eef2ff">
        <path d="M54 6 A10 10 0 1 0 60 22 A8.5 8.5 0 0 1 54 6 Z" />
        {[[12, 10], [28, 20], [38, 7], [74, 9], [90, 18]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.4" />)}
      </g>
    ),
    front: <rect width="100" height="75" fill="#08122c" opacity="0.5" />,
  },
  rain: { front: <path d="M12 8 l-5 14 M32 14 l-5 14 M54 6 l-5 14 M76 12 l-5 14 M94 4 l-5 14 M20 36 l-5 14 M44 40 l-5 14 M66 34 l-5 14 M88 40 l-5 14" stroke="#e6f1fa" strokeWidth="2" strokeLinecap="round" /> },
  fog: { front: <path d="M-5 24 H70 M20 37 H105 M-5 50 H80 M30 63 H105" stroke="#eef2f3" strokeWidth="10" strokeLinecap="round" opacity="0.75" /> },
};

export function ScenePicture({ biome, sky }: { biome: BiomeId; sky: SkyId }) {
  const look = courseLook({ biome, sky });
  const id = `sky-${biome}-${sky}`;
  return (
    <svg className="gear" viewBox="0 0 100 75" preserveAspectRatio="xMidYMid slice" aria-hidden>
      <linearGradient id={id} x2="0" y2="1">
        <stop stopColor={look.zenith} />
        <stop offset="0.75" stopColor={look.haze} />
      </linearGradient>
      <rect width="100" height="75" fill={`url(#${id})`} />
      {SKY[sky].behind}
      <path d="M0 46 Q22 34 48 45 T100 40 V75 H0 Z" fill={look.farHills} />
      <path d="M0 54 Q30 46 58 52 T100 50 V75 H0 Z" fill={look.snow ? '#eaf1f8' : look.ground === 'sand' ? '#dcb478' : look.grass.tip} />
      {LANDMARKS[biome]}
      {SKY[sky].front}
    </svg>
  );
}

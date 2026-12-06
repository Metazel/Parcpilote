import type { JSX } from 'preact';

/**
 * The visited park's banner: its own sky and an emblem of the place.
 * Emblems are original drawings of what the place evokes (a fairy-tale castle, a Gaulish hut,
 * a lake under mountains...). They never reproduce a park's logo, mascot or characters,
 * which belong to their owners.
 */

interface Theme {
  /** Sky, top to bottom; text sits on the darker left part (contrast checked >= 4.5:1). */
  readonly sky: readonly [string, string];
  readonly emblem: () => JSX.Element;
}

const Stars = ({ points }: { points: ReadonlyArray<readonly [number, number, number]> }) => (
  <g class="em-twinkle" fill="#ffe27a">
    {points.map(([x, y, r], i) => (
      <circle key={i} cx={x} cy={y} r={r} style={{ animationDelay: `${(i % 4) * 0.35}s` }} />
    ))}
  </g>
);

const Sun = ({ x, y, r, color = '#ffc93c' }: { x: number; y: number; r: number; color?: string }) => (
  <g class="em-sun" style={{ transformOrigin: `${x}px ${y}px` }}>
    {Array.from({ length: 8 }, (_, i) => (
      <rect key={i} x={x - 1.5} y={y - r - 9} width="3" height="6" rx="1.5" fill={color} transform={`rotate(${i * 45} ${x} ${y})`} />
    ))}
    <circle cx={x} cy={y} r={r} fill={color} />
  </g>
);

const Castle = () => (
  <>
    <Stars points={[[22, 16, 1.6], [48, 30, 1.2], [70, 12, 1.8], [150, 20, 1.4], [138, 44, 1.1], [36, 52, 1]]} />
    <path d="M0 96V82q40-14 80-4t80-2v20z" fill="#3a1f6e" />
    <g class="em-float">
      <rect x="66" y="48" width="56" height="40" fill="#f5ecff" />
      <rect x="58" y="38" width="13" height="50" fill="#e6d6ff" />
      <rect x="117" y="38" width="13" height="50" fill="#e6d6ff" />
      <rect x="86" y="24" width="16" height="64" fill="#f5ecff" />
      <path d="M56 38l8.5-20 8.5 20zM115 38l8.5-20 8.5 20zM84 24l10-24 10 24z" fill="#e0358a" />
      <path d="M94 0v-6M64.5 18v-6M123.5 18v-6" stroke="#ffe27a" stroke-width="1.5" />
      <path d="M94 -6l7 2.5-7 2.5zM64.5 12l6 2-6 2zM123.5 12l6 2-6 2z" fill="#ffe27a" />
      <path d="M88 88v-14a6 6 0 0 1 12 0v14z" fill="#3a1f6e" />
      <rect x="62" y="50" width="5" height="7" rx="2.5" fill="#ffd166" />
      <rect x="121" y="50" width="5" height="7" rx="2.5" fill="#ffd166" />
      <rect x="91.5" y="36" width="5" height="7" rx="2.5" fill="#ffd166" />
    </g>
  </>
);

const Hut = () => (
  <>
    <Sun x={86} y={16} r={8} />
    <path d="M0 96V80q50-10 160-4v20z" fill="#3f7d20" />
    <circle cx="132" cy="52" r="20" fill="#2e6b1c" />
    <circle cx="120" cy="60" r="14" fill="#3f8a25" />
    <rect x="128" y="64" width="7" height="22" fill="#6b4423" />
    <rect x="62" y="58" width="46" height="26" rx="4" fill="#d9a066" />
    <path d="M54 60q31-40 62 0z" fill="#e8c35a" />
    <path d="M60 58q25-30 50 0" fill="none" stroke="#c99a2e" stroke-width="2" />
    <path d="M79 84v-14a6 6 0 0 1 12 0v14z" fill="#6b4423" />
    <g class="em-float" fill="#ffffff" opacity="0.85">
      <circle cx="104" cy="34" r="3.5" />
      <circle cx="110" cy="26" r="4.5" />
      <circle cx="118" cy="18" r="5.5" />
    </g>
  </>
);

const Balloon = () => (
  <>
    <path d="M0 96V84q80-12 160 0v12z" fill="#1e4f9c" />
    <path d="M8 84q30-60 60-30t60-34 32 20" fill="none" stroke="#ffffff" stroke-width="3" opacity="0.9" />
    <g class="em-float">
      <path d="M112 50c-14-4-20-16-20-26a20 20 0 0 1 40 0c0 10-6 22-20 26z" fill="#ff4d6d" />
      <path d="M112 50c-6-6-8-16-8-26s4-20 8-20 8 10 8 20-2 20-8 26z" fill="#ffd23f" />
      <path d="M106 52h12l-2 8h-8z" fill="#8a4b00" />
      <path d="M107 50l1 2M117 50l-1 2" stroke="#8a4b00" />
    </g>
    <Stars points={[[30, 20, 1.4], [60, 10, 1.2], [148, 14, 1.4]]} />
  </>
);

const Crystal = () => (
  <>
    <ellipse cx="104" cy="44" rx="48" ry="12" fill="none" stroke="#7fe3ff" stroke-width="1.5" opacity="0.7" />
    <circle class="em-float" cx="148" cy="38" r="4" fill="#ffe27a" />
    <path d="M0 96V86h160v10z" fill="#123a52" />
    <path d="M76 86l14-60 22 12-8 48z" fill="#6fd3f5" />
    <path d="M90 26l22 12 20-18-12 66h-16z" fill="#a8ecff" />
    <path d="M112 38l20-18" stroke="#ffffff" stroke-width="1.5" />
    <circle cx="58" cy="70" r="16" fill="#e0f7ff" />
    <path d="M42 70h32M58 54v32" stroke="#6fd3f5" stroke-width="1.5" />
    <Stars points={[[20, 18, 1.4], [40, 36, 1], [150, 64, 1.2]]} />
  </>
);

const Forest = () => (
  <>
    <Sun x={40} y={26} r={11} />
    <path d="M0 96V78q70-12 160 0v18z" fill="#2f6b2a" />
    {(
      [
        [96, 30, 22],
        [122, 22, 28],
        [146, 36, 18],
      ] as const
    ).map(([x, y, h], i) => (
      <g key={i} class={i === 1 ? 'em-float' : undefined}>
        <path d={`M${x} ${y}l${-h * 0.6} ${h}h${h * 1.2}z`} fill="#3f8a3a" />
        <path d={`M${x} ${y + h * 0.6}l${-h * 0.75} ${h}h${h * 1.5}z`} fill="#2f7a2c" />
        <rect x={x - 3} y={y + h * 1.6} width="6" height="10" fill="#6b4423" />
      </g>
    ))}
    <g fill="#7b3fa0">
      <circle cx="60" cy="80" r="3.5" />
      <circle cx="66" cy="80" r="3.5" />
      <circle cx="63" cy="85" r="3.5" />
    </g>
  </>
);

const Loop = () => (
  <>
    <path d="M0 96V86h160v10z" fill="#4a1166" />
    <path d="M40 84h14c16 0 20-60 46-60s28 36 12 40-26-30 0-42 40 20 48 62" fill="none" stroke="#ffd23f" stroke-width="4" stroke-linecap="round" />
    <path d="M62 84V62M140 84V60" stroke="#ffd23f" stroke-width="2" />
    <g class="em-float">
      <path d="M128 8l-10 18h8l-6 16 16-22h-8l6-12z" fill="#ffffff" />
    </g>
    <Stars points={[[24, 20, 1.6], [54, 12, 1.2], [80, 40, 1]]} />
  </>
);

const Lake = () => (
  <>
    <Sun x={146} y={16} r={8} color="#ffe27a" />
    <path d="M40 70l30-44 22 30 18-20 34 34z" fill="#e8f1ff" />
    <path d="M70 26l10 14-6 4-4-6-4 4-6-4z" fill="#ffffff" />
    <path d="M0 96V70h160v26z" fill="#1d6fb8" />
    <g class="em-float">
      <path d="M112 74V50l14 20z" fill="#ffffff" />
      <path d="M104 76h28l-4 6h-20z" fill="#ff6b4a" />
    </g>
    <path d="M10 84q8-4 16 0t16 0M60 90q8-4 16 0t16 0" fill="none" stroke="#9fd0ff" stroke-width="2" />
  </>
);

const Wheel = () => (
  <>
    <Sun x={64} y={16} r={8} color="#ffdf6b" />
    <path d="M0 96V86h160v10z" fill="#7a2e0e" />
    <g class="em-spin" style={{ transformOrigin: '110px 46px' }}>
      <circle cx="110" cy="46" r="32" fill="none" stroke="#ffffff" stroke-width="3" />
      {Array.from({ length: 8 }, (_, i) => (
        <g key={i} transform={`rotate(${i * 45} 110 46)`}>
          <path d="M110 46V14" stroke="#ffffff" stroke-width="1.5" />
          <circle cx="110" cy="14" r="4.5" fill={['#ff4d6d', '#ffd23f', '#3ad1c4', '#a78bfa'][i % 4]} />
        </g>
      ))}
    </g>
    <path d="M110 46l-16 40M110 46l16 40" stroke="#ffffff" stroke-width="3" />
  </>
);

const Seaside = () => (
  <>
    <Sun x={48} y={40} r={14} color="#ffd23f" />
    <path d="M0 96V66h160v30z" fill="#0b6fa4" />
    <path d="M0 72q10-5 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0" fill="none" stroke="#bfe8ff" stroke-width="2" />
    <rect x="120" y="30" width="12" height="40" fill="#ffffff" />
    <rect x="120" y="42" width="12" height="7" fill="#e0358a" />
    <rect x="120" y="58" width="12" height="7" fill="#e0358a" />
    <path d="M116 30h20l-4-10h-12z" fill="#b0123c" />
    <g class="em-float">
      <path d="M88 70q-2-22 6-34" fill="none" stroke="#6b4423" stroke-width="4" />
      <path d="M94 36q-14-6-22 4M94 36q10-12 22-6M94 36q-4-14-16-14M94 36q12 0 16 12" fill="none" stroke="#2f9e44" stroke-width="5" stroke-linecap="round" />
    </g>
  </>
);

const Keep = () => (
  <>
    <Stars points={[[18, 16, 1.4], [44, 28, 1.1], [150, 14, 1.6], [132, 34, 1]]} />
    <path d="M0 96V80q60-14 160-2v18z" fill="#2c1d4a" />
    <path d="M86 88V30h36v58z" fill="#c9b99b" />
    <path d="M82 30h44v-8h-6v4h-6v-4h-6v4h-6v-4h-6v4h-6v-4h-8z" fill="#b5a382" />
    <path d="M98 88V74a6 6 0 0 1 12 0v14z" fill="#2c1d4a" />
    <rect x="101" y="44" width="6" height="10" rx="3" fill="#ffd166" />
    <path d="M104 22V2" stroke="#e8dcc0" stroke-width="2" />
    <path class="em-wave" d="M104 2h20l-5 5 5 5h-20z" fill="#d62f4f" style={{ transformOrigin: '104px 7px' }} />
    <circle cx="44" cy="70" r="14" fill="#3c6e2a" />
    <rect x="42" y="78" width="5" height="10" fill="#5a3a1c" />
  </>
);

const Bubble = () => (
  <>
    <Sun x={136} y={20} r={10} color="#ffe27a" />
    <path d="M0 96V72h160v24z" fill="#6c4fa8" />
    {[78, 84, 90].map((y, i) => (
      <path key={i} d={`M0 ${y}h160`} stroke="#b9a6ff" stroke-width="3" stroke-dasharray="6 5" opacity="0.8" />
    ))}
    <g class="em-float">
      <path d="M78 14h50a10 10 0 0 1 10 10v20a10 10 0 0 1-10 10h-30l-12 10 2-10h-10a10 10 0 0 1-10-10V24a10 10 0 0 1 10-10z" fill="#ffffff" />
      <path d="M103 22v16" stroke="#e0358a" stroke-width="5" stroke-linecap="round" />
      <circle cx="103" cy="46" r="3" fill="#e0358a" />
    </g>
    <Stars points={[[24, 22, 1.6], [50, 12, 1.2], [36, 44, 1]]} />
  </>
);

const THEMES: Record<string, Theme> = {
  dlp: { sky: ['#24124d', '#5b2b8c'], emblem: Castle },
  asterix: { sky: ['#14507a', '#3a8fc2'], emblem: Hut },
  europapark: { sky: ['#0f3c7a', '#3d78c9'], emblem: Balloon },
  futuroscope: { sky: ['#0b2a42', '#1f5f86'], emblem: Crystal },
  nigloland: { sky: ['#1d4a3a', '#3f8a6a'], emblem: Forest },
  'walibi-ra': { sky: ['#4a0f6b', '#a3247f'], emblem: Loop },
  'walibi-be': { sky: ['#4a0f6b', '#a3247f'], emblem: Loop },
  'walibi-nl': { sky: ['#4a0f6b', '#a3247f'], emblem: Loop },
  gardaland: { sky: ['#0e4a86', '#4a92d6'], emblem: Lake },
  mirabilandia: { sky: ['#7a1f2b', '#d9632e'], emblem: Wheel },
  portaventura: { sky: ['#0a4f7d', '#2f8fc4'], emblem: Seaside },
  puydufou: { sky: ['#2a1648', '#7a3d5c'], emblem: Keep },
  spirou: { sky: ['#3f2a7a', '#8a63c9'], emblem: Bubble },
};

export function themeOf(destId: string): Theme {
  return THEMES[destId] ?? THEMES.dlp!;
}

export function ParkBanner({ destId, name, place, children }: { destId: string; name: string; place: string; children?: preact.ComponentChildren }) {
  const theme = themeOf(destId);
  const Emblem = theme.emblem;
  return (
    <div class="park-banner" style={{ '--sky-1': theme.sky[0], '--sky-2': theme.sky[1] }}>
      <svg class="park-emblem" viewBox="0 -8 160 104" aria-hidden="true" focusable="false" preserveAspectRatio="xMaxYMax meet">
        <Emblem />
      </svg>
      <div class="park-banner-text">
        <p class="park-name">{name}</p>
        <p class="park-place">{place}</p>
        {children}
      </div>
    </div>
  );
}

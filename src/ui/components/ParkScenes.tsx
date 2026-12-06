import type { JSX } from 'preact';

/**
 * Illustrated scenes of the parks (320 × 160), drawn for ParcPilote.
 * They evoke each place (a princess castle, a Gaulish village crossed by a wooden coaster,
 * a lake under the Alps...) without reproducing any logo, mascot, character or the exact
 * look of a ride or building: those belong to the parks and their artists.
 *
 * Every moving part is an SVG animation with begin="indefinite": nothing moves until the
 * banner starts them (on arrival, unless the device asks for less motion, or when the visitor
 * presses « Rejouer »). All of them end within five seconds (WCAG 2.2.2).
 */

type Pt = readonly [number, number];

/** A smooth curve through points (Catmull-Rom as cubic Béziers). */
function smooth(pts: readonly Pt[]): string {
  let d = `M${pts[0]![0]} ${pts[0]![1]}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)]!;
    const p1 = pts[i]!;
    const p2 = pts[i + 1]!;
    const p3 = pts[Math.min(pts.length - 1, i + 2)]!;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0]!.toFixed(1)} ${c1[1]!.toFixed(1)} ${c2[0]!.toFixed(1)} ${c2[1]!.toFixed(1)} ${p2[0]} ${p2[1]}`;
  }
  return d;
}

const once = { begin: 'indefinite', fill: 'freeze' } as const;

/** Twinkling stars: three short blinks, staggered. */
function Stars({ pts, color = '#fff3b0' }: { pts: ReadonlyArray<readonly [number, number, number]>; color?: string }) {
  return (
    <g fill={color}>
      {pts.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r}>
          <animate attributeName="opacity" values={i % 2 ? '1;0.2;1;0.3;1' : '1;1;0.25;1;1'} dur="2.4s" {...once} />
        </circle>
      ))}
    </g>
  );
}

/** A sun whose rays turn a quarter, once. */
function Sun({ x, y, r, color = '#ffd23f' }: { x: number; y: number; r: number; color?: string }) {
  return (
    <g>
      <g>
        {Array.from({ length: 12 }, (_, i) => (
          <rect key={i} x={x - 1.2} y={y - r - 8} width="2.4" height="5" rx="1.2" fill={color} transform={`rotate(${i * 30} ${x} ${y})`} />
        ))}
        <animateTransform attributeName="transform" type="rotate" from={`0 ${x} ${y}`} to={`90 ${x} ${y}`} dur="4s" {...once} />
      </g>
      <circle cx={x} cy={y} r={r + 3} fill={color} opacity="0.25" />
      <circle cx={x} cy={y} r={r} fill={color} />
    </g>
  );
}

/** A firework that bursts once, after a delay (share of a 4 s timeline). */
function Firework({ x, y, color, at }: { x: number; y: number; color: string; at: number }) {
  const v = `0;0;1;1`;
  const k = `0;${at};${Math.min(at + 0.15, 0.95)};1`;
  return (
    <g transform={`translate(${x} ${y})`} opacity="0">
      <g stroke={color} stroke-width="1.6" stroke-linecap="round">
        {Array.from({ length: 12 }, (_, i) => (
          <path key={i} d="M0 -4V-13" transform={`rotate(${i * 30})`} />
        ))}
      </g>
      <circle r="2" fill="#ffffff" />
      <animate attributeName="opacity" values="0;0;1;0" keyTimes={`0;${at};${Math.min(at + 0.1, 0.9)};1`} dur="4s" {...once} />
      <animateTransform attributeName="transform" type="scale" additive="sum" values={v.replace(/1/g, '1.15')} keyTimes={k} dur="4s" {...once} />
    </g>
  );
}

/** A smoke plume that rises and fades. */
function Smoke({ x, y }: { x: number; y: number }) {
  return (
    <g fill="#ffffff" opacity="0.7">
      {[0, 1, 2].map((i) => (
        <circle key={i} cx={x + i * 3} cy={y - i * 7} r={2.5 + i}>
          <animate attributeName="cy" values={`${y - i * 7};${y - i * 7 - 14}`} dur="3s" {...once} />
          <animate attributeName="opacity" values="0.8;0" dur="3s" {...once} />
        </circle>
      ))}
    </g>
  );
}

/** A flag that waves a few times. */
function Flag({ x, y, color, h = 9 }: { x: number; y: number; color: string; h?: number }) {
  return (
    <g>
      <path d={`M${x} ${y}V${y - h}`} stroke="#f7e7a6" stroke-width="1" />
      <path d={`M${x} ${y - h}h8l-2.5 2.5 2.5 2.5h-8z`} fill={color}>
        <animateTransform attributeName="transform" type="skewY" values="0;-12;6;-8;0" dur="2.4s" additive="sum" {...once} />
      </path>
    </g>
  );
}

interface CoasterProps {
  readonly id: string;
  readonly pts: readonly Pt[];
  readonly ground: number;
  readonly track: string;
  readonly support: string;
  /** Wooden lattice (cross-braces) or steel columns. */
  readonly wood?: boolean;
  readonly car: string;
  readonly dur?: string;
}

/** A roller coaster: supports, track and a train that rides it once. */
function Coaster({ id, pts, ground, track, support, wood = false, car, dur = '4s' }: CoasterProps) {
  const d = smooth(pts);
  return (
    <g>
      <g stroke={support} stroke-width={wood ? 1.2 : 2}>
        {pts.map(([x, y], i) => (y < ground - 4 ? <path key={`s${i}`} d={`M${x} ${y + 2}V${ground}`} /> : null))}
        {wood &&
          pts.slice(1).map(([x, y], i) => {
            const [px, py] = pts[i]!;
            if (y >= ground - 6 || py >= ground - 6) return null;
            const top = Math.max(y, py) + 4;
            return <path key={`b${i}`} d={`M${px} ${top}L${x} ${ground}M${x} ${top}L${px} ${ground}`} opacity="0.7" />;
          })}
      </g>
      <path id={id} d={d} fill="none" stroke={track} stroke-width="3.2" stroke-linecap="round" />
      <path d={d} fill="none" stroke="#ffffff" stroke-width="0.8" opacity="0.5" />
      {/* Hidden until it rides: a still scene shows no stray car in a corner. */}
      <g opacity="0">
        <animate attributeName="opacity" values="1;1" dur="0.1s" {...once} />
        <rect x="-11" y="-4.5" width="22" height="6" rx="2.5" fill={car} />
        <circle cx="-6" cy="-6" r="2" fill="#ffe0bd" />
        <circle cx="0" cy="-6" r="2" fill="#ffe0bd" />
        <circle cx="6" cy="-6" r="2" fill="#ffe0bd" />
        <animateMotion dur={dur} rotate="auto" calcMode="spline" keyPoints="0;1" keyTimes="0;1" keySplines="0.4 0 0.6 1" {...once}>
          <mpath href={`#${id}`} />
        </animateMotion>
      </g>
    </g>
  );
}

function Sky({ id, stops }: { id: string; stops: readonly string[] }) {
  return (
    <>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          {stops.map((c, i) => (
            <stop key={i} offset={i / (stops.length - 1)} stop-color={c} />
          ))}
        </linearGradient>
      </defs>
      <rect width="320" height="160" fill={`url(#${id})`} />
    </>
  );
}

/** Pointed roof with a gold finial. */
function Spire({ x, y, w, h, color }: { x: number; y: number; w: number; h: number; color: string }) {
  return (
    <g>
      <path d={`M${x - w / 2 - 1.5} ${y}L${x} ${y - h}L${x + w / 2 + 1.5} ${y}z`} fill={color} />
      <path d={`M${x} ${y - h}L${x + w / 2 + 1.5} ${y}H${x}z`} fill="#000000" opacity="0.12" />
      <circle cx={x} cy={y - h} r="1.4" fill="#ffd76a" />
    </g>
  );
}

function Tower({ x, y, w, h, roof, wall = '#f3e8ff', rh }: { x: number; y: number; w: number; h: number; roof: string; wall?: string; rh: number }) {
  return (
    <g>
      <rect x={x - w / 2} y={y} width={w} height={h} fill={wall} />
      <rect x={x + w / 6} y={y} width={w / 3} height={h} fill="#000000" opacity="0.06" />
      <path d={`M${x - 1.6} ${y + 10}v-3a1.6 1.6 0 0 1 3.2 0v3z`} fill="#ffcf5c" />
      <Spire x={x} y={y} w={w} h={rh} color={roof} />
    </g>
  );
}

/* ---- the scenes ------------------------------------------------------------- */

function Castle() {
  const roof = '#5b6ee8';
  const roof2 = '#e2559e';
  return (
    <>
      <Sky id="sky-dlp" stops={['#170b3b', '#3b1f78', '#8a4fb0', '#f0a6c8']} />
      <Stars pts={[[18, 14, 1.2], [40, 30, 0.9], [64, 10, 1.4], [96, 24, 1], [132, 8, 1.2], [300, 14, 1.3], [312, 40, 0.9], [150, 36, 0.8]]} />
      <Firework x={140} y={30} color="#ffd76a" at={0.2} />
      <Firework x={300} y={26} color="#ff8ad1" at={0.45} />
      <Firework x={104} y={50} color="#8be9ff" at={0.65} />
      <path d="M0 160V126q60-14 120-6t110-10 90 4v46z" fill="#2a1760" />
      <g>
        {/* Back wall and towers */}
        <rect x="170" y="98" width="128" height="40" fill="#e9dcff" />
        <path d="M170 98h128v-4h-6v2h-6v-2h-6v2h-6v-2h-6v2h-6v-2h-6v2h-6v-2h-6v2h-6v-2h-6v2h-6v-2h-6v2h-6v-2h-6v2h-6v-2h-6v2h-6v-2h-6v2h-6v-2h-6v2h-4z" fill="#d9c7fb" />
        <Tower x={172} y={84} w={14} h={54} roof={roof} rh={22} />
        <Tower x={296} y={84} w={14} h={54} roof={roof} rh={22} />
        <Tower x={196} y={66} w={16} h={72} roof={roof2} rh={30} />
        <Tower x={272} y={66} w={16} h={72} roof={roof2} rh={30} />
        <Tower x={214} y={52} w={10} h={30} roof={roof} rh={18} />
        <Tower x={254} y={52} w={10} h={30} roof={roof} rh={18} />
        {/* Keep */}
        <rect x="220" y="44" width="28" height="94" fill="#f6eeff" />
        <rect x="234" y="44" width="14" height="94" fill="#000000" opacity="0.05" />
        <Spire x={234} y={44} w={28} h={40} color={roof2} />
        <Tower x={224} y={40} w={6} h={8} roof={roof} rh={10} />
        <Tower x={244} y={40} w={6} h={8} roof={roof} rh={10} />
        <circle cx="234" cy="62" r="5" fill="#ffcf5c" />
        <circle cx="234" cy="62" r="3.2" fill="#e2559e" />
        <path d="M230 78v-5a4 4 0 0 1 8 0v5zM226 96v-4a2.5 2.5 0 0 1 5 0v4zM237 96v-4a2.5 2.5 0 0 1 5 0v4z" fill="#ffcf5c" />
        {/* Gate and drawbridge */}
        <path d="M226 138v-16a8 8 0 0 1 16 0v16z" fill="#2a1760" />
        <path d="M224 138h20l4 8h-28z" fill="#a07a52" />
        <Flag x={234} y={4} color="#ffd76a" h={8} />
        <Flag x={196} y={36} color="#8be9ff" />
        <Flag x={272} y={36} color="#8be9ff" />
      </g>
      {/* Moat with shimmer, round bushes */}
      <path d="M150 146h170v14H150z" fill="#4a7bd8" />
      <path d="M160 151h20M200 154h26M250 150h18M286 155h20" stroke="#bcd6ff" stroke-width="1.4" stroke-linecap="round">
        <animate attributeName="stroke-dashoffset" values="0;-30" dur="3s" {...once} />
      </path>
      <g fill="#2f8f5b">
        <circle cx="160" cy="140" r="7" />
        <circle cx="306" cy="140" r="7" />
        <circle cx="150" cy="144" r="5" />
      </g>
    </>
  );
}

function Hut({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <rect x="-14" y="-12" width="28" height="16" rx="3" fill="#d8a86c" />
      <path d="M-14 -4h28" stroke="#b9854a" stroke-width="1" />
      <path d="M-19 -10q19-30 38 0z" fill="#e9c35e" />
      <path d="M-15 -12q15-22 30 0M-10 -14q10-14 20 0" fill="none" stroke="#caa03a" stroke-width="1" />
      <path d="M-4 4v-8a4 4 0 0 1 8 0v8z" fill="#6b4423" />
    </g>
  );
}

function GaulishVillage() {
  return (
    <>
      <Sky id="sky-ast" stops={['#2f7fc1', '#7cc2ec', '#d8f1ff']} />
      <Sun x={238} y={16} r={7} />
      <path d="M0 160V110q50-18 110-8t110-12 100 6v64z" fill="#4f9a3a" />
      <path d="M0 120q40-12 90-4t90-10 140 4v50H0z" fill="#3f8a2e" opacity="0.7" />
      {/* A hut behind the ride, the others in front: the wooden coaster runs through the village. */}
      <Hut x={250} y={128} s={0.8} />
      <Coaster
        id="track-ast"
        wood
        pts={[[90, 132], [136, 122], [172, 34], [192, 22], [214, 66], [234, 122], [256, 108], [276, 58], [298, 62], [316, 112], [340, 120]]}
        ground={140}
        track="#7a4a1e"
        support="#a8743f"
        car="#d6342f"
        dur="4.6s"
      />
      {/* Palisade */}
      <g fill="#9b6a35">
        {Array.from({ length: 24 }, (_, i) => (
          <path key={i} d={`M${130 + i * 8} 160v-14l4-6 4 6v14z`} fill={i % 2 ? '#9b6a35' : '#8a5c2c'} />
        ))}
      </g>
      <g>
        <circle cx="150" cy="118" r="13" fill="#2f7a2a" />
        <circle cx="140" cy="124" r="9" fill="#3a8f33" />
        <rect x="147" y="126" width="5" height="14" fill="#6b4423" />
      </g>
      <Hut x={184} y={142} s={1.15} />
      <Hut x={232} y={144} s={0.95} />
      <Hut x={290} y={143} s={1.2} />
      <Smoke x={182} y={116} />
      <Smoke x={292} y={115} />
    </>
  );
}

function HalfTimbered({ x, w, h, roof }: { x: number; w: number; h: number; roof: string }) {
  const y = 160 - h;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="#fbf4e6" />
      <path d={`M${x} ${y + h / 3}h${w}M${x} ${y + (2 * h) / 3}h${w}M${x + w / 2} ${y}v${h}M${x} ${y}l${w / 2} ${h / 3}M${x + w} ${y}l${-w / 2} ${h / 3}`} stroke="#6b4423" stroke-width="1.6" />
      <path d={`M${x - 3} ${y}L${x + w / 2} ${y - w * 0.7}L${x + w + 3} ${y}z`} fill={roof} />
      <rect x={x + 3} y={y + h / 3 + 3} width="4" height="5" fill="#5aa9e6" />
      <rect x={x + w - 7} y={y + h / 3 + 3} width="4" height="5" fill="#5aa9e6" />
    </g>
  );
}

function EuropeanTown() {
  return (
    <>
      <Sky id="sky-ep" stops={['#1e5fb5', '#66a6e6', '#cfe6ff']} />
      <g>
        <ellipse cx="296" cy="64" rx="11" ry="13" fill="#ff5d73" />
        <path d="M296 51c-4 3-5 9-5 13s1 10 5 13c4-3 5-9 5-13s-1-10-5-13z" fill="#ffd23f" />
        <path d="M290 76l2 6h8l2-6" stroke="#8a4b00" fill="none" />
        <rect x="292" y="82" width="8" height="5" fill="#8a4b00" />
        <animateTransform attributeName="transform" type="translate" values="0 6;0 -4;0 0" dur="4s" {...once} />
      </g>
      <Coaster
        id="track-ep"
        pts={[[100, 142], [140, 136], [190, 16], [210, 12], [236, 120], [256, 96], [272, 74], [292, 112], [330, 118]]}
        ground={150}
        track="#e7eef8"
        support="#3a63b8"
        car="#ffbf1f"
        dur="4s"
      />
      <HalfTimbered x={148} w={26} h={38} roof="#9c3d2b" />
      <HalfTimbered x={182} w={30} h={36} roof="#c8462b" />
      <HalfTimbered x={218} w={24} h={44} roof="#4f6b2a" />
      <HalfTimbered x={250} w={32} h={32} roof="#9c3d2b" />
      <HalfTimbered x={288} w={28} h={40} roof="#c8462b" />
      <g fill="#2f7a3a">
        <circle cx="178" cy="150" r="8" />
      </g>
    </>
  );
}

function FuturePark() {
  return (
    <>
      <Sky id="sky-fu" stops={['#06121f', '#0f3554', '#2d7aa6', '#9fe3ff']} />
      <Stars pts={[[20, 14, 1], [52, 26, 0.8], [110, 10, 1.2], [300, 12, 1], [260, 30, 0.8]]} color="#c9f3ff" />
      <defs>
        <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#e6fbff" />
          <stop offset="1" stop-color="#3fb4e0" />
        </linearGradient>
        <radialGradient id="ball" cx="0.35" cy="0.35" r="0.7">
          <stop offset="0" stop-color="#ffffff" />
          <stop offset="1" stop-color="#5fc8ee" />
        </radialGradient>
      </defs>
      {/* Light beams */}
      <g fill="#bff3ff" opacity="0">
        <path d="M206 140L176 0h14z" />
        <path d="M270 140L300 0h-14z" />
        <animate attributeName="opacity" values="0;0.35;0.1;0.35;0" dur="4s" {...once} />
      </g>
      <path d="M0 160v-20h320v20z" fill="#0b2a42" />
      <path d="M180 140l18-80 30 16-10 64z" fill="url(#glass)" />
      <path d="M198 60l30 16 26-30-14 94h-22" fill="#c8f4ff" />
      <path d="M228 76l26-30" stroke="#ffffff" stroke-width="1.4" />
      <path d="M254 140l10-60 36 20-6 40z" fill="url(#glass)" opacity="0.9" />
      <circle cx="168" cy="116" r="20" fill="url(#ball)" />
      <path d="M148 116h40M168 96v40M153 104q15 7 30 0M153 128q15-7 30 0" stroke="#3fb4e0" stroke-width="1" fill="none" />
      <ellipse cx="168" cy="116" rx="34" ry="9" fill="none" stroke="#9fe3ff" stroke-width="1" opacity="0.7" />
      <path id="orbit-fu-path" d="M202 116a34 9 0 1 1-68 0a34 9 0 1 1 68 0" fill="none" />
      <circle r="3.5" fill="#ffe27a" opacity="0">
        <animate attributeName="opacity" values="1;1" dur="0.1s" {...once} />
        <animateMotion dur="3s" {...once}>
          <mpath href="#orbit-fu-path" />
        </animateMotion>
      </circle>
      <path d="M0 150h320" stroke="#3fb4e0" stroke-width="1" opacity="0.5" />
      <g fill="#7fe3ff" opacity="0.6">
        <rect x="190" y="146" width="40" height="2" />
        <rect x="256" y="146" width="36" height="2" />
      </g>
    </>
  );
}

function ForestPark() {
  const tree = (x: number, h: number, c: string) => (
    <g key={`${x}`}>
      <path d={`M${x} ${150 - h}l${-h * 0.35} ${h * 0.6}h${h * 0.7}z`} fill={c} />
      <path d={`M${x} ${150 - h * 0.65}l${-h * 0.45} ${h * 0.65}h${h * 0.9}z`} fill={c} />
      <rect x={x - 2} y={150} width="4" height="6" fill="#5a3a1c" />
    </g>
  );
  return (
    <>
      <Sky id="sky-ni" stops={['#3c8fd0', '#9fd4f0', '#f3f9e0']} />
      <Sun x={36} y={26} r={9} />
      <path d="M0 160v-26q80-16 160-4t160-6v36z" fill="#5a9a3a" />
      {/* Vineyard rows */}
      <g stroke="#3f7a2a" stroke-width="2.4" stroke-dasharray="3 3">
        {[136, 142, 148, 154].map((y) => (
          <path key={y} d={`M0 ${y}q60-6 130 0`} fill="none" />
        ))}
      </g>
      {/* Drop tower: the ring climbs, then falls */}
      <rect x="214" y="10" width="6" height="140" fill="#d8dde6" />
      <rect x="213" y="6" width="8" height="6" rx="2" fill="#e0358a" />
      <g>
        <rect x="206" y="128" width="22" height="9" rx="3" fill="#ffbf1f" />
        <animateTransform attributeName="transform" type="translate" values="0 0;0 -110;0 -110;0 0" keyTimes="0;0.5;0.62;0.75" dur="4s" calcMode="spline" keySplines="0.4 0 0.6 1;0 0 1 1;0.7 0 1 0.6" {...once} />
      </g>
      {tree(150, 54, '#2e6b2a')}
      {tree(176, 66, '#357a30')}
      {tree(252, 60, '#2e6b2a')}
      {tree(280, 74, '#357a30')}
      {tree(306, 56, '#2a5e26')}
      {/* Little train */}
      <path id="rail-ni" d="M-30 152H350" fill="none" />
      <g opacity="0">
        <animate attributeName="opacity" values="1;1" dur="0.1s" {...once} />
        <rect x="-14" y="-8" width="16" height="9" rx="2" fill="#c8462b" />
        <rect x="4" y="-6" width="12" height="7" rx="2" fill="#ffbf1f" />
        <rect x="18" y="-6" width="12" height="7" rx="2" fill="#5aa9e6" />
        <animateMotion dur="4.5s" {...once}>
          <mpath href="#rail-ni" />
        </animateMotion>
      </g>
    </>
  );
}

function Tent({ x, w, h, a, b }: { x: number; w: number; h: number; a: string; b: string }) {
  const y = 160 - h;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill={a} />
      {Array.from({ length: Math.floor(w / 8) }, (_, i) => (
        <rect key={i} x={x + i * 8 + 4} y={y} width="4" height={h} fill={b} />
      ))}
      <path d={`M${x - 3} ${y}L${x + w / 2} ${y - h * 0.8}L${x + w + 3} ${y}z`} fill={b} />
      <circle cx={x + w / 2} cy={y - h * 0.8} r="2" fill="#ffd23f" />
    </g>
  );
}

function LoopPark() {
  return (
    <>
      <Sky id="sky-wa" stops={['#3a0a5c', '#8a1f86', '#ff6fa8']} />
      <Stars pts={[[20, 16, 1.4], [70, 10, 1], [300, 18, 1.4], [250, 8, 1]]} />
      <Firework x={286} y={30} color="#ffd23f" at={0.55} />
      <Coaster
        id="track-wa"
        pts={[[-10, 132], [40, 130], [90, 60], [120, 30], [150, 70], [176, 110], [214, 100], [236, 64], [218, 34], [192, 48], [204, 88], [244, 118], [290, 96], [330, 70]]}
        ground={146}
        track="#ffd23f"
        support="#ff9ed0"
        car="#3ad1c4"
        dur="4.5s"
      />
      <Tent x={136} w={32} h={24} a="#ffffff" b="#e0358a" />
      <Tent x={262} w={40} h={30} a="#ffffff" b="#5b3cc4" />
      <path d="M0 160v-12h320v12z" fill="#2a0a45" />
    </>
  );
}

function LakePark() {
  return (
    <>
      <Sky id="sky-ga" stops={['#2a6fc0', '#86c1ee', '#e6f4ff']} />
      <Sun x={258} y={18} r={7} color="#ffe27a" />
      <path d="M90 110l40-70 24 34 22-26 44 62z" fill="#8aa1c8" />
      <path d="M130 40l12 20-7 4-5-7-5 6-6-5z M176 48l10 14-8 3-3-5-4 4z" fill="#ffffff" />
      <path d="M180 110l46-56 30 30 22-18 42 44z" fill="#6f87b3" />
      <path d="M226 54l12 15-6 3-6-6-4 5-6-4z" fill="#ffffff" />
      <Coaster
        id="track-ga"
        pts={[[110, 106], [140, 102], [164, 50], [180, 42], [198, 80], [214, 104], [240, 100]]}
        ground={112}
        track="#e0358a"
        support="#f2c6dc"
        car="#ffbf1f"
        dur="3.2s"
      />
      <path d="M0 160v-50h320v50z" fill="#1f6fb8" />
      <path d="M0 110h320" stroke="#9fd0ff" stroke-width="1.4" />
      {/* Cypress trees */}
      <g fill="#2a5e30">
        <path d="M18 112c-5-12-4-30 2-40 6 10 7 28 2 40z" />
        <path d="M30 112c-4-10-3-24 2-32 5 8 6 22 2 32z" />
        <path d="M300 112c-5-12-4-28 2-38 6 10 7 26 2 38z" />
      </g>
      <g>
        <path d="M230 142V116l16 22z" fill="#ffffff" />
        <path d="M228 140l-4 0V122z" fill="#ffd9c7" />
        <path d="M220 144h32l-5 7h-22z" fill="#ff6b4a" />
        <animateTransform attributeName="transform" type="translate" values="40 0;0 0" dur="4s" calcMode="spline" keyTimes="0;1" keySplines="0.3 0 0.3 1" {...once} />
      </g>
      <path d="M40 132q8-4 16 0t16 0M120 146q8-4 16 0t16 0M280 136q8-4 16 0" fill="none" stroke="#9fd0ff" stroke-width="1.6" />
    </>
  );
}

function WheelPark() {
  const colors = ['#ff4d6d', '#ffd23f', '#3ad1c4', '#a78bfa'];
  return (
    <>
      <Sky id="sky-mi" stops={['#3b1257', '#c2385a', '#ff9a4a', '#ffd98a']} />
      <Sun x={60} y={96} r={16} color="#ffe27a" />
      <path d="M0 160v-34h320v34z" fill="#2f6fa8" />
      <path d="M0 126h320" stroke="#ffd98a" stroke-width="1.2" opacity="0.8" />
      <path d="M0 146h320v14H0z" fill="#f2d39a" />
      {/* Ferris wheel */}
      <g>
        <circle cx="210" cy="72" r="46" fill="none" stroke="#ffffff" stroke-width="3" />
        <circle cx="210" cy="72" r="38" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.6" />
        {Array.from({ length: 12 }, (_, i) => (
          <g key={i} transform={`rotate(${i * 30} 210 72)`}>
            <path d="M210 72V26" stroke="#ffffff" stroke-width="1.2" />
            <rect x="205" y="20" width="10" height="9" rx="3" fill={colors[i % 4]} />
          </g>
        ))}
        <circle cx="210" cy="72" r="5" fill="#ffd23f" />
        <animateTransform attributeName="transform" type="rotate" from="0 210 72" to="120 210 72" dur="4.5s" calcMode="spline" keyTimes="0;1" keySplines="0.4 0 0.4 1" {...once} />
      </g>
      <path d="M210 72l-24 74M210 72l24 74" stroke="#ffffff" stroke-width="3.5" />
      {/* Beach umbrellas */}
      {[100, 130, 280, 306].map((x, i) => (
        <g key={x}>
          <path d={`M${x} 154v-16`} stroke="#ffffff" stroke-width="1.2" />
          <path d={`M${x - 10} 140q10-10 20 0z`} fill={colors[i % 4]} />
        </g>
      ))}
    </>
  );
}

function SeasidePark() {
  return (
    <>
      <Sky id="sky-pa" stops={['#1a78c2', '#6fc0ee', '#fff1c7']} />
      <Sun x={42} y={30} r={11} />
      <Coaster
        id="track-pa"
        pts={[[110, 140], [140, 124], [180, 10], [198, 6], [222, 120], [246, 92], [264, 74], [284, 112], [330, 104]]}
        ground={140}
        track="#d6342f"
        support="#f4b9a6"
        car="#1f3a93"
        dur="3.8s"
      />
      {/* Lighthouse and its beam */}
      <g>
        <path d="M300 124V70h12v54z" fill="#ffffff" />
        <path d="M300 84h12v6h-12zM300 102h12v6h-12z" fill="#d6342f" />
        <path d="M298 70h16l-3-8h-10z" fill="#1f3a93" />
        <path d="M306 66L250 52v20z" fill="#fff3b0" opacity="0">
          <animate attributeName="opacity" values="0;0.7;0;0.7;0" dur="3s" {...once} />
        </path>
      </g>
      <path d="M0 160v-30h320v30z" fill="#1688c6" />
      <path d="M0 136q10-5 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0" fill="none" stroke="#c8ecff" stroke-width="1.6">
        <animateTransform attributeName="transform" type="translate" values="0 0;-20 0" dur="3s" {...once} />
      </path>
      {/* Whitewashed village */}
      {[
        [150, 20, 24],
        [172, 18, 30],
        [262, 20, 22],
      ].map(([x, w, h]) => (
        <g key={x}>
          <rect x={x} y={130 - h!} width={w} height={h} fill="#ffffff" />
          <rect x={x! + w! / 2 - 3} y={130 - 9} width="6" height="9" rx="3" fill="#2a7fd0" />
          <rect x={x! + 3} y={130 - h! + 5} width="4" height="4" fill="#2a7fd0" />
        </g>
      ))}
      <g>
        <path d="M226 150q-3-28 8-46" fill="none" stroke="#7a4a1e" stroke-width="4" />
        <path d="M234 104q-16-8-26 4M234 104q12-14 26-8M234 104q-4-16-18-16M234 104q14 0 18 14" fill="none" stroke="#2f9e44" stroke-width="5" stroke-linecap="round" />
      </g>
    </>
  );
}

function MedievalPark() {
  const stone = '#cdbb98';
  return (
    <>
      <Sky id="sky-pf" stops={['#160c2e', '#4a2a5e', '#c0625a', '#f3b46b']} />
      <Stars pts={[[20, 12, 1.2], [60, 24, 0.9], [110, 8, 1.1], [300, 16, 1]]} />
      <path d="M120 160V110q60-40 200-30v80z" fill="#3a2a3e" />
      {/* Castle on the hill */}
      <g>
        <rect x="190" y="62" width="90" height="40" fill={stone} />
        <path d="M190 62v-5h6v3h6v-3h6v3h6v-3h6v3h6v-3h6v3h6v-3h6v3h6v-3h6v3h6v-3h6v3h6v-3h6v3h6v-3h6v5z" fill={stone} />
        <rect x="180" y="40" width="18" height="62" fill="#bfae8b" />
        <rect x="272" y="44" width="18" height="58" fill="#bfae8b" />
        <rect x="224" y="26" width="24" height="76" fill="#d8c8a6" />
        <path d="M178 40h22v-5h-4v3h-4v-3h-4v3h-4v-3h-6zM270 44h22v-5h-4v3h-4v-3h-4v3h-4v-3h-6zM222 26h28v-5h-4v3h-5v-3h-5v3h-5v-3h-9z" fill="#bfae8b" />
        <path d="M230 102V88a6 6 0 0 1 12 0v14z" fill="#3a2a3e" />
        <rect x="233" y="40" width="5" height="9" rx="2.5" fill="#ffcf5c" />
        <rect x="186" y="54" width="5" height="8" rx="2.5" fill="#ffcf5c" />
        <rect x="279" y="58" width="5" height="8" rx="2.5" fill="#ffcf5c" />
        <Flag x={236} y={21} color="#d62f4f" h={12} />
        <Flag x={189} y={35} color="#2f5fd6" />
      </g>
      {/* Arena arches in front */}
      <g fill="#a8916c">
        <rect x="140" y="128" width="180" height="32" />
        {Array.from({ length: 11 }, (_, i) => (
          <path key={i} d={`M${146 + i * 16} 160v-16a5 5 0 0 1 10 0v16z`} fill="#3a2a3e" />
        ))}
        <path d="M140 128h180v-4H140z" fill="#c7b089" />
      </g>
      {/* Torches */}
      {[164, 228, 300].map((x) => (
        <g key={x}>
          <path d={`M${x} 124v-8`} stroke="#5a3a1c" stroke-width="2" />
          <path d={`M${x} 114c-3-3-2-7 0-9 2 2 3 6 0 9z`} fill="#ffb02e">
            <animate attributeName="opacity" values="1;0.6;1;0.7;1" dur="1.6s" {...once} />
          </path>
        </g>
      ))}
      {/* Birds of prey gliding */}
      <path id="flight-pf" d="M120 70q60-40 110 -14t110 -30" fill="none" />
      <g opacity="0">
        <animate attributeName="opacity" values="1;1" dur="0.1s" {...once} />
        <path d="M-9 0q4-5 9 0q5-5 9 0q-4-1-9 2q-5-3-9-2z" fill="#2a1a2e" />
        <animateMotion dur="4.5s" {...once}>
          <mpath href="#flight-pf" />
        </animateMotion>
      </g>
    </>
  );
}

function ProvencePark() {
  return (
    <>
      <Sky id="sky-sp" stops={['#4a7fd6', '#a3c9f2', '#ffe9b8']} />
      <Sun x={300} y={60} r={9} color="#ffcf3f" />
      {/* Hill village */}
      <path d="M150 112q50-50 170-30v30z" fill="#c9a77a" />
      <g fill="#f1dcc0">
        <rect x="200" y="78" width="16" height="14" />
        <rect x="218" y="70" width="14" height="22" />
        <rect x="234" y="76" width="18" height="16" />
        <rect x="256" y="72" width="14" height="20" />
        <rect x="272" y="80" width="18" height="12" />
      </g>
      <g fill="#c45a3a">
        <path d="M198 78l10-6 10 6zM216 70l9-6 9 6zM232 76l11-6 11 6zM254 72l9-6 9 6zM270 80l11-6 11 6z" />
      </g>
      <rect x="224" y="52" width="6" height="18" fill="#e6cfa8" />
      <path d="M222 52l5-6 5 6z" fill="#c45a3a" />
      {/* Lavender rows in perspective */}
      <path d="M0 160v-50h320v50z" fill="#7a5bc4" />
      <g stroke="#b9a0ff" stroke-width="3" stroke-linecap="round">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <path key={i} d={`M${160 + (i - 4) * 14} 112L${160 + (i - 4) * 60} 160`} />
        ))}
      </g>
      <g fill="#6b8f3a">
        <circle cx="300" cy="104" r="9" />
        <circle cx="20" cy="104" r="8" />
      </g>
      {/* Comic bubble popping in */}
      <g>
        <path d="M172 8h76a10 10 0 0 1 10 10v20a10 10 0 0 1-10 10h-40l-14 12 3-12h-25a10 10 0 0 1-10-10V18a10 10 0 0 1 10-10z" fill="#ffffff" stroke="#2a1a4a" stroke-width="2" />
        <text x="210" y="34" text-anchor="middle" font-family="Bricolage Grotesque, sans-serif" font-weight="800" font-size="17" fill="#e0358a">
          WAOUH !
        </text>
        <animateTransform attributeName="transform" type="scale" values="0;1.15;0.95;1" keyTimes="0;0.25;0.4;0.5" dur="2.4s" additive="sum" {...once} />
        <animateTransform attributeName="transform" type="translate" values="210 30;0 0" keyTimes="0;0.25" dur="2.4s" additive="sum" {...once} />
      </g>
    </>
  );
}

export interface Scene {
  /** Darkest sky colour, under the park name (white text on it >= 7:1). */
  readonly ink: string;
  readonly draw: () => JSX.Element;
}

const SCENES: Record<string, Scene> = {
  dlp: { ink: '#1d0f44', draw: Castle },
  asterix: { ink: '#0f4a7a', draw: GaulishVillage },
  europapark: { ink: '#123f80', draw: EuropeanTown },
  futuroscope: { ink: '#06121f', draw: FuturePark },
  nigloland: { ink: '#1e5a8a', draw: ForestPark },
  'walibi-ra': { ink: '#2e0848', draw: LoopPark },
  'walibi-be': { ink: '#2e0848', draw: LoopPark },
  'walibi-nl': { ink: '#2e0848', draw: LoopPark },
  gardaland: { ink: '#174f8f', draw: LakePark },
  mirabilandia: { ink: '#3b1257', draw: WheelPark },
  portaventura: { ink: '#125a94', draw: SeasidePark },
  puydufou: { ink: '#160c2e', draw: MedievalPark },
  spirou: { ink: '#2a4f96', draw: ProvencePark },
};

export function sceneOf(destId: string): Scene {
  return SCENES[destId] ?? SCENES.dlp!;
}

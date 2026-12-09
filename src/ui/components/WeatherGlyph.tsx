import { SKY_LABEL, type Sky } from '../../data/weather';

/**
 * The sky as a small original picture (sun, moon, clouds, rain, snow, lightning, fog), drawn
 * here in SVG: no icon set, no image from a weather service. The label says the same in words
 * (RGAA: an image that carries information has a text alternative). Raindrops and snowflakes
 * fall a few times when shown, then stop (under 5 s, none if the device asks for less motion).
 */
export function WeatherGlyph({ sky, night = false, size = 64, label = true }: { sky: Sky; night?: boolean; size?: number; label?: boolean }) {
  const sun = sky === 'clear' || sky === 'partly';
  const cloud = sky !== 'clear';
  const dark = sky === 'storm' || sky === 'rain';
  const name = `${SKY_LABEL[sky]}${night && sun ? ' (nuit)' : ''}`;
  return (
    <svg
      class={`wx wx-${sky}${night ? ' wx-night' : ''}`}
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role={label ? 'img' : undefined}
      aria-label={label ? name : undefined}
      aria-hidden={label ? undefined : 'true'}
      focusable="false"
    >
      <circle class="wx-disc" cx="32" cy="32" r="31" />
      {sun &&
        (night ? (
          <path class="wx-moon" d="M37 10a17 17 0 1 0 14 26 13 13 0 1 1-14-26z" transform={sky === 'partly' ? 'translate(-7 -4) scale(0.85)' : undefined} />
        ) : (
          <g class="wx-sun" transform={sky === 'partly' ? 'translate(-6 -6) translate(32 30) scale(0.8) translate(-32 -30)' : undefined}>
            <circle cx="32" cy="30" r="10" />
            {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
              <line key={a} x1="32" y1="14" x2="32" y2="9" transform={`rotate(${a} 32 30)`} />
            ))}
          </g>
        ))}
      {cloud && <path class={`wx-cloud${dark ? ' wx-cloud-dark' : ''}`} d="M18 44h28a9 9 0 0 0 0-18 12 12 0 0 0-23-3 8 8 0 0 0-5 21z" transform={sky === 'partly' ? 'translate(4 4)' : 'translate(0 -2)'} />}
      {sky === 'fog' && (
        <g class="wx-fog">
          <line x1="14" y1="48" x2="50" y2="48" />
          <line x1="18" y1="54" x2="46" y2="54" />
        </g>
      )}
      {(sky === 'rain' || sky === 'drizzle' || sky === 'storm') && (
        <g class="wx-drops">
          {(sky === 'drizzle' ? [24, 38] : [22, 32, 42]).map((x, i) => (
            <line key={x} class={`wx-drop wx-d${i}`} x1={x} y1="47" x2={x - 3} y2="55" />
          ))}
        </g>
      )}
      {sky === 'storm' && <path class="wx-bolt" d="M34 40l-6 10h5l-3 9 9-12h-5l3-7z" />}
      {sky === 'snow' && (
        <g class="wx-flakes">
          {[22, 32, 42].map((x, i) => (
            <circle key={x} class={`wx-flake wx-d${i}`} cx={x} cy={i === 1 ? 54 : 50} r="2.4" />
          ))}
        </g>
      )}
    </svg>
  );
}

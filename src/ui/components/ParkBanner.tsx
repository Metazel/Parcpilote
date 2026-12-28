import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { sceneOf } from './ParkScenes';

/**
 * The visited park's banner: an illustrated scene of the place, which comes alive on arrival
 * (unless the device asks for less motion) and can be replayed at will with « Rejouer ».
 * Scenes are original drawings: no logo, mascot, character or exact ride from the parks.
 */
export function ParkBanner({ destId, name, place, compact = false, action = null, children }: { destId: string; name: string; place: string; compact?: boolean; action?: ComponentChildren; children?: ComponentChildren }) {
  const scene = sceneOf(destId);
  const Draw = scene.draw;
  const svg = useRef<SVGSVGElement>(null);

  const play = () => {
    const root = svg.current;
    if (!root) return;
    for (const a of root.querySelectorAll('animate, animateTransform, animateMotion')) {
      try {
        (a as SVGAnimationElement).beginElement();
      } catch {
        // Browsers without SVG animation: the scene simply stays still.
      }
    }
  };

  useEffect(() => {
    const calm = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!calm) play();
  }, [destId]);

  return (
    <div class={`park-banner${compact ? ' park-banner-compact' : ''}`} style={{ '--sky-ink': scene.ink }}>
      <svg ref={svg} class="park-scene" viewBox="0 0 320 160" aria-hidden="true" focusable="false" preserveAspectRatio="xMaxYMid slice">
        <Draw />
      </svg>
      <div class="park-banner-text">
        <p class="park-name">{name}</p>
        <p class="park-place">{place}</p>
        {children}
        {action}
      </div>
      <button class="park-replay" type="button" onClick={play} aria-label={`Rejouer l’animation de ${name}`}>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
          <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
        </svg>
      </button>
    </div>
  );
}

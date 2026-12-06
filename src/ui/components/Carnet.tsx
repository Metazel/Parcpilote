import { useEffect, useRef } from 'preact/hooks';
import type { LogEntry } from '../../state/storage';
import { useAppState } from '../context';
import { cleanText } from '../feedback';
import { formatHM, minutes } from '../format';
import { Glyph } from './Glyph';
import { ShareButton } from './ShareButton';

/** Empty stamp slots shown for what is still planned (the day as a stamp card to fill). */
const MAX_SLOTS = 8;

/** A steady tilt per stamp, so the card looks stamped by hand but never moves between renders. */
function tilt(e: LogEntry): number {
  let h = 0;
  for (const c of `${e.id}${e.at}`) h = (h * 31 + c.charCodeAt(0)) | 0;
  return (Math.abs(h) % 21) - 10;
}

const KIND_LABEL: Record<LogEntry['kind'], string> = { ride: 'attraction', show: 'spectacle', pa: 'Premier Access', meal: 'repas' };

function plural(n: number, one: string, many: string): string {
  return `${n} ${n > 1 ? many : one}`;
}

/** One sentence for the day so far (also the start of the shared message). */
export function daySummary(log: readonly LogEntry[]): string {
  const rides = log.filter((e) => e.kind === 'ride' || e.kind === 'pa').length;
  const shows = log.filter((e) => e.kind === 'show').length;
  const wait = log.reduce((t, e) => t + e.waitMin, 0);
  const walk = log.reduce((t, e) => t + e.walkMin, 0);
  const parts = [plural(rides, 'attraction', 'attractions')];
  if (shows > 0) parts.push(plural(shows, 'spectacle', 'spectacles'));
  return `${parts.join(' et ')}, environ ${minutes(wait)} d’attente et ${minutes(walk)} de marche.`;
}

/** The day as a message, sent by the visitor through the phone's own apps. */
export function dayText(parkName: string, log: readonly LogEntry[]): string {
  const lines = [`Notre journée à ${cleanText(parkName, 80)} : ${daySummary(log)}`, ''];
  for (const e of log.slice(0, 40)) lines.push(`${formatHM(e.at)} ${cleanText(e.name, 80)}`);
  lines.push('', 'Préparée avec ParcPilote.');
  return lines.join('\n');
}

/** « Carnet du jour »: a stamp for each step done, empty slots for what is still planned. */
export function Carnet() {
  const { persisted, plan, resort } = useAppState();
  const log = persisted.day.log;
  const stamps = log.filter((e) => e.kind !== 'meal');
  const planned = plan ? plan.steps.filter((s) => s.kind === 'ride' || s.kind === 'show' || s.kind === 'pa').length : 0;
  const slots = Math.min(planned, MAX_SLOTS);
  // Only a stamp added while the card is on screen is pressed in; a reload shows the card still.
  const seen = useRef(stamps.length);
  const fresh = stamps.length > seen.current ? stamps.length - 1 : -1;
  useEffect(() => {
    seen.current = stamps.length;
  }, [stamps.length]);

  return (
    <section class="panel carnet" aria-labelledby="carnet-title">
      <h2 id="carnet-title">Carnet du jour</h2>
      {stamps.length === 0 ? (
        <p class="hint">Chaque attraction faite y laisse un tampon. {slots > 0 ? `${plural(slots, 'case attend', 'cases attendent')} vos premiers tours.` : ''}</p>
      ) : (
        <p class="carnet-sum">{daySummary(log)}</p>
      )}
      <ol class="stamps" aria-label="Tampons du jour">
        {stamps.map((e, i) => (
          <li key={`${e.id}-${e.at}`} class={`stamp stamp-${e.kind}${i === fresh ? ' stamp-fresh' : ''}`} style={{ '--tilt': `${tilt(e)}deg` }}>
            <span class="stamp-ink" aria-hidden="true">
              <Glyph kind={e.kind} size={22} />
              <span class="stamp-time">{formatHM(e.at)}</span>
            </span>
            <span class="stamp-name">
              <span class="visually-hidden">
                {KIND_LABEL[e.kind]}, faite à {formatHM(e.at)} :{' '}
              </span>
              {e.name}
            </span>
          </li>
        ))}
        {Array.from({ length: slots }, (_, i) => (
          <li key={`slot-${i}`} class="stamp stamp-slot" aria-hidden="true">
            <span class="stamp-ink" />
          </li>
        ))}
      </ol>
      {log.length > 0 && (
        <ShareButton id="share-day" label="Partager notre journée" title="Notre journée ParcPilote" text={() => dayText(resort.def.name, log)} />
      )}
    </section>
  );
}

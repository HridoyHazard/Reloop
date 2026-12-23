import { AlertTriangle, Check } from 'lucide-react';

export type TimelineState = 'done' | 'current' | 'upcoming' | 'danger';

export interface TimelineEntry {
  id?: string;
  title: string;
  meta?: string | null;
  note?: string | null;
  state?: TimelineState;
}

interface StatusTimelineProps {
  entries: TimelineEntry[];
  ariaLabel?: string;
}

export function StatusTimeline({
  entries,
  ariaLabel = 'Status history',
}: StatusTimelineProps) {
  return (
    <ol className="mp-timeline" aria-label={ariaLabel}>
      {entries.map((entry, index) => {
        const state = entry.state ?? 'upcoming';
        return (
          <li
            key={entry.id ?? `${entry.title}-${index}`}
            className={`mp-timeline__item mp-timeline__item--${state}`}
          >
            <span className="mp-timeline__dot" aria-hidden="true">
              {state === 'done' ? (
                <Check size={13} strokeWidth={3} />
              ) : state === 'danger' ? (
                <AlertTriangle size={13} />
              ) : (
                <span className="mp-timeline__pip" />
              )}
            </span>
            <div className="mp-timeline__content">
              <span className="mp-timeline__title">{entry.title}</span>
              {entry.meta ? <span className="mp-timeline__meta">{entry.meta}</span> : null}
              {entry.note ? <span className="mp-timeline__note">{entry.note}</span> : null}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

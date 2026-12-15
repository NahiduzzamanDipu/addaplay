import React, { useEffect, useRef, useState } from 'react';
import { Gamepad2 } from 'lucide-react';
import { formatCompactCount } from '../../lib/format';
import { useT } from '../../store/usePrefsStore';
import { usePresenceStore } from '../../store/usePresenceStore';

const AnimatedMetricValue: React.FC<{ value: number; hasData: boolean; testId: string }> = ({
  value,
  hasData,
  testId,
}) => {
  const formatted = hasData ? formatCompactCount(value) : '—';
  const prevRef = useRef<string>(formatted);
  const [tickKey, setTickKey] = useState(0);

  useEffect(() => {
    if (prevRef.current !== formatted && hasData) {
      prevRef.current = formatted;
      setTickKey((k) => k + 1);
    } else if (hasData) {
      prevRef.current = formatted;
    }
  }, [formatted, hasData]);

  return (
    <span
      key={tickKey}
      data-testid={testId}
      className={`inline-block font-display font-extrabold tabular-nums tracking-tight text-[var(--text-primary)] ${
        tickKey > 0 ? 'activity-count-tick' : ''
      }`}
    >
      {formatted}
    </span>
  );
};

export const LiveActivityBar: React.FC = () => {
  const { t } = useT();
  const online = usePresenceStore((s) => s.online);
  const playingNow = usePresenceStore((s) => s.playingNow);
  const hasData = usePresenceStore((s) => s.hasData);

  const exactOnline = hasData ? online.toLocaleString() : '—';
  const exactPlaying = hasData ? playingNow.toLocaleString() : '—';
  const tooltip = hasData
    ? `${exactOnline} ${t('liveOnline')} · ${exactPlaying} ${t('livePlayingNow')}`
    : t('liveConnecting');

  return (
    <div
      className="activity-strip border-b border-[var(--border-subtle)]"
      role="status"
      aria-live="polite"
      aria-label={tooltip}
      title={tooltip}
    >
      <div className="mx-auto flex max-w-[1320px] items-center justify-center sm:justify-end gap-3 sm:gap-4 px-4 sm:px-7 py-1 sm:py-1.5 text-[11px] leading-none">
        <span className="activity-metric activity-metric-online inline-flex items-center gap-1.5 whitespace-nowrap">
          <span className="live-presence-dot" aria-hidden="true" />
          <AnimatedMetricValue value={online} hasData={hasData} testId="activity-online-count" />
          <span className="font-semibold uppercase tracking-[0.07em] text-[var(--text-secondary)]">
            {t('liveOnline')}
          </span>
        </span>

        <span className="activity-divider h-3 w-px shrink-0" aria-hidden="true" />

        <span className="activity-metric activity-metric-playing inline-flex items-center gap-1.5 whitespace-nowrap">
          <Gamepad2
            className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]"
            aria-hidden="true"
          />
          <AnimatedMetricValue value={playingNow} hasData={hasData} testId="activity-playing-count" />
          <span className="hidden sm:inline font-semibold uppercase tracking-[0.07em] text-[var(--text-secondary)]">
            {t('livePlayingNow')}
          </span>
          <span className="sm:hidden font-semibold uppercase tracking-[0.06em] text-[var(--text-secondary)]">
            {t('livePlayingShort')}
          </span>
        </span>
      </div>
    </div>
  );
};

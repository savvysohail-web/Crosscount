import React from 'react';
import type { UiTone } from './IconTile';
import { Sparkline } from './Sparkline';
import { ProgressBar } from './ProgressBar';

const VALUE_TONE_CLASSES: Record<UiTone, string> = {
  accent: 'text-[var(--accent)]',
  ok: 'text-[var(--ok)]',
  bad: 'text-[var(--bad)]',
  carry: 'text-[var(--carry)]',
  info: 'text-[var(--info)]',
  violet: 'text-[var(--violet)]',
  gold: 'text-[var(--gold)]',
  neutral: 'text-[var(--ink)]',
};

export interface StatTileProps {
  label: string;
  value: string | number;
  sublabel?: string;
  tone?: UiTone;
  sparkline?: number[];
  sparklineLabel?: string;
  progress?: { value: number; max?: number; tone?: UiTone };
  compact?: boolean;
  className?: string;
}

export const StatTile: React.FC<StatTileProps> = ({
  label,
  value,
  sublabel,
  tone = 'neutral',
  sparkline,
  sparklineLabel,
  progress,
  compact = false,
  className = '',
}) => {
  return (
    <div
      className={`cc-card rounded-2xl flex flex-col justify-between gap-2 min-w-0 ${
        compact ? 'p-3' : 'p-3.5 sm:p-4'
      } ${className}`}
    >
      <div className="min-w-0">
        <div className="text-[11px] sm:text-xs font-medium text-[var(--mute)] truncate">
          {label}
        </div>
        <div
          className={`font-num font-bold leading-tight mt-1 ${
            compact ? 'text-lg sm:text-xl' : 'text-xl sm:text-2xl'
          } ${VALUE_TONE_CLASSES[tone]}`}
        >
          {value}
        </div>
        {sublabel && (
          <div className="text-[11px] text-[var(--mute)] leading-snug mt-0.5 truncate">
            {sublabel}
          </div>
        )}
      </div>

      {sparkline && (
        <Sparkline
          values={sparkline}
          tone={tone === 'neutral' ? 'accent' : tone}
          height={28}
          ariaLabel={sparklineLabel}
        />
      )}

      {progress && (
        <ProgressBar
          value={progress.value}
          max={progress.max ?? 100}
          tone={progress.tone ?? (tone === 'neutral' ? 'accent' : tone)}
          size="xs"
          ariaLabel={`${label} progress`}
        />
      )}
    </div>
  );
};

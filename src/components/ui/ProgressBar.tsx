import React from 'react';
import type { UiTone } from './IconTile';

export type ProgressTone = UiTone | 'xp';
export type ProgressSize = 'xs' | 'sm' | 'md' | 'lg';

const TRACK_HEIGHT: Record<ProgressSize, string> = {
  xs: 'h-1.5',
  sm: 'h-2',
  md: 'h-2.5',
  lg: 'h-3.5',
};

const FILL_CLASSES: Record<ProgressTone, string> = {
  accent: 'bg-[var(--accent)]',
  ok: 'bg-[var(--ok)]',
  bad: 'bg-[var(--bad)]',
  carry: 'bg-[var(--carry)]',
  info: 'bg-[var(--info)]',
  violet: 'bg-[var(--violet)]',
  gold: 'bg-[var(--gold)]',
  neutral: 'bg-[var(--ink)]/70',
  xp: 'bg-[image:var(--bar-xp-gradient)]',
};

export interface ProgressBarProps {
  value: number;
  max?: number;
  tone?: ProgressTone;
  size?: ProgressSize;
  label?: string;
  valueLabel?: string;
  showPercent?: boolean;
  ariaLabel?: string;
  className?: string;
}

export const ProgressBar: React.FC<ProgressBarProps> = ({
  value,
  max = 100,
  tone = 'accent',
  size = 'sm',
  label,
  valueLabel,
  showPercent = false,
  ariaLabel,
  className = '',
}) => {
  const safeMax = max > 0 ? max : 100;
  const clampedValue = Math.max(0, Math.min(safeMax, Number.isFinite(value) ? value : 0));
  const ratio = clampedValue / safeMax;
  const pct = Math.round(ratio * 100);

  const hasHeader = Boolean(label || valueLabel || showPercent);

  return (
    <div className={`w-full space-y-1.5 ${className}`}>
      {hasHeader && (
        <div className="flex items-baseline justify-between gap-2 text-xs">
          {label ? (
            <span className="font-medium text-[var(--ink)] truncate">{label}</span>
          ) : (
            <span />
          )}
          <span className="font-num font-semibold text-[var(--mute)] shrink-0">
            {valueLabel ?? (showPercent ? `${pct}%` : null)}
          </span>
        </div>
      )}

      <div
        role="progressbar"
        aria-valuenow={Math.round(clampedValue)}
        aria-valuemin={0}
        aria-valuemax={Math.round(safeMax)}
        aria-label={ariaLabel ?? label ?? 'Progress'}
        className={`w-full rounded-full bg-[var(--surface-alt)] border border-[var(--line)]/60 overflow-hidden ${TRACK_HEIGHT[size]}`}
      >
        <div
          className={`h-full w-full rounded-full origin-left transition-transform duration-300 ease-out ${FILL_CLASSES[tone]}`}
          style={{ transform: `scaleX(${ratio})` }}
        />
      </div>
    </div>
  );
};

export interface StackedProgressSegment {
  id: string;
  label: string;
  value: number;
  tone: ProgressTone;
  muted?: boolean;
}

export interface StackedProgressBarProps {
  segments: StackedProgressSegment[];
  total?: number;
  size?: ProgressSize;
  ariaLabel: string;
  className?: string;
}

export const StackedProgressBar: React.FC<StackedProgressBarProps> = ({
  segments,
  total,
  size = 'lg',
  ariaLabel,
  className = '',
}) => {
  const sumValues = segments.reduce((acc, s) => acc + Math.max(0, s.value), 0);
  const denominator = total !== undefined && total > 0 ? total : Math.max(sumValues, 1);

  return (
    <div
      role="img"
      aria-label={ariaLabel}
      className={`w-full rounded-full bg-[var(--surface-alt)] border border-[var(--line)]/60 overflow-hidden flex items-stretch ${TRACK_HEIGHT[size]} ${className}`}
    >
      {sumValues > 0 &&
        segments.map((seg, index) => {
          const val = Math.max(0, seg.value);
          if (val <= 0) return null;
          const pct = (val / denominator) * 100;
          const isLastVisible = segments
            .slice(index + 1)
            .every((next) => Math.max(0, next.value) <= 0);
          return (
            <div
              key={seg.id}
              title={`${seg.label}: ${val.toLocaleString()}`}
              className={`h-full transition-opacity duration-200 ${FILL_CLASSES[seg.tone]} ${
                seg.muted ? 'opacity-45' : ''
              } ${!isLastVisible ? 'border-r border-[var(--surface)]' : ''}`}
              style={{ width: `${pct}%` }}
            />
          );
        })}
    </div>
  );
};

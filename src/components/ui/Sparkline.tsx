import React, { useId } from 'react';
import type { UiTone } from './IconTile';

const STROKE_COLORS: Record<UiTone, string> = {
  accent: 'var(--accent)',
  ok: 'var(--ok)',
  bad: 'var(--bad)',
  carry: 'var(--carry)',
  info: 'var(--info)',
  violet: 'var(--violet)',
  gold: 'var(--gold)',
  neutral: 'var(--mute)',
};

export interface SparklineProps {
  values: number[];
  tone?: UiTone;
  height?: number;
  width?: number;
  showArea?: boolean;
  ariaLabel?: string;
  className?: string;
}

export const Sparkline: React.FC<SparklineProps> = ({
  values,
  tone = 'accent',
  height = 32,
  width = 112,
  showArea = true,
  ariaLabel,
  className = '',
}) => {
  const gradId = useId();
  const valid = values.filter((v) => Number.isFinite(v));

  if (valid.length < 2) {
    return (
      <div
        aria-hidden={!ariaLabel}
        aria-label={ariaLabel}
        className={`w-full flex items-center ${className}`}
        style={{ height }}
      >
        <div className="w-full border-t border-dashed border-[var(--line-strong)]" />
      </div>
    );
  }

  const padY = 4;
  const padX = 2;
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const span = max - min;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const points = valid.map((val, idx) => {
    const x = padX + (idx / (valid.length - 1)) * innerW;
    const norm = span === 0 ? 0.5 : (val - min) / span;
    const y = padY + (1 - norm) * innerH;
    return { x, y };
  });

  const linePath = points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');

  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${height} L ${points[0].x.toFixed(1)} ${height} Z`;
  const stroke = STROKE_COLORS[tone];
  const last = points[points.length - 1];

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      preserveAspectRatio="none"
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={!ariaLabel}
      className={`w-full block overflow-visible ${className}`}
      style={{ height }}
    >
      {showArea && (
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.22" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0" />
          </linearGradient>
        </defs>
      )}
      {showArea && <path d={areaPath} fill={`url(#${gradId})`} />}
      <path
        d={linePath}
        fill="none"
        stroke={stroke}
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
      <rect
        x={last.x - 2}
        y={last.y - 2}
        width={4}
        height={4}
        rx={1}
        fill={stroke}
      />
    </svg>
  );
};

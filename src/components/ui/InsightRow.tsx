import React from 'react';
import { ChevronRight } from 'lucide-react';
import { IconTile, UiTone } from './IconTile';

const META_TONE_CLASSES: Record<UiTone, string> = {
  accent: 'text-[var(--accent)]',
  ok: 'text-[var(--ok)]',
  bad: 'text-[var(--bad)]',
  carry: 'text-[var(--carry)]',
  info: 'text-[var(--info)]',
  violet: 'text-[var(--violet)]',
  gold: 'text-[var(--gold)]',
  neutral: 'text-[var(--mute)]',
};

export interface InsightRowProps {
  icon: React.ReactNode;
  iconTone?: UiTone;
  title: string;
  description?: string;
  meta?: string;
  metaTone?: UiTone;
  trailing?: React.ReactNode;
  onClick?: () => void;
  ariaLabel?: string;
  testId?: string;
  className?: string;
}

export const InsightRow: React.FC<InsightRowProps> = ({
  icon,
  iconTone = 'info',
  title,
  description,
  meta,
  metaTone = 'neutral',
  trailing,
  onClick,
  ariaLabel,
  testId,
  className = '',
}) => {
  const content = (
    <>
      <IconTile tone={iconTone} size="md">
        {icon}
      </IconTile>

      <div className="flex-1 min-w-0 text-left">
        <div className="flex items-start justify-between gap-2">
          <div className="font-display text-sm font-bold text-[var(--ink)] leading-snug line-clamp-2">
            {title}
          </div>
          {meta && (
            <span
              className={`text-[11px] font-semibold shrink-0 font-num whitespace-nowrap ${META_TONE_CLASSES[metaTone]}`}
            >
              {meta}
            </span>
          )}
        </div>
        {description && (
          <p className="text-xs text-[var(--mute)] leading-snug mt-0.5 line-clamp-2">
            {description}
          </p>
        )}
      </div>

      {trailing !== undefined ? (
        <div className="shrink-0">{trailing}</div>
      ) : onClick ? (
        <ChevronRight
          className="w-4 h-4 text-[var(--mute)] shrink-0"
          aria-hidden="true"
        />
      ) : null}
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-label={ariaLabel ?? title}
        data-testid={testId}
        className={`w-full min-h-[56px] cc-card rounded-2xl px-3.5 py-3 flex items-center gap-3 transition-colors duration-150 hover:border-[var(--line-strong)] active:scale-[0.995] ${className}`}
      >
        {content}
      </button>
    );
  }

  return (
    <div
      data-testid={testId}
      className={`w-full cc-card rounded-2xl px-3.5 py-3 flex items-center gap-3 ${className}`}
    >
      {content}
    </div>
  );
};

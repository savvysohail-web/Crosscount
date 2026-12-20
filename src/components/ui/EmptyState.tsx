import React from 'react';
import { IconTile, UiTone } from './IconTile';

export interface EmptyStateProps {
  icon?: React.ReactNode;
  iconTone?: UiTone;
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
  compact?: boolean;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  iconTone = 'neutral',
  title,
  description,
  actionLabel,
  onAction,
  compact = false,
  className = '',
}) => {
  return (
    <div
      className={`rounded-2xl border border-dashed border-[var(--line-strong)] bg-[var(--surface-alt)]/35 flex flex-col items-center justify-center text-center gap-2.5 ${
        compact ? 'px-4 py-5' : 'px-5 py-7'
      } ${className}`}
    >
      {icon && (
        <IconTile tone={iconTone} size={compact ? 'sm' : 'md'}>
          {icon}
        </IconTile>
      )}
      <div className="space-y-1 max-w-sm">
        <p className="font-display text-sm font-bold text-[var(--ink)]">{title}</p>
        {description && (
          <p className="text-xs text-[var(--mute)] leading-relaxed">{description}</p>
        )}
      </div>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-xs font-bold transition-opacity hover:opacity-90"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
};

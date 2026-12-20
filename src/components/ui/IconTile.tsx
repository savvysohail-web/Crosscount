import React from 'react';

export type UiTone =
  | 'accent'
  | 'ok'
  | 'bad'
  | 'carry'
  | 'info'
  | 'violet'
  | 'gold'
  | 'neutral';

export type IconTileSize = 'xs' | 'sm' | 'md' | 'lg';

const TONE_CLASSES: Record<UiTone, string> = {
  accent: 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/20',
  ok: 'bg-[var(--ok-soft)] text-[var(--ok)] border-[var(--ok)]/20',
  bad: 'bg-[var(--bad-soft)] text-[var(--bad)] border-[var(--bad)]/20',
  carry: 'bg-[var(--carry-soft)] text-[var(--carry)] border-[var(--carry)]/25',
  info: 'bg-[var(--info-soft)] text-[var(--info)] border-[var(--info)]/20',
  violet: 'bg-[var(--violet-soft)] text-[var(--violet)] border-[var(--violet)]/20',
  gold: 'bg-[var(--carry-soft)] text-[var(--gold)] border-[var(--gold)]/25',
  neutral: 'bg-[var(--surface-alt)] text-[var(--ink)] border-[var(--line)]',
};

const SIZE_CLASSES: Record<IconTileSize, string> = {
  xs: 'w-6 h-6 rounded-md',
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-10 h-10 rounded-xl',
  lg: 'w-12 h-12 rounded-2xl',
};

export interface IconTileProps {
  tone?: UiTone;
  size?: IconTileSize;
  className?: string;
  children: React.ReactNode;
}

export const IconTile: React.FC<IconTileProps> = ({
  tone = 'neutral',
  size = 'md',
  className = '',
  children,
}) => {
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center shrink-0 border shadow-[inset_0_1px_0_var(--surface-highlight)] ${SIZE_CLASSES[size]} ${TONE_CLASSES[tone]} ${className}`}
    >
      {children}
    </span>
  );
};

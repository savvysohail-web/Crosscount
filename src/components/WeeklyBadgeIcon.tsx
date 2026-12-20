import React from 'react';
import {
  CalendarCheck,
  Compass,
  Divide,
  Minus,
  Percent,
  Plus,
  Target,
  X,
  Zap,
} from 'lucide-react';
import { WeeklyBadgeId } from '../types/game';

interface WeeklyBadgeIconProps {
  badgeId: WeeklyBadgeId;
  earned: boolean;
  size?: 'xs' | 'sm' | 'md';
  className?: string;
}

const ICONS: Record<WeeklyBadgeId, React.FC<{ className?: string }>> = {
  'accuracy-builder': Target,
  'addition-progress': Plus,
  'subtraction-progress': Minus,
  'multiplication-progress': X,
  'division-progress': Divide,
  'percentages-progress': Percent,
  consistency: CalendarCheck,
  'speed-improvement': Zap,
  'all-rounder': Compass,
};

const BOX_SIZES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'w-7 h-7 rounded-lg',
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-11 h-11 rounded-xl',
};

const ICON_SIZES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'w-3.5 h-3.5',
  sm: 'w-4 h-4',
  md: 'w-5 h-5',
};

export const WeeklyBadgeIcon: React.FC<WeeklyBadgeIconProps> = ({
  badgeId,
  earned,
  size = 'md',
  className = '',
}) => {
  const Icon = ICONS[badgeId];
  return (
    <span
      aria-hidden="true"
      className={`inline-flex items-center justify-center shrink-0 transition-colors ${BOX_SIZES[size]} ${
        earned
          ? 'bg-[var(--ok-soft)] text-[var(--ok)] border border-[var(--ok)]/30'
          : 'bg-[var(--surface-alt)] text-[var(--mute)]/75 border border-[var(--line)]'
      } ${className}`}
    >
      <Icon className={ICON_SIZES[size]} />
    </span>
  );
};

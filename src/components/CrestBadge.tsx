import React from 'react';
import { Compass, Crown, Shield, Zap } from 'lucide-react';
import { CrestId } from '../types/game';

interface CrestBadgeProps {
  crest: CrestId;
  level: number;
  size?: 'sm' | 'md' | 'lg';
}

export const CrestBadge: React.FC<CrestBadgeProps> = ({
  crest,
  level,
  size = 'md',
}) => {
  const dims =
    size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-14 h-14' : 'w-11 h-11';
  const iconDims =
    size === 'sm' ? 'w-4 h-4' : size === 'lg' ? 'w-7 h-7' : 'w-5 h-5';

  const Icon =
    crest === 'compass'
      ? Compass
      : crest === 'velocity'
      ? Zap
      : crest === 'crown'
      ? Crown
      : Shield;

  return (
    <div
      className={`${dims} rounded-2xl bg-[var(--surface-alt)] border border-[var(--line-strong)] flex items-center justify-center relative shrink-0 text-[var(--ink)]`}
      aria-label={`Level ${level} crest`}
    >
      <Icon className={iconDims} />
      <span className="absolute -bottom-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-md bg-[var(--ink)] text-[var(--surface)] font-mono-num text-[10px] font-bold grid place-items-center">
        {level}
      </span>
    </div>
  );
};

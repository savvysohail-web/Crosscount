import React from 'react';
import { IconTile, UiTone } from './IconTile';

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  icon?: React.ReactNode;
  iconTone?: UiTone;
  action?: React.ReactNode;
  headingAs?: 'h1' | 'h2' | 'h3';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const HEADING_SIZE_CLASSES = {
  sm: 'text-sm font-bold',
  md: 'text-base font-bold',
  lg: 'text-xl sm:text-2xl font-bold tracking-tight',
} as const;

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  icon,
  iconTone = 'accent',
  action,
  headingAs: Heading = 'h2',
  size = 'md',
  className = '',
}) => {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-2.5 ${className}`}>
      <div className="flex items-center gap-2.5 min-w-0">
        {icon && (
          <IconTile tone={iconTone} size={size === 'lg' ? 'md' : 'sm'}>
            {icon}
          </IconTile>
        )}
        <div className="min-w-0">
          <Heading
            className={`font-display text-[var(--ink)] leading-tight text-balance truncate ${HEADING_SIZE_CLASSES[size]}`}
          >
            {title}
          </Heading>
          {subtitle && (
            <p className="text-xs text-[var(--mute)] leading-snug mt-0.5 font-num">
              {subtitle}
            </p>
          )}
        </div>
      </div>

      {action && <div className="flex items-center gap-1.5 shrink-0">{action}</div>}
    </div>
  );
};

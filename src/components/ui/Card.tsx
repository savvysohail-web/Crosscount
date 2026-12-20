import React from 'react';

export type CardVariant = 'default' | 'featured' | 'hero' | 'subtle' | 'dashed';
export type CardPadding = 'none' | 'sm' | 'md' | 'lg';

const VARIANT_CLASSES: Record<CardVariant, string> = {
  default: 'cc-card',
  featured: 'cc-card-featured',
  hero: 'cc-card-hero',
  subtle: 'cc-card-subtle',
  dashed: 'bg-[var(--surface)]/60 border border-dashed border-[var(--line-strong)]',
};

const PADDING_CLASSES: Record<CardPadding, string> = {
  none: '',
  sm: 'p-3 sm:p-4',
  md: 'p-4 sm:p-5',
  lg: 'p-5 sm:p-6',
};

export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  as?: 'div' | 'section' | 'article';
  variant?: CardVariant;
  padding?: CardPadding;
  interactive?: boolean;
  children: React.ReactNode;
}

export const Card: React.FC<CardProps> = ({
  as: Tag = 'div',
  variant = 'default',
  padding = 'md',
  interactive = false,
  className = '',
  children,
  ...rest
}) => {
  return (
    <Tag
      className={`rounded-2xl ${VARIANT_CLASSES[variant]} ${PADDING_CLASSES[padding]} ${
        interactive
          ? 'transition-colors duration-150 hover:border-[var(--line-strong)] active:scale-[0.99]'
          : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </Tag>
  );
};

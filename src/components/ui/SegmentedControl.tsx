import React from 'react';

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
  testId?: string;
  disabled?: boolean;
}

export interface SegmentedControlProps<T extends string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  fullWidth?: boolean;
  twoRowOnMobile?: boolean;
  className?: string;
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  fullWidth = true,
  twoRowOnMobile = false,
  className = '',
}: SegmentedControlProps<T>) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`p-1 rounded-xl bg-[var(--surface-alt)] border border-[var(--line)] ${
        twoRowOnMobile
          ? 'grid grid-cols-2 sm:grid-cols-4 w-full'
          : fullWidth
          ? 'grid w-full'
          : 'inline-flex'
      } items-stretch gap-1 ${className}`}
      style={
        fullWidth && !twoRowOnMobile
          ? { gridTemplateColumns: `repeat(${Math.max(1, options.length)}, minmax(0, 1fr))` }
          : undefined
      }
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={option.disabled}
            data-testid={option.testId}
            onClick={() => {
              if (!option.disabled) onChange(option.value);
            }}
            className={`min-h-[44px] px-2.5 sm:px-3.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap truncate transition-all duration-150 disabled:opacity-45 disabled:pointer-events-none ${
              active
                ? 'bg-[var(--surface)] text-[var(--ink)] border border-[var(--line-strong)] shadow-[var(--shadow-focus)]'
                : 'text-[var(--mute)] border border-transparent hover:text-[var(--ink)]'
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

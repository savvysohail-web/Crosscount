import React from 'react';
import { Delete, Lightbulb } from 'lucide-react';
import { PadStyleId } from '../types/game';

type PadSize = 'arena' | 'compact';

export function getPadKeyClasses(
  padStyle: PadStyleId,
  isFn: boolean,
  isPrimaryAction = false,
  size: PadSize = 'arena'
): string {
  const isCompact = size === 'compact';
  const base = isCompact
    ? 'h-12 flex items-center justify-center transition-all duration-100 active:scale-[0.96] disabled:opacity-40 disabled:pointer-events-none select-none'
    : 'min-h-[44px] h-[clamp(44px,5.9dvh,54px)] flex items-center justify-center transition-all duration-100 active:scale-[0.95] disabled:opacity-40 disabled:pointer-events-none select-none';

  const radius =
    padStyle === 'blueprint'
      ? 'rounded-lg'
      : padStyle === 'neon'
      ? 'rounded-full'
      : padStyle === 'tactile' || padStyle === 'arcade' || isCompact
      ? 'rounded-xl'
      : 'rounded-2xl';

  if (isPrimaryAction) {
    const tactilePress =
      padStyle === 'tactile'
        ? 'border border-[var(--accent)] border-b-[4px] active:border-b active:translate-y-[2px]'
        : padStyle === 'arcade'
        ? 'cc-pad-arcade'
        : padStyle === 'neon'
        ? 'shadow-[0_0_12px_-2px_var(--accent)]'
        : '';
    return `${base} ${radius} bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold shadow-xs hover:opacity-95 ${tactilePress}`;
  }

  const digitText = isCompact ? 'text-lg font-bold' : 'text-[23px] font-medium';
  const digitTextBold = isCompact ? 'text-lg font-bold' : 'text-[23px] font-semibold';
  const fnText = isCompact ? 'text-sm font-semibold' : 'text-[13px] font-semibold';

  switch (padStyle) {
    case 'tactile':
      return `${base} ${radius} border border-[var(--line-strong)] border-b-[4px] shadow-xs ${
        isFn
          ? `bg-[var(--surface-alt)] text-[var(--mute)] hover:text-[var(--ink)] ${fnText} active:border-b active:translate-y-[2px]`
          : `bg-[var(--surface)] text-[var(--ink)] font-num ${digitTextBold} active:border-b active:translate-y-[2px]`
      }`;
    case 'blueprint':
      return `${base} ${radius} border border-[var(--line-strong)] ${
        isFn
          ? 'bg-[var(--surface-alt)] text-[var(--ink)] text-xs font-semibold tracking-tight active:bg-[var(--line)]'
          : `bg-[var(--surface)] text-[var(--ink)] font-mono-num ${
              isCompact ? 'text-lg' : 'text-[22px]'
            } font-bold active:bg-[var(--surface-alt)]`
      }`;
    case 'minimal':
      return `${base} ${radius} border border-transparent ${
        isFn
          ? `bg-transparent text-[var(--mute)] hover:text-[var(--ink)] ${fnText} active:bg-[var(--surface-alt)]`
          : `bg-[var(--surface-alt)] text-[var(--ink)] font-num ${digitText} active:bg-[var(--line)]`
      }`;
    case 'neon':
      return `${base} ${radius} ${
        isFn
          ? `cc-pad-neon-fn text-[var(--mute)] hover:text-[var(--ink)] ${fnText}`
          : `cc-pad-neon text-[var(--ink)] font-num ${digitTextBold}`
      }`;
    case 'glass':
      return `${base} ${radius} cc-pad-glass ${
        isFn
          ? `text-[var(--mute)] hover:text-[var(--ink)] ${fnText}`
          : `text-[var(--ink)] font-num ${digitText}`
      }`;
    case 'arcade':
      return `${base} ${radius} ${
        isFn
          ? `cc-pad-arcade-fn bg-[var(--surface-alt)] text-[var(--ink)] ${fnText}`
          : `cc-pad-arcade bg-[var(--surface)] text-[var(--ink)] font-num ${digitTextBold}`
      }`;
    case 'classic':
    default:
      return `${base} ${radius} border shadow-xs ${
        isFn
          ? `bg-[var(--surface-alt)] border-[var(--line)] text-[var(--mute)] hover:text-[var(--ink)] ${fnText} active:bg-[var(--line)]`
          : `bg-[var(--surface)] border-[var(--line-strong)] text-[var(--ink)] font-num ${digitText} active:bg-[var(--surface-alt)]`
      }`;
  }
}

interface NumberPadProps {
  padStyle: PadStyleId;
  guided: boolean;
  helpAllowed?: boolean;
  disabled?: boolean;
  allowDecimal?: boolean;
  onKey: (key: string) => void;
}

const ARENA_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'help', '0', 'del'] as const;
const ARENA_TOP_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export const NumberPad: React.FC<NumberPadProps> = ({
  padStyle,
  guided,
  helpAllowed = true,
  disabled = false,
  allowDecimal = false,
  onKey,
}) => {
  if (allowDecimal) {
    return (
      <div
        data-pad-style={padStyle}
        data-decimal="true"
        className="w-full max-w-[400px] mx-auto flex flex-col gap-1.5 sm:gap-2"
        role="group"
        aria-label="Number keypad"
      >
        <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
          {ARENA_TOP_DIGITS.map((k) => (
            <button
              key={k}
              type="button"
              disabled={disabled}
              onClick={() => onKey(k)}
              className={getPadKeyClasses(padStyle, false)}
            >
              {k}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-1.5 sm:gap-2">
          <button
            type="button"
            disabled={disabled || !helpAllowed}
            aria-label={guided ? 'Show hint' : 'Show guided steps'}
            onClick={() => onKey('help')}
            className={`${getPadKeyClasses(padStyle, true)} text-[12px]`}
          >
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <Lightbulb className="w-3.5 h-3.5 shrink-0" />
              <span>{guided ? 'Hint' : 'Steps'}</span>
            </span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onKey('0')}
            className={getPadKeyClasses(padStyle, false)}
          >
            0
          </button>
          <button
            type="button"
            disabled={disabled}
            aria-label="Decimal point"
            onClick={() => onKey('.')}
            className={getPadKeyClasses(padStyle, false)}
          >
            .
          </button>
          <button
            type="button"
            disabled={disabled}
            aria-label="Delete last digit"
            onClick={() => onKey('del')}
            className={getPadKeyClasses(padStyle, true)}
          >
            <Delete className="w-5 h-5" />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-pad-style={padStyle}
      className="grid grid-cols-3 gap-1.5 sm:gap-2 w-full max-w-[400px] mx-auto"
      role="group"
      aria-label="Number keypad"
    >
      {ARENA_KEYS.map((k) => {
        if (k === 'help') {
          return (
            <button
              key={k}
              type="button"
              disabled={disabled || !helpAllowed}
              aria-label={guided ? 'Show hint' : 'Show guided steps'}
              onClick={() => onKey('help')}
              className={getPadKeyClasses(padStyle, true)}
            >
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <Lightbulb className="w-4 h-4 shrink-0" />
                <span>{guided ? 'Hint' : 'Steps'}</span>
              </span>
            </button>
          );
        }
        if (k === 'del') {
          return (
            <button
              key={k}
              type="button"
              disabled={disabled}
              aria-label="Delete last digit"
              onClick={() => onKey('del')}
              className={getPadKeyClasses(padStyle, true)}
            >
              <Delete className="w-5 h-5" />
            </button>
          );
        }
        return (
          <button
            key={k}
            type="button"
            disabled={disabled}
            onClick={() => onKey(k)}
            className={getPadKeyClasses(padStyle, false)}
          >
            {k}
          </button>
        );
      })}
    </div>
  );
};

interface CompactNumericPadProps {
  padStyle?: PadStyleId;
  allowDecimal?: boolean;
  onDigit: (d: string) => void;
  onDelete: () => void;
  onSubmit: () => void;
  submitDisabled: boolean;
  submitLabel: string;
}

const COMPACT_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;

export const CompactNumericPad: React.FC<CompactNumericPadProps> = ({
  padStyle = 'classic',
  allowDecimal = false,
  onDigit,
  onDelete,
  onSubmit,
  submitDisabled,
  submitLabel,
}) => {
  if (allowDecimal) {
    return (
      <div
        data-pad-style={padStyle}
        data-decimal="true"
        role="group"
        aria-label="Number keypad"
        className="flex flex-col gap-2 select-none"
      >
        <div className="grid grid-cols-3 gap-2">
          {COMPACT_DIGITS.map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => onDigit(k)}
              className={getPadKeyClasses(padStyle, false, false, 'compact')}
            >
              {k}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-2">
          <button
            type="button"
            aria-label="Delete last digit"
            onClick={onDelete}
            className={getPadKeyClasses(padStyle, true, false, 'compact')}
          >
            <Delete className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => onDigit('0')}
            className={getPadKeyClasses(padStyle, false, false, 'compact')}
          >
            0
          </button>
          <button
            type="button"
            aria-label="Decimal point"
            onClick={() => onDigit('.')}
            className={getPadKeyClasses(padStyle, false, false, 'compact')}
          >
            .
          </button>
          <button
            type="button"
            disabled={submitDisabled}
            onClick={onSubmit}
            className={getPadKeyClasses(padStyle, true, true, 'compact')}
          >
            {submitLabel}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      data-pad-style={padStyle}
      role="group"
      aria-label="Number keypad"
      className="grid grid-cols-3 gap-2 select-none"
    >
      {COMPACT_DIGITS.map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => onDigit(k)}
          className={getPadKeyClasses(padStyle, false, false, 'compact')}
        >
          {k}
        </button>
      ))}
      <button
        type="button"
        aria-label="Delete last digit"
        onClick={onDelete}
        className={getPadKeyClasses(padStyle, true, false, 'compact')}
      >
        <Delete className="w-5 h-5" />
      </button>
      <button
        type="button"
        onClick={() => onDigit('0')}
        className={getPadKeyClasses(padStyle, false, false, 'compact')}
      >
        0
      </button>
      <button
        type="button"
        disabled={submitDisabled}
        onClick={onSubmit}
        className={getPadKeyClasses(padStyle, true, true, 'compact')}
      >
        {submitLabel}
      </button>
    </div>
  );
};

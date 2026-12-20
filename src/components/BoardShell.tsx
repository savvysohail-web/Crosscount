import React from 'react';

interface BoardShellProps {
  prompt: string;
  guided: boolean;
  isLongStep?: boolean;
  equation: React.ReactNode;
  shakeTarget: 'none' | 'eq' | 'slots';
  slotCount: number;
  shown: string;
  fillDirection: 'rtl' | 'ltr';
  showActiveCursor?: boolean;
  slotStatus: 'idle' | 'ok' | 'bad';
  children: React.ReactNode;
}

export const BoardShell: React.FC<BoardShellProps> = ({
  prompt,
  guided,
  isLongStep = false,
  equation,
  shakeTarget,
  slotCount,
  shown,
  fillDirection,
  showActiveCursor = true,
  slotStatus,
  children,
}) => {
  const eqSizeClass = guided
    ? isLongStep
      ? 'text-[clamp(22px,3.6dvh,32px)] leading-[1.08] cc-board-eq-guided-long'
      : 'text-[clamp(28px,4.5dvh,36px)] leading-[1.06] cc-board-eq-guided'
    : 'text-[clamp(40px,6.1dvh,48px)] leading-none cc-board-eq-unguided';

  return (
    <div className="cc-board-card cc-card-featured rounded-2xl w-full flex-1 min-h-0 px-3 py-2 sm:px-5 sm:py-3 flex flex-col items-center justify-between gap-1 sm:gap-2 overflow-hidden">
      {/* Step Prompt */}
      <p className="w-full shrink-0 text-[12px] sm:text-[14px] font-medium text-[var(--mute)] leading-snug text-center break-words px-1">
        {prompt}
      </p>

      {/* Active Equation / Step Readout */}
      <div
        data-testid="board-equation"
        className={`w-full shrink-0 font-num font-bold flex flex-wrap items-center justify-center gap-x-1.5 gap-y-0.5 text-center tracking-tight px-1 ${eqSizeClass} ${
          shakeTarget === 'eq' ? 'animate-shake' : ''
        }`}
        aria-live="polite"
      >
        {equation}
      </div>

      {/* Responsive SVG Board Stage (fills remaining height without overflowing) */}
      <div className="relative flex-1 min-h-0 w-full flex items-center justify-center overflow-hidden">
        {children}
      </div>

      {/* Answer Slots */}
      <div
        data-testid="board-slots"
        className={`shrink-0 flex items-center justify-center gap-1.5 sm:gap-2 ${
          shakeTarget === 'slots' ? 'animate-shake' : ''
        } ${slotStatus === 'ok' ? 'animate-correct-pulse' : ''}`}
      >
        {Array.from({ length: slotCount }).map((_, i) => {
          const fromRight = slotCount - 1 - i;
          const char =
            fillDirection === 'rtl'
              ? fromRight < shown.length
                ? shown[shown.length - 1 - fromRight]
                : ''
              : i < shown.length
              ? shown[i]
              : '';
          const isCurrent =
            showActiveCursor &&
            slotStatus === 'idle' &&
            (fillDirection === 'rtl'
              ? fromRight === shown.length
              : i === shown.length);

          let slotStyle =
            'bg-[var(--surface-alt)] border-[var(--line)] text-[var(--ink)]';
          if (slotStatus === 'ok') {
            slotStyle =
              'bg-[var(--ok-soft)] border-[var(--ok)] text-[var(--ok)]';
          } else if (slotStatus === 'bad') {
            slotStyle =
              'bg-[var(--bad-soft)] border-[var(--bad)] text-[var(--bad)]';
          } else if (isCurrent) {
            slotStyle =
              'bg-[var(--surface)] border-[var(--ink)] text-[var(--ink)] shadow-[var(--shadow-focus)]';
          }

          return (
            <span
              key={`${i}-${char}`}
              data-testid="answer-slot"
              className={`cc-answer-slot ${
                slotCount >= 6
                  ? 'w-[38px] min-[360px]:w-[42px] sm:w-[46px] text-[clamp(22px,3.4dvh,28px)]'
                  : 'w-[46px] sm:w-[48px] text-[clamp(26px,3.8dvh,30px)]'
              } h-[clamp(46px,7dvh,56px)] rounded-xl border-2 grid place-items-center font-num font-bold leading-none transition-colors duration-150 relative ${slotStyle} ${
                char ? 'animate-slot-pop' : ''
              }`}
            >
              {char}
              {isCurrent && !char && (
                <span
                  aria-hidden="true"
                  className="w-4 h-0.5 rounded-full bg-[var(--accent)]"
                />
              )}
            </span>
          );
        })}
      </div>
    </div>
  );
};

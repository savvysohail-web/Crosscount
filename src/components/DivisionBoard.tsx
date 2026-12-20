import React from 'react';
import { DivisionStep } from '../utils/math';
import { BoardShell } from './BoardShell';

interface DivisionBoardProps {
  dividend: number;
  divisor: number;
  guided: boolean;
  stepParts: DivisionStep | null;
  buf: string;
  out: string;
  slotStatus: 'idle' | 'ok' | 'bad';
  shakeTarget: 'none' | 'eq' | 'slots';
}

export const DivisionBoard: React.FC<DivisionBoardProps> = ({
  dividend,
  divisor,
  guided,
  stepParts,
  buf,
  out,
  slotStatus,
  shakeTarget,
}) => {
  const quotient = divisor >= 2 ? dividend / divisor : 0;
  const quotientLen = Math.max(1, String(quotient).length);
  const digits = String(dividend).split('');
  const digitCount = digits.length;
  const shown = guided ? out : buf;

  // Dynamic SVG geometry matching OperationBoard proportions cleanly for 2–4 digits
  const spacing = digitCount >= 4 ? 76 : 86;
  const radius = digitCount >= 4 ? 32 : 36;
  const firstCx = digitCount >= 4 ? 82 : 104;
  const lastCx = firstCx + (digitCount - 1) * spacing;
  const viewWidth = Math.max(256, lastCx + radius + 24);
  const divisorCx = Math.round((firstCx + lastCx) / 2);

  // Determine which dividend digits belong to the current working number
  const isActiveDigit = (idx: number): boolean => {
    if (!guided || !stepParts) return false;
    return idx >= stepParts.dividendStartIdx && idx <= stepParts.dividendEndIdx;
  };
  const isCompletedDigit = (idx: number): boolean => {
    if (!guided || !stepParts) return false;
    return idx < stepParts.dividendStartIdx;
  };

  // Connector line midpoint from active dividend digit(s) to the divisor circle
  const activeMidX =
    guided && stepParts
      ? (firstCx +
          stepParts.dividendStartIdx * spacing +
          firstCx +
          stepParts.dividendEndIdx * spacing) /
        2
      : divisorCx;

  let prompt = 'Type the answer, first digit first.';
  if (guided && stepParts) {
    if (
      stepParts.isFirstStep &&
      stepParts.dividendEndIdx > stepParts.dividendStartIdx
    ) {
      prompt = `${digits[0]} < ${divisor}, so start with ${stepParts.workingNumber}. How many ${divisor}s fit?`;
    } else if (stepParts.workingNumber < divisor) {
      prompt = `Step ${stepParts.stepIndex + 1}: ${stepParts.workingNumber} < ${divisor} — write 0 and keep ${stepParts.workingNumber} left over.`;
    } else {
      prompt = `Step ${stepParts.stepIndex + 1}: ${stepParts.workingNumber} ÷ ${divisor} — how many ${divisor}s fit?`;
    }
  }

  return (
    <BoardShell
      prompt={prompt}
      guided={guided}
      isLongStep={Boolean(guided && stepParts && stepParts.workingNumber >= 10)}
      shakeTarget={shakeTarget}
      slotCount={quotientLen}
      shown={shown}
      fillDirection="ltr"
      showActiveCursor={true}
      slotStatus={slotStatus}
      equation={
        guided && stepParts ? (
          <>
            <span>
              {stepParts.workingNumber} ÷ {divisor}
            </span>
            <span className="text-[var(--mute)] font-medium text-[0.72em] px-1">
              ({divisor} × ?)
            </span>
            <span className="inline-flex items-center justify-center min-w-[1.8ch] px-1.5 border-b-[3px] border-[var(--accent)] text-[var(--ink)]">
              {buf || '?'}
            </span>
          </>
        ) : (
          <span>
            {dividend} ÷ {divisor}
          </span>
        )
      }
    >
      <svg
        viewBox={`0 0 ${viewWidth} 202`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`${dividend} divided by ${divisor}`}
        className={`w-full h-full max-h-[260px] ${
          digitCount >= 4 ? 'max-w-[380px]' : digitCount === 3 ? 'max-w-[348px]' : 'max-w-[296px]'
        }`}
      >
        {/* Subtle horizontal dotted divider (matches OperationBoard) */}
        <line
          x1="48"
          y1="101"
          x2={viewWidth - 12}
          y2="101"
          stroke="var(--line)"
          strokeWidth="1.5"
          strokeDasharray="4 4"
          opacity="0.7"
        />

        {/* Active prefix bracket when starting with 2 digits */}
        {guided &&
          stepParts &&
          stepParts.dividendEndIdx > stepParts.dividendStartIdx && (
            <line
              x1={firstCx + stepParts.dividendStartIdx * spacing}
              y1={46}
              x2={firstCx + stepParts.dividendEndIdx * spacing}
              y2={46}
              stroke="var(--accent)"
              strokeWidth={radius * 2}
              strokeLinecap="round"
              opacity="0.18"
            />
          )}

        {/* Active connector line from working dividend digit(s) to divisor */}
        {guided && stepParts && (
          <path
            d={`M ${activeMidX} ${46 + radius + 2} L ${activeMidX} 101 L ${divisorCx} 101 L ${divisorCx} ${156 - radius - 2}`}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-draw-line"
          />
        )}

        {/* Top row: dividend digits in circles */}
        {digits.map((ch, idx) => {
          const cx = firstCx + idx * spacing;
          const active = isActiveDigit(idx);
          const done = isCompletedDigit(idx);
          return (
            <g
              key={`div-${idx}`}
              data-active={active ? 'true' : 'false'}
              style={{ opacity: done ? 0.42 : 1 }}
              className="transition-opacity duration-150"
            >
              <circle
                cx={cx}
                cy={46}
                r={radius}
                fill={active ? 'var(--accent)' : 'var(--surface-alt)'}
                stroke={active ? 'var(--accent)' : 'var(--line-strong)'}
                strokeWidth={active ? 0 : 1.5}
                className="transition-colors duration-150"
              />
              <text
                x={cx}
                y={47}
                textAnchor="middle"
                dominantBaseline="central"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontWeight: 700,
                  fontSize: digitCount >= 4 ? '44px' : '50px',
                  fill: active ? 'var(--on-accent)' : 'var(--ink)',
                }}
              >
                {ch}
              </text>
            </g>
          );
        })}

        {/* Second row: division symbol (÷) and divisor circle */}
        <text
          x={Math.max(30, divisorCx - radius - 38)}
          y={156}
          textAnchor="middle"
          dominantBaseline="central"
          style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 700,
            fontSize: '42px',
            fill: 'var(--mute)',
          }}
        >
          ÷
        </text>

        <g data-testid="divisor-circle">
          <circle
            cx={divisorCx}
            cy={156}
            r={radius}
            fill={guided && stepParts ? 'var(--accent)' : 'var(--surface-alt)'}
            stroke={guided && stepParts ? 'var(--accent)' : 'var(--line-strong)'}
            strokeWidth={guided && stepParts ? 0 : 1.5}
            className="transition-colors duration-150"
          />
          <text
            x={divisorCx}
            y={157}
            textAnchor="middle"
            dominantBaseline="central"
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: digitCount >= 4 ? '44px' : '50px',
              fill: guided && stepParts ? 'var(--on-accent)' : 'var(--ink)',
            }}
          >
            {divisor}
          </text>
        </g>
      </svg>
    </BoardShell>
  );
};

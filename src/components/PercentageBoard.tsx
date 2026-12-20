import React from 'react';
import { formatHundredths, pctAmountHundredths, PercentageStep } from '../utils/math';
import { BoardShell } from './BoardShell';

interface PercentageBoardProps {
  pct: number;
  amount: number;
  guided: boolean;
  stepParts: PercentageStep | null;
  buf: string;
  slotStatus: 'idle' | 'ok' | 'bad';
  shakeTarget: 'none' | 'eq' | 'slots';
}

export const PercentageBoard: React.FC<PercentageBoardProps> = ({
  pct,
  amount,
  guided,
  stepParts,
  buf,
  slotStatus,
  shakeTarget,
}) => {
  const answerFormatted = formatHundredths(pctAmountHundredths(pct, amount));
  const targetStr = guided && stepParts ? stepParts.formattedValue : answerFormatted;
  const slotCount = Math.max(1, targetStr.length);
  const amountDigits = String(amount).split('');
  const digitCount = amountDigits.length;

  // Dynamic SVG geometry matching DivisionBoard proportions cleanly for 2–4 amount digits
  const spacing = digitCount >= 4 ? 76 : 86;
  const radius = digitCount >= 4 ? 32 : 36;
  const firstCx = digitCount >= 4 ? 72 : digitCount === 3 ? 86 : 114;
  const lastCx = firstCx + (digitCount - 1) * spacing;
  const viewWidth = Math.max(296, lastCx + radius + 24);
  const pctCx = Math.round((firstCx + lastCx) / 2);

  // Highlight active elements based on the current guided step
  const pctActive = Boolean(
    guided &&
      stepParts &&
      (stepParts.kind === 'tens_part' ||
        stepParts.kind === 'five_pct' ||
        stepParts.kind === 'total')
  );
  const amountActive = Boolean(guided && stepParts && stepParts.kind === 'ten_pct');

  let prompt = 'Type the answer.';
  if (guided && stepParts) {
    if (stepParts.kind === 'ten_pct') {
      prompt = `${stepParts.label}: find 10% of ${amount} (divide by 10).`;
    } else if (stepParts.kind === 'tens_part') {
      const tens = Math.floor(pct / 10);
      prompt = `${stepParts.label}: multiply 10% (${formatHundredths(stepParts.tenPctHundredths)}) by ${tens}.`;
    } else if (stepParts.kind === 'five_pct') {
      prompt = `${stepParts.label}: find 5% — take half of ${formatHundredths(stepParts.tenPctHundredths)}.`;
    } else {
      prompt = `${stepParts.label}: add ${formatHundredths(stepParts.runningTotalBeforeHundredths)} + ${formatHundredths(stepParts.fivePctHundredths)} to finish.`;
    }
  }

  return (
    <BoardShell
      prompt={prompt}
      guided={guided}
      isLongStep={Boolean(guided && stepParts && stepParts.expression.length >= 12)}
      shakeTarget={shakeTarget}
      slotCount={slotCount}
      shown={buf}
      fillDirection="ltr"
      showActiveCursor={true}
      slotStatus={slotStatus}
      equation={
        guided && stepParts ? (
          <>
            <span>{stepParts.expression}</span>
            <span className="text-[var(--mute)] font-medium text-[0.78em] px-0.5">=</span>
            <span className="inline-flex items-center justify-center min-w-[2.2ch] px-1.5 border-b-[3px] border-[var(--accent)] text-[var(--ink)]">
              {buf || '?'}
            </span>
          </>
        ) : (
          <span>
            {pct}% of {amount}
          </span>
        )
      }
    >
      <svg
        viewBox={`0 0 ${viewWidth} 202`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`${pct} percent of ${amount}`}
        className={`w-full h-full max-h-[260px] ${
          digitCount >= 4 ? 'max-w-[380px]' : digitCount === 3 ? 'max-w-[348px]' : 'max-w-[296px]'
        }`}
      >
        {/* Subtle horizontal dotted divider (matches DivisionBoard / OperationBoard) */}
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

        {/* Active connector line from percentage chip to amount row */}
        {guided && stepParts && (
          <path
            d={`M ${pctCx} ${46 + radius + 2} L ${pctCx} 101 L ${pctCx} ${156 - radius - 2}`}
            fill="none"
            stroke="var(--accent)"
            strokeWidth={5}
            strokeLinecap="round"
            strokeLinejoin="round"
            className="animate-draw-line"
          />
        )}

        {/* Top row: Percentage circle chip + "of" word */}
        <g data-testid="pct-circle">
          <circle
            cx={pctCx}
            cy={46}
            r={radius + 2}
            fill={pctActive ? 'var(--accent)' : 'var(--surface-alt)'}
            stroke={pctActive ? 'var(--accent)' : 'var(--line-strong)'}
            strokeWidth={pctActive ? 0 : 1.5}
            className="transition-colors duration-150"
          />
          <text
            x={pctCx}
            y={47}
            textAnchor="middle"
            dominantBaseline="central"
            style={{
              fontFamily: 'var(--font-display)',
              fontWeight: 700,
              fontSize: pct >= 10 ? (digitCount >= 4 ? '28px' : '31px') : '34px',
              fill: pctActive ? 'var(--on-accent)' : 'var(--ink)',
            }}
          >
            {pct}%
          </text>
        </g>

        {/* "of" label on the divider line left of center */}
        <text
          x={Math.max(30, firstCx - 30)}
          y={156}
          textAnchor="middle"
          dominantBaseline="central"
          style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 600,
            fontSize: '26px',
            fill: 'var(--mute)',
          }}
        >
          of
        </text>

        {/* Bottom row: Amount digits in circles */}
        {amountDigits.map((ch, idx) => {
          const cx = firstCx + idx * spacing;
          return (
            <g
              key={`pct-amt-${idx}`}
              data-active={amountActive ? 'true' : 'false'}
              className="transition-opacity duration-150"
            >
              <circle
                cx={cx}
                cy={156}
                r={radius}
                fill={amountActive ? 'var(--accent)' : 'var(--surface-alt)'}
                stroke={amountActive ? 'var(--accent)' : 'var(--line-strong)'}
                strokeWidth={amountActive ? 0 : 1.5}
                className="transition-colors duration-150"
              />
              <text
                x={cx}
                y={157}
                textAnchor="middle"
                dominantBaseline="central"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontWeight: 700,
                  fontSize: digitCount >= 4 ? '42px' : '48px',
                  fill: amountActive ? 'var(--on-accent)' : 'var(--ink)',
                }}
              >
                {ch}
              </text>
            </g>
          );
        })}
      </svg>
    </BoardShell>
  );
};

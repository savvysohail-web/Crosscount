import React from 'react';
import {
  LinearStepParts,
  getLinearMaxSlotCount,
  getLinearStepCount,
} from '../utils/math';
import { BoardShell } from './BoardShell';

interface OperationBoardProps {
  operation: 'addition' | 'subtraction';
  a: number;
  b: number;
  guided: boolean;
  stepParts: LinearStepParts | null;
  buf: string;
  out: string;
  slotStatus: 'idle' | 'ok' | 'bad';
  shakeTarget: 'none' | 'eq' | 'slots';
}

export const OperationBoard: React.FC<OperationBoardProps> = ({
  operation,
  a,
  b,
  guided,
  stepParts,
  buf,
  out,
  slotStatus,
  shakeTarget,
}) => {
  const symbol = operation === 'addition' ? '+' : '−';
  const answer = operation === 'addition' ? a + b : a - b;
  const answerLen = String(answer).length;
  const numCols = stepParts ? stepParts.numCols : getLinearStepCount(a, b);
  const shown = guided ? out : buf;
  const slotCount = guided
    ? getLinearMaxSlotCount(operation, a, b)
    : answerLen;
  const isLongStep = Boolean(guided && stepParts && stepParts.text.length >= 11);

  const toColDigits = (n: number): Array<string | null> => {
    const str = String(n).padStart(numCols, ' ');
    return str.split('').map((ch) => (ch === ' ' ? null : ch));
  };

  const topDigits = toColDigits(a);
  const botDigits = toColDigits(b);
  const colXs = numCols === 3 ? [112, 200, 288] : [112, 200];
  const viewWidth = numCols === 3 ? 336 : 248;

  return (
    <BoardShell
      prompt={
        guided && stepParts ? stepParts.ask : 'Type the answer, first digit first'
      }
      guided={guided}
      isLongStep={isLongStep}
      shakeTarget={shakeTarget}
      slotCount={slotCount}
      shown={shown}
      fillDirection="ltr"
      showActiveCursor={!guided}
      slotStatus={slotStatus}
      equation={
        guided && stepParts ? (
          <>
            <span>{stepParts.text}</span>
            <span>=</span>
            <span className="inline-flex items-center justify-center min-w-[2.4ch] px-1.5 border-b-[3px] border-[var(--accent)] text-[var(--ink)]">
              {buf || '?'}
            </span>
          </>
        ) : (
          <span>
            {a} {symbol} {b}
          </span>
        )
      }
    >
      <svg
        viewBox={`0 0 ${viewWidth} 202`}
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`${a} ${operation === 'addition' ? 'plus' : 'minus'} ${b}`}
        className={`w-full h-full max-h-[260px] ${
          numCols === 3 ? 'max-w-[356px]' : 'max-w-[300px]'
        }`}
      >
        {/* Subtle horizontal divider */}
        <line
          x1="72"
          y1="101"
          x2={viewWidth - 8}
          y2="101"
          stroke="var(--line)"
          strokeWidth="1.5"
          strokeDasharray="4 4"
          opacity="0.7"
        />

        {/* Active Place-Value Column Connector Line */}
        {guided &&
          stepParts &&
          colXs.map((cx, colIdx) => {
            if (colIdx !== stepParts.hiCol) return null;
            const hasBottom = botDigits[colIdx] !== null;
            return (
              <line
                key={`line-${colIdx}`}
                x1={cx}
                y1={86}
                x2={cx}
                y2={hasBottom ? 116 : 101}
                stroke="var(--accent)"
                strokeWidth={5.5}
                strokeLinecap="round"
                className="opacity-100 animate-draw-line"
              />
            );
          })}

        {/* Stacked Digit Circles (Aligned by Place Value) */}
        {colXs.map((cx, colIdx) => {
          const isActiveCol = Boolean(guided && stepParts && stepParts.hiCol === colIdx);
          const topCh = topDigits[colIdx];
          const botCh = botDigits[colIdx];

          return (
            <g key={`col-${colIdx}`}>
              {topCh !== null && (
                <g>
                  <circle
                    cx={cx}
                    cy={46}
                    r={38}
                    fill={isActiveCol ? 'var(--accent)' : 'var(--surface-alt)'}
                    stroke={isActiveCol ? 'var(--accent)' : 'var(--line-strong)'}
                    strokeWidth={isActiveCol ? 0 : 1.5}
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
                      fontSize: '52px',
                      fill: isActiveCol ? 'var(--on-accent)' : 'var(--ink)',
                    }}
                  >
                    {topCh}
                  </text>
                </g>
              )}

              {botCh !== null && (
                <g>
                  <circle
                    cx={cx}
                    cy={156}
                    r={38}
                    fill={isActiveCol ? 'var(--accent)' : 'var(--surface-alt)'}
                    stroke={isActiveCol ? 'var(--accent)' : 'var(--line-strong)'}
                    strokeWidth={isActiveCol ? 0 : 1.5}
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
                      fontSize: '52px',
                      fill: isActiveCol ? 'var(--on-accent)' : 'var(--ink)',
                    }}
                  >
                    {botCh}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Operator (+ or −) */}
        <text
          x="36"
          y="156"
          textAnchor="middle"
          dominantBaseline="central"
          style={{
            fontFamily: 'var(--font-display)',
            fontWeight: 700,
            fontSize: '40px',
            fill: 'var(--mute)',
          }}
        >
          {symbol}
        </text>
      </svg>
    </BoardShell>
  );
};

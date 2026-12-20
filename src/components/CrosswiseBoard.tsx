import React from 'react';
import { StepParts } from '../utils/math';
import { BoardShell } from './BoardShell';

interface CrosswiseBoardProps {
  a: number;
  b: number;
  guided: boolean;
  stepParts: StepParts | null;
  carry: number;
  practiceCarry?: number;
  buf: string;
  out: string;
  slotStatus: 'idle' | 'ok' | 'bad';
  shakeTarget: 'none' | 'eq' | 'slots';
}

export const CrosswiseBoard: React.FC<CrosswiseBoardProps> = ({
  a,
  b,
  guided,
  stepParts,
  carry,
  practiceCarry = 0,
  buf,
  out,
  slotStatus,
  shakeTarget,
}) => {
  const digits = [Math.floor(a / 10), a % 10, Math.floor(b / 10), b % 10];
  const answerLen = String(a * b).length;
  const shown = guided ? out : [...buf].reverse().join('');
  const displayedCarry = guided ? carry : practiceCarry;
  const isLongStep = Boolean(guided && stepParts && stepParts.lines.length > 1);

  return (
    <BoardShell
      prompt={
        guided && stepParts ? stepParts.ask : 'Type the answer, last digit first'
      }
      guided={guided}
      isLongStep={isLongStep}
      shakeTarget={shakeTarget}
      slotCount={answerLen}
      shown={shown}
      fillDirection="rtl"
      showActiveCursor
      slotStatus={slotStatus}
      equation={
        guided && stepParts ? (
          <>
            <span>{stepParts.text}</span>
            {stepParts.carryShown > 0 && (
              <span className="text-[var(--carry)] font-bold">
                + {stepParts.carryShown}
              </span>
            )}
            <span>=</span>
            <span className="inline-flex items-center justify-center min-w-[2.1ch] px-1.5 border-b-[3px] border-[var(--accent)] text-[var(--ink)]">
              {buf || '?'}
            </span>
          </>
        ) : (
          <span>
            {a} × {b}
          </span>
        )
      }
    >
      <svg
        viewBox="0 0 248 202"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`${a} times ${b}`}
        className="w-full h-full max-w-[300px] max-h-[260px]"
      >
        {/* Subtle horizontal divider */}
        <line
          x1="72"
          y1="101"
          x2="240"
          y2="101"
          stroke="var(--line)"
          strokeWidth="1.5"
          strokeDasharray="4 4"
          opacity="0.7"
        />

        {/* Active Connection Lines */}
        <line
          x1="200"
          y1="86"
          x2="200"
          y2="116"
          stroke="var(--accent)"
          strokeWidth={5.5}
          strokeLinecap="round"
          className={
            stepParts?.lines.includes('lR')
              ? 'opacity-100 animate-draw-line'
              : 'opacity-0'
          }
        />
        <line
          x1="137"
          y1="77"
          x2="175"
          y2="125"
          stroke="var(--accent)"
          strokeWidth={5.5}
          strokeLinecap="round"
          className={
            stepParts?.lines.includes('lX1')
              ? 'opacity-100 animate-draw-line'
              : 'opacity-0'
          }
        />
        <line
          x1="175"
          y1="77"
          x2="137"
          y2="125"
          stroke="var(--accent)"
          strokeWidth={5.5}
          strokeLinecap="round"
          className={
            stepParts?.lines.includes('lX2')
              ? 'opacity-100 animate-draw-line'
              : 'opacity-0'
          }
        />
        <line
          x1="112"
          y1="86"
          x2="112"
          y2="116"
          stroke="var(--accent)"
          strokeWidth={5.5}
          strokeLinecap="round"
          className={
            stepParts?.lines.includes('lL')
              ? 'opacity-100 animate-draw-line'
              : 'opacity-0'
          }
        />

        {/* Carry visual badge in guided mode or Practice carry scratchpad */}
        {displayedCarry > 0 && (
          <g className="animate-badge-pop">
            <rect
              x="8"
              y="30"
              width="56"
              height="30"
              rx="8"
              fill="var(--carry-soft)"
              stroke="var(--carry)"
              strokeWidth="1.5"
            />
            <text
              x="36"
              y="46"
              textAnchor="middle"
              dominantBaseline="central"
              style={{
                fontFamily: 'var(--font-display)',
                fontSize: '15px',
                fontWeight: 700,
                fill: 'var(--carry)',
              }}
            >
              +{displayedCarry}
            </text>
          </g>
        )}

        {/* Digit Nodes */}
        {[
          { cx: 112, cy: 46 },
          { cx: 200, cy: 46 },
          { cx: 112, cy: 156 },
          { cx: 200, cy: 156 },
        ].map((pos, idx) => {
          const active = Boolean(stepParts && stepParts.hi.includes(idx));
          return (
            <g key={idx}>
              <circle
                cx={pos.cx}
                cy={pos.cy}
                r={38}
                fill={active ? 'var(--accent)' : 'var(--surface-alt)'}
                stroke={active ? 'var(--accent)' : 'var(--line-strong)'}
                strokeWidth={active ? 0 : 1.5}
                className="transition-colors duration-150"
              />
              <text
                x={pos.cx}
                y={pos.cy + 1}
                textAnchor="middle"
                dominantBaseline="central"
                style={{
                  fontFamily: 'var(--font-display)',
                  fontWeight: 700,
                  fontSize: '52px',
                  fill: active ? 'var(--on-accent)' : 'var(--ink)',
                }}
              >
                {digits[idx]}
              </text>
            </g>
          );
        })}

        {/* Multiplication Operator */}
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
          ×
        </text>
      </svg>
    </BoardShell>
  );
};

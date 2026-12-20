import React from 'react';
import { BarChart2, Check, X } from 'lucide-react';
import { Card, EmptyState, IconTile, SectionHeader, StackedProgressBar } from './ui';

interface AccuracyDonutChartProps {
  attempted: number;
  correct: number;
  incorrect: number;
  accuracyPct: number | null;
  rangeLabel: string;
}

export const AccuracyDonutChart: React.FC<AccuracyDonutChartProps> = ({
  attempted,
  correct,
  incorrect,
  accuracyPct,
  rangeLabel,
}) => {
  const correctPct = attempted > 0 ? Math.round((correct / attempted) * 100) : 0;
  const incorrectPct = attempted > 0 ? Math.max(0, 100 - correctPct) : 0;
  const displayAccuracy = accuracyPct ?? correctPct;

  const accuracyTone =
    attempted === 0
      ? 'text-[var(--mute)]'
      : displayAccuracy >= 75
      ? 'text-[var(--ok)]'
      : displayAccuracy >= 50
      ? 'text-[var(--carry)]'
      : 'text-[var(--bad)]';

  return (
    <Card
      as="section"
      aria-label="Accuracy breakdown"
      className="h-full flex flex-col justify-between gap-4"
    >
      <SectionHeader
        title="Accuracy Breakdown"
        subtitle={rangeLabel}
        icon={<BarChart2 className="w-4 h-4" />}
        iconTone="ok"
      />

      {attempted === 0 ? (
        <EmptyState
          compact
          title="No attempts in this period"
          description="Solve problems in Learn, Practice, Race, or Daily Challenge to see your accuracy split."
          className="flex-1"
        />
      ) : (
        <div className="flex-1 flex flex-col justify-between gap-5">
          {/* Headline Accuracy + Horizontal Stacked Breakdown */}
          <div className="space-y-3">
            <div className="flex items-baseline justify-between gap-3">
              <div className="flex items-baseline gap-2">
                <span className={`font-num text-3xl sm:text-4xl font-bold leading-none ${accuracyTone}`}>
                  {displayAccuracy}%
                </span>
                <span className="text-xs font-medium text-[var(--mute)]">
                  accuracy
                </span>
              </div>
              <span className="font-num text-xs font-semibold text-[var(--mute)]">
                {correct.toLocaleString()} / {attempted.toLocaleString()} solved
              </span>
            </div>

            <StackedProgressBar
              size="lg"
              total={attempted}
              ariaLabel={`${displayAccuracy}% accuracy: ${correct} correct and ${incorrect} incorrect out of ${attempted} attempted`}
              segments={[
                { id: 'correct', label: 'Correct', value: correct, tone: 'ok' },
                {
                  id: 'incorrect',
                  label: 'Incorrect',
                  value: incorrect,
                  tone: 'bad',
                  muted: true,
                },
              ]}
            />

            <div className="flex items-center justify-between gap-2 text-[11px] font-num text-[var(--mute)]">
              <span>{correctPct}% correct</span>
              <span>{incorrectPct}% missed</span>
            </div>
          </div>

          {/* Numeric Breakdown Rows */}
          <div className="w-full divide-y divide-[var(--line)] border-t border-[var(--line)] text-sm">
            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2.5 text-xs font-medium text-[var(--ink)]">
                <IconTile tone="ok" size="xs">
                  <Check className="w-3.5 h-3.5" />
                </IconTile>
                Correct answers
              </span>
              <span className="font-num font-bold text-[var(--ok)]">
                {correct.toLocaleString()}
              </span>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-3">
              <span className="inline-flex items-center gap-2.5 text-xs font-medium text-[var(--ink)]">
                <IconTile tone="bad" size="xs">
                  <X className="w-3.5 h-3.5" />
                </IconTile>
                Incorrect answers
              </span>
              <span className="font-num font-bold text-[var(--bad)]">
                {incorrect.toLocaleString()}
              </span>
            </div>

            <div className="pt-2.5 flex items-center justify-between gap-3">
              <span className="text-xs font-medium text-[var(--mute)]">
                Total attempted
              </span>
              <span className="font-num font-bold text-[var(--ink)]">
                {attempted.toLocaleString()}
              </span>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
};

export const AccuracyBreakdownBar = AccuracyDonutChart;

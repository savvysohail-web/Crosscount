import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import { DailyActivitySummary, DailyCompletion } from '../types/game';
import {
  formatDurationShort,
  formatFriendlyDate,
  getMonthCalendarGrid,
  isMeaningfulPracticeDay,
  parseDateKey,
} from '../utils/progression';
import { Card, SectionHeader } from './ui';

interface ActivityCalendarProps {
  dailyActivity: Record<string, DailyActivitySummary>;
  dailyCompletions: Record<string, DailyCompletion>;
  todayKey: string;
  selectedDate: string;
  onSelectDate: (dateKey: string) => void;
}

const WEEKDAY_HEADERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const ActivityCalendar: React.FC<ActivityCalendarProps> = ({
  dailyActivity,
  dailyCompletions,
  todayKey,
  selectedDate,
  onSelectDate,
}) => {
  const todayDate = useMemo(() => parseDateKey(todayKey) ?? new Date(), [todayKey]);
  const [viewCursor, setViewCursor] = useState<{ year: number; month: number }>(() => ({
    year: todayDate.getFullYear(),
    month: todayDate.getMonth(),
  }));

  const isViewingCurrentMonth =
    viewCursor.year === todayDate.getFullYear() &&
    viewCursor.month === todayDate.getMonth();

  const grid = useMemo(
    () => getMonthCalendarGrid(viewCursor.year, viewCursor.month),
    [viewCursor.year, viewCursor.month]
  );

  const monthActiveCount = useMemo(() => {
    let count = 0;
    for (const day of grid.days) {
      if (
        isMeaningfulPracticeDay(
          dailyActivity[day.dateKey],
          Boolean(dailyCompletions[day.dateKey])
        )
      ) {
        count += 1;
      }
    }
    return count;
  }, [dailyActivity, dailyCompletions, grid.days]);

  const shiftMonth = (delta: number) => {
    const next = new Date(viewCursor.year, viewCursor.month + delta, 1);
    setViewCursor({ year: next.getFullYear(), month: next.getMonth() });
  };

  const jumpToToday = () => {
    setViewCursor({ year: todayDate.getFullYear(), month: todayDate.getMonth() });
    onSelectDate(todayKey);
  };

  const selectedSummary = dailyActivity[selectedDate];
  const selectedDaily = dailyCompletions[selectedDate];
  const selectedAttempted = selectedSummary?.attempted ?? 0;
  const selectedCorrect = selectedSummary?.correct ?? 0;
  const selectedAccuracy =
    selectedAttempted > 0
      ? Math.round((selectedCorrect / selectedAttempted) * 100)
      : null;

  return (
    <Card
      as="section"
      aria-label="Monthly activity calendar"
      className="space-y-4"
    >
      {/* Header + Month Controls */}
      <SectionHeader
        title={grid.monthLabel}
        subtitle={`${monthActiveCount} active ${monthActiveCount === 1 ? 'day' : 'days'} this month`}
        icon={<Calendar className="w-4 h-4" />}
        iconTone="accent"
        action={
          <>
            {!isViewingCurrentMonth && (
              <button
                type="button"
                onClick={jumpToToday}
                className="min-h-[44px] px-3 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] transition-colors whitespace-nowrap"
              >
                Today
              </button>
            )}
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => shiftMonth(-1)}
              className="w-11 h-11 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--line-strong)] grid place-items-center transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Next month"
              onClick={() => shiftMonth(1)}
              className="w-11 h-11 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--line-strong)] grid place-items-center transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        }
      />

      {/* Weekday Labels (Mon - Sun) */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-7 gap-1 text-center">
          {WEEKDAY_HEADERS.map((label, idx) => (
            <div
              key={`${label}-${idx}`}
              className="text-[11px] font-semibold text-[var(--mute)] py-0.5"
            >
              {label}
            </div>
          ))}
        </div>

        {/* Calendar Grid */}
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: grid.leadingEmpty }).map((_, idx) => (
            <div key={`empty-${idx}`} aria-hidden="true" className="h-11" />
          ))}

          {grid.days.map((cell) => {
            const summary = dailyActivity[cell.dateKey];
            const dailyComp = dailyCompletions[cell.dateKey];
            const meaningful = isMeaningfulPracticeDay(summary, Boolean(dailyComp));
            const partial = !meaningful && Boolean(summary && summary.attempted > 0);
            const isToday = cell.dateKey === todayKey;
            const isSelected = cell.dateKey === selectedDate;
            const isFuture = cell.dateKey > todayKey;

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() => onSelectDate(cell.dateKey)}
                aria-pressed={isSelected}
                aria-label={`${formatFriendlyDate(cell.dateKey)}${
                  meaningful
                    ? `, ${summary?.correct ?? dailyComp?.score ?? 0} solved`
                    : partial
                    ? `, ${summary?.attempted ?? 0} attempted`
                    : ', no activity'
                }`}
                className={`relative h-11 rounded-xl border flex flex-col items-center justify-center gap-0.5 font-num text-xs transition-colors ${
                  meaningful
                    ? 'bg-[var(--ok-soft)] text-[var(--ink)] font-bold border-[var(--ok)]/30'
                    : partial
                    ? 'bg-[var(--surface-alt)] text-[var(--ink)] font-semibold border-[var(--line)]'
                    : isToday
                    ? 'bg-[var(--surface)] text-[var(--ink)] font-bold border-[var(--ink)]'
                    : isFuture
                    ? 'bg-transparent text-[var(--mute)]/65 border-transparent hover:bg-[var(--surface-alt)]/60'
                    : 'bg-transparent text-[var(--mute)] border-transparent hover:bg-[var(--surface-alt)]'
                } ${
                  isSelected
                    ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--surface)]'
                    : isToday && meaningful
                    ? 'border-[var(--ink)]'
                    : ''
                }`}
              >
                <span className="leading-none">{cell.day}</span>

                {/* Non-hue-only status marker */}
                {meaningful ? (
                  <span className="inline-flex items-center gap-0.5" aria-hidden="true">
                    <span className="w-3.5 h-1 rounded-full bg-[var(--ok)]" />
                  </span>
                ) : partial ? (
                  <span
                    aria-hidden="true"
                    className="w-2.5 h-1 rounded-full bg-[var(--mute)]/65"
                  />
                ) : isToday ? (
                  <span
                    aria-hidden="true"
                    className="w-1.5 h-1 rounded-full bg-[var(--accent)]"
                  />
                ) : (
                  <span aria-hidden="true" className="h-1" />
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Compact Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-[var(--mute)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-[var(--ok-soft)] border border-[var(--ok)]/40 inline-flex items-end justify-center pb-0.5">
            <span className="w-2 h-0.5 rounded-full bg-[var(--ok)]" />
          </span>
          Active streak day
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-[var(--surface-alt)] border border-[var(--line)] inline-flex items-end justify-center pb-0.5">
            <span className="w-1.5 h-0.5 rounded-full bg-[var(--mute)]" />
          </span>
          Quick warmup
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded border border-[var(--ink)] inline-flex items-end justify-center pb-0.5">
            <span className="w-1.5 h-1 rounded-full bg-[var(--accent)]" />
          </span>
          Today
        </span>
      </div>

      {/* Selected Date Breakdown */}
      <div className="rounded-xl bg-[var(--surface-alt)]/55 border border-[var(--line)] px-3.5 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-xs font-semibold text-[var(--ink)]">
            {formatFriendlyDate(selectedDate)}
            {selectedDate === todayKey ? (
              <span className="text-[var(--accent)]"> · Today</span>
            ) : null}
          </div>

          {selectedDaily && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--ok)]">
              <Check className="w-3.5 h-3.5" />
              Daily {selectedDaily.score}/{selectedDaily.total}
            </span>
          )}
        </div>

        {selectedSummary && selectedSummary.attempted > 0 ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div>
              <div className="text-[11px] text-[var(--mute)]">Solved</div>
              <div className="font-num text-sm font-bold text-[var(--ink)]">
                {selectedCorrect}/{selectedAttempted}
                {selectedAccuracy !== null ? (
                  <span className="text-xs font-normal text-[var(--mute)]">
                    {' '}
                    ({selectedAccuracy}%)
                  </span>
                ) : null}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--mute)]">Sessions</div>
              <div className="font-num text-sm font-bold text-[var(--ink)]">
                {selectedSummary.sessions}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--mute)]">Practice Time</div>
              <div className="font-num text-sm font-bold text-[var(--ink)]">
                {formatDurationShort(selectedSummary.durationSec)}
              </div>
            </div>
            <div>
              <div className="text-[11px] text-[var(--mute)]">XP Earned</div>
              <div className="font-num text-sm font-bold text-[var(--ok)]">
                +{selectedSummary.xpEarned}
              </div>
            </div>
          </div>
        ) : selectedDaily ? (
          <p className="text-xs text-[var(--mute)]">
            Completed Daily Challenge ({selectedDaily.score}/{selectedDaily.total} in{' '}
            {selectedDaily.timeSec.toFixed(1)}s).
          </p>
        ) : (
          <p className="text-xs text-[var(--mute)]">
            No recorded practice on this date.
          </p>
        )}
      </div>
    </Card>
  );
};

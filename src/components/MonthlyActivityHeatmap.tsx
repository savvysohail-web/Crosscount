import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react';
import { PlayerProfile } from '../types/game';
import { buildMonthlyHeatmapData } from '../utils/analytics';
import {
  formatDurationShort,
  formatFriendlyDate,
  parseDateKey,
} from '../utils/progression';
import { Card, SectionHeader } from './ui';

interface MonthlyActivityHeatmapProps {
  profile: PlayerProfile;
  todayKey: string;
}

const WEEKDAY_LABELS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export const MonthlyActivityHeatmap: React.FC<MonthlyActivityHeatmapProps> = ({
  profile,
  todayKey,
}) => {
  const todayDate = useMemo(() => parseDateKey(todayKey) ?? new Date(), [todayKey]);

  const [cursor, setCursor] = useState<{ year: number; month: number }>(() => ({
    year: todayDate.getFullYear(),
    month: todayDate.getMonth(),
  }));

  const [inspectedDate, setInspectedDate] = useState<string>(todayKey);

  const heatmap = useMemo(
    () => buildMonthlyHeatmapData(profile, cursor.year, cursor.month, todayDate),
    [cursor.month, cursor.year, profile, todayDate]
  );

  const isCurrentMonth =
    cursor.year === todayDate.getFullYear() &&
    cursor.month === todayDate.getMonth();

  const shiftMonth = (delta: number) => {
    const dt = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: dt.getFullYear(), month: dt.getMonth() });
    const firstKey = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-01`;
    setInspectedDate(
      dt.getFullYear() === todayDate.getFullYear() &&
        dt.getMonth() === todayDate.getMonth()
        ? todayKey
        : firstKey
    );
  };

  const inspectedCell = useMemo(() => {
    return (
      heatmap.cells.find((c) => c.dateKey === inspectedDate) ??
      heatmap.cells.find((c) => c.dateKey === todayKey) ??
      heatmap.cells.find((c) => c.attempted > 0) ??
      heatmap.cells[0]
    );
  }, [heatmap.cells, inspectedDate, todayKey]);

  return (
    <Card
      as="section"
      aria-label="Monthly activity heatmap"
      className="space-y-4"
    >
      {/* Header + Month Controls */}
      <SectionHeader
        title="Monthly Activity Intensity"
        subtitle={heatmap.monthLabel}
        icon={<CalendarDays className="w-4 h-4" />}
        iconTone="ok"
        action={
          <>
            {!isCurrentMonth && (
              <button
                type="button"
                onClick={() => {
                  setCursor({
                    year: todayDate.getFullYear(),
                    month: todayDate.getMonth(),
                  });
                  setInspectedDate(todayKey);
                }}
                className="min-h-[44px] px-3 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] transition-colors whitespace-nowrap"
              >
                This Month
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
              disabled={isCurrentMonth}
              onClick={() => shiftMonth(1)}
              className="w-11 h-11 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--line-strong)] grid place-items-center transition-colors disabled:opacity-40 disabled:pointer-events-none"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        }
      />

      {/* Monthly KPI Summary Row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 pb-3 border-b border-[var(--line)]">
        <div>
          <div className="text-[11px] text-[var(--mute)]">Active Days</div>
          <div className="font-num text-sm sm:text-base font-bold text-[var(--ink)]">
            {heatmap.activeDays}
            <span className="text-xs font-normal text-[var(--mute)]">
              /{heatmap.elapsedDaysInMonth || heatmap.daysInMonth}
            </span>
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[var(--mute)]">Frequency</div>
          <div className="font-num text-sm sm:text-base font-bold text-[var(--ink)]">
            {heatmap.practiceFrequencyPct}%
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[var(--mute)]">Questions Answered</div>
          <div className="font-num text-sm sm:text-base font-bold text-[var(--ink)]">
            {heatmap.totalCorrect}
            <span className="text-xs font-normal text-[var(--mute)]">
              /{heatmap.totalAttempted}
            </span>
          </div>
        </div>
        <div>
          <div className="text-[11px] text-[var(--mute)]">Practice Duration</div>
          <div className="font-num text-sm sm:text-base font-bold text-[var(--ink)]">
            {heatmap.totalDurationSec > 0
              ? formatDurationShort(heatmap.totalDurationSec)
              : '0s'}
          </div>
        </div>
      </div>

      {/* Heatmap Grid */}
      <div className="space-y-1.5">
        <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
          {WEEKDAY_LABELS.map((label, idx) => (
            <div
              key={`${label}-${idx}`}
              className="text-[11px] font-semibold text-[var(--mute)]"
            >
              {label}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
          {Array.from({ length: heatmap.leadingEmpty }).map((_, idx) => (
            <div key={`empty-${idx}`} aria-hidden="true" className="h-11" />
          ))}

          {heatmap.cells.map((cell) => {
            const isToday = cell.dateKey === todayKey;
            const isSelected = inspectedCell?.dateKey === cell.dateKey;

            let toneClass =
              'bg-[var(--surface-alt)]/65 border-[var(--line)] text-[var(--mute)]';

            if (cell.state === 'future' || cell.state === 'pre_member') {
              toneClass =
                'bg-transparent border-dashed border-[var(--line)] text-[var(--mute)]/55';
            } else if (cell.intensity === 1) {
              toneClass =
                'bg-[var(--ok-soft)] border-[var(--ok)]/30 text-[var(--ink)] font-semibold';
            } else if (cell.intensity === 2) {
              toneClass =
                'bg-[var(--ok)]/25 border-[var(--ok)]/45 text-[var(--ink)] font-semibold';
            } else if (cell.intensity === 3) {
              toneClass =
                'bg-[var(--ok)]/55 border-[var(--ok)]/75 text-[var(--ink)] font-bold';
            } else if (cell.intensity === 4) {
              toneClass =
                'bg-[var(--ok)] border-[var(--ok)] text-[var(--on-ok)] font-bold';
            }

            return (
              <button
                key={cell.dateKey}
                type="button"
                onClick={() => setInspectedDate(cell.dateKey)}
                onMouseEnter={() => setInspectedDate(cell.dateKey)}
                aria-pressed={isSelected}
                aria-label={`${formatFriendlyDate(cell.dateKey)}: ${
                  cell.state === 'active'
                    ? `${cell.attempted} attempted, ${cell.correct} correct`
                    : cell.state === 'future'
                    ? 'upcoming date'
                    : cell.state === 'pre_member'
                    ? 'no prior history'
                    : 'inactive day'
                }`}
                className={`h-11 rounded-xl border flex flex-col items-center justify-center gap-0.5 font-num text-xs transition-colors ${toneClass} ${
                  isSelected
                    ? 'ring-2 ring-[var(--accent)] ring-offset-1 ring-offset-[var(--surface)]'
                    : isToday
                    ? 'border-[var(--ink)]'
                    : ''
                }`}
              >
                <span className="leading-none">{cell.day}</span>
                {/* Non-hue-only intensity pips */}
                {cell.intensity > 0 ? (
                  <span className="flex items-center gap-0.5" aria-hidden="true">
                    {Array.from({ length: cell.intensity }).map((_, i) => (
                      <span
                        key={i}
                        className={`w-1 h-1 rounded-full ${
                          cell.intensity === 4 ? 'bg-[var(--on-ok)]' : 'bg-[var(--ok)]'
                        }`}
                      />
                    ))}
                  </span>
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

      {/* Intensity Legend */}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--mute)]">
        <div className="flex items-center gap-1.5">
          <span>Less</span>
          <span className="w-3.5 h-3.5 rounded bg-[var(--surface-alt)]/65 border border-[var(--line)]" title="0 questions (inactive)" />
          <span className="w-3.5 h-3.5 rounded bg-[var(--ok-soft)] border border-[var(--ok)]/30" title="1–4 questions" />
          <span className="w-3.5 h-3.5 rounded bg-[var(--ok)]/25 border border-[var(--ok)]/45" title="5–11 questions" />
          <span className="w-3.5 h-3.5 rounded bg-[var(--ok)]/55 border border-[var(--ok)]/75" title="12–24 questions" />
          <span className="w-3.5 h-3.5 rounded bg-[var(--ok)] border border-[var(--ok)]" title="25+ questions" />
          <span>More</span>
        </div>

        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded border border-dashed border-[var(--line)]" />
          Before start / upcoming
        </span>
      </div>

      {/* Selected Cell Details */}
      {inspectedCell && (
        <div className="rounded-xl bg-[var(--surface-alt)]/55 border border-[var(--line)] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-[var(--ink)]">
            {formatFriendlyDate(inspectedCell.dateKey)}
            {inspectedCell.dateKey === todayKey ? (
              <span className="text-[var(--accent)]"> · Today</span>
            ) : null}
          </span>

          {inspectedCell.state === 'active' ? (
            <span className="font-num text-[var(--mute)]">
              <b className="text-[var(--ink)]">{inspectedCell.correct}</b>/
              {inspectedCell.attempted} solved ·{' '}
              {formatDurationShort(inspectedCell.durationSec)}
            </span>
          ) : inspectedCell.state === 'future' ? (
            <span className="text-[var(--mute)]">Upcoming calendar date</span>
          ) : inspectedCell.state === 'pre_member' ? (
            <span className="text-[var(--mute)]">Before profile history started</span>
          ) : (
            <span className="text-[var(--mute)]">Inactive day (0 questions)</span>
          )}
        </div>
      )}
    </Card>
  );
};

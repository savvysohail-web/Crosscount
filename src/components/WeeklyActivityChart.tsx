import React, { useMemo, useState } from 'react';
import { BarChart3, ChevronLeft, ChevronRight } from 'lucide-react';
import { DailyActivitySummary, DailyCompletion } from '../types/game';
import {
  addDaysToKey,
  formatDurationShort,
  formatFriendlyDate,
  getWeekDateKeys,
  parseDateKey,
} from '../utils/progression';
import { Card, SectionHeader } from './ui';

interface WeeklyActivityChartProps {
  dailyActivity: Record<string, DailyActivitySummary>;
  dailyCompletions: Record<string, DailyCompletion>;
  todayKey: string;
}

export const WeeklyActivityChart: React.FC<WeeklyActivityChartProps> = ({
  dailyActivity,
  dailyCompletions,
  todayKey,
}) => {
  const [weekOffset, setWeekOffset] = useState<number>(0);

  const weekDays = useMemo(() => {
    const shiftedKey = addDaysToKey(todayKey, weekOffset * 7);
    const refDate = parseDateKey(shiftedKey) ?? new Date();
    return getWeekDateKeys(refDate);
  }, [todayKey, weekOffset]);

  const [inspectedDate, setInspectedDate] = useState<string>(todayKey);

  const activeInspectedDate = useMemo(() => {
    if (weekDays.some((d) => d.dateKey === inspectedDate)) {
      return inspectedDate;
    }
    if (weekDays.some((d) => d.dateKey === todayKey)) {
      return todayKey;
    }
    const busiest = weekDays.find(
      (d) => (dailyActivity[d.dateKey]?.attempted ?? 0) > 0
    );
    return busiest ? busiest.dateKey : weekDays[0].dateKey;
  }, [dailyActivity, inspectedDate, todayKey, weekDays]);

  const weekTotals = useMemo(() => {
    let attempted = 0;
    let correct = 0;
    let maxVal = 0;

    for (const day of weekDays) {
      const s = dailyActivity[day.dateKey];
      const att = s?.attempted ?? 0;
      const cor = s?.correct ?? 0;
      attempted += att;
      correct += cor;
      if (att > maxVal) maxVal = att;
    }
    return {
      attempted,
      correct,
      scaleMax: Math.max(5, Math.ceil(maxVal / 5) * 5),
    };
  }, [dailyActivity, weekDays]);

  const rangeTitle = useMemo(() => {
    const start = parseDateKey(weekDays[0].dateKey);
    const end = parseDateKey(weekDays[6].dateKey);
    if (!start || !end) return '';
    const fmt = (dt: Date) =>
      dt.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    return `${fmt(start)} – ${fmt(end)}`;
  }, [weekDays]);

  const inspectedSummary = dailyActivity[activeInspectedDate];
  const inspectedDaily = dailyCompletions[activeInspectedDate];
  const inspectedAtt = inspectedSummary?.attempted ?? 0;
  const inspectedCor = inspectedSummary?.correct ?? 0;
  const inspectedAcc =
    inspectedAtt > 0 ? Math.round((inspectedCor / inspectedAtt) * 100) : null;

  return (
    <Card
      as="section"
      aria-label="Weekly activity bar chart"
      className="h-full flex flex-col justify-between gap-4"
    >
      {/* Header + Week Navigation */}
      <SectionHeader
        title="Weekly Activity"
        subtitle={`${rangeTitle} · ${weekTotals.correct} solved (${weekTotals.attempted} attempted)`}
        icon={<BarChart3 className="w-4 h-4" />}
        iconTone="info"
        action={
          <>
            {weekOffset !== 0 && (
              <button
                type="button"
                onClick={() => {
                  setWeekOffset(0);
                  setInspectedDate(todayKey);
                }}
                className="min-h-[44px] px-3 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] transition-colors whitespace-nowrap"
              >
                This Week
              </button>
            )}
            <button
              type="button"
              aria-label="Previous week"
              onClick={() => setWeekOffset((w) => w - 1)}
              className="w-11 h-11 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--line-strong)] grid place-items-center transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              aria-label="Next week"
              disabled={weekOffset >= 0}
              onClick={() => setWeekOffset((w) => Math.min(0, w + 1))}
              className="w-11 h-11 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--line-strong)] grid place-items-center transition-colors disabled:opacity-40 disabled:pointer-events-none"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </>
        }
      />

      {/* 7-Day Bar Chart with Clean Y-Axis Reference */}
      <div className="flex items-stretch gap-2 pt-1">
        {/* Y-axis ticks */}
        <div
          aria-hidden="true"
          className="flex flex-col justify-between text-[10px] font-mono-num text-[var(--mute)] pb-11 pr-0.5 text-right shrink-0 select-none"
        >
          <span>{weekTotals.scaleMax}</span>
          <span>{Math.round(weekTotals.scaleMax / 2)}</span>
          <span>0</span>
        </div>

        {/* Plot area */}
        <div className="flex-1 relative min-w-0">
          {/* Subtle gridlines */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 bottom-11 flex flex-col justify-between pointer-events-none"
          >
            <div className="border-t border-dashed border-[var(--line)]" />
            <div className="border-t border-dashed border-[var(--line)]" />
            <div className="border-t border-[var(--line-strong)]/70" />
          </div>

          <div className="relative grid grid-cols-7 gap-1 sm:gap-2 items-end h-44">
            {weekDays.map((day) => {
              const summary = dailyActivity[day.dateKey];
              const attempted = summary?.attempted ?? 0;
              const correct = summary?.correct ?? 0;
              const isToday = day.dateKey === todayKey;
              const isSelected = day.dateKey === activeInspectedDate;

              const attPct =
                attempted > 0
                  ? Math.max(8, Math.round((attempted / weekTotals.scaleMax) * 100))
                  : 0;
              const corPct =
                correct > 0
                  ? Math.max(8, Math.round((correct / weekTotals.scaleMax) * 100))
                  : 0;

              return (
                <button
                  key={day.dateKey}
                  type="button"
                  onClick={() => setInspectedDate(day.dateKey)}
                  onMouseEnter={() => setInspectedDate(day.dateKey)}
                  aria-pressed={isSelected}
                  aria-label={`${formatFriendlyDate(day.dateKey)}: ${correct} correct of ${attempted} attempted`}
                  className="h-full min-h-[44px] flex flex-col items-center justify-end group rounded-xl focus-visible:outline-none"
                >
                  {/* Bar column */}
                  <div className="w-full flex-1 flex flex-col items-center justify-end pb-1.5 relative">
                    {(isSelected || attempted > 0) && (
                      <span
                        className={`font-mono-num text-[10px] font-bold mb-1 transition-opacity ${
                          isSelected
                            ? 'text-[var(--ink)] opacity-100'
                            : 'text-[var(--mute)] opacity-80 group-hover:opacity-100'
                        }`}
                      >
                        {attempted > 0 ? correct : ''}
                      </span>
                    )}

                    <div className="w-full max-w-[30px] h-[108px] flex items-end justify-center relative">
                      {/* Attempted subtle backdrop bar */}
                      {attPct > 0 && (
                        <div
                          className="w-full rounded-t-md bg-[var(--surface-alt)] border border-[var(--line)]/60 transition-all duration-300 relative overflow-hidden"
                          style={{ height: `${attPct}%` }}
                        >
                          {/* Correct filled bar inside */}
                          <div
                            className={`absolute inset-x-0 bottom-0 rounded-t-sm transition-all duration-300 ${
                              isSelected
                                ? 'bg-[var(--accent)]'
                                : isToday
                                ? 'bg-[var(--ok)]'
                                : 'bg-[var(--ink)]/70 group-hover:bg-[var(--ink)]'
                            }`}
                            style={{
                              height: `${attempted > 0 ? Math.round((corPct / attPct) * 100) : 0}%`,
                            }}
                          />
                        </div>
                      )}

                      {/* Zero-height base indicator */}
                      {attPct === 0 && (
                        <div
                          className={`w-full h-1 rounded-full transition-colors ${
                            isSelected ? 'bg-[var(--accent)]' : 'bg-[var(--line)]'
                          }`}
                        />
                      )}
                    </div>
                  </div>

                  {/* X-axis Day + Date label */}
                  <div
                    className={`w-full py-1.5 rounded-lg flex flex-col items-center leading-tight transition-colors ${
                      isSelected
                        ? 'bg-[var(--accent-soft)] text-[var(--ink)]'
                        : isToday
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--mute)]'
                    }`}
                  >
                    <span className="text-[10px] font-semibold">{day.shortDay}</span>
                    <span className="font-num text-[11px] font-bold">
                      {day.dayNumber}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Day Inspection Readout */}
      <div className="rounded-xl bg-[var(--surface-alt)]/55 border border-[var(--line)] px-3 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="font-semibold text-[var(--ink)]">
          {formatFriendlyDate(activeInspectedDate)}
          {activeInspectedDate === todayKey ? (
            <span className="text-[var(--accent)]"> · Today</span>
          ) : null}
        </div>

        {inspectedAtt > 0 ? (
          <div className="flex flex-wrap items-center gap-3 font-num text-[var(--mute)]">
            <span>
              <b className="text-[var(--ink)]">{inspectedCor}</b>/{inspectedAtt} solved
            </span>
            {inspectedAcc !== null && (
              <span>
                <b className="text-[var(--ok)]">{inspectedAcc}%</b> acc
              </span>
            )}
            <span>{formatDurationShort(inspectedSummary?.durationSec ?? 0)}</span>
          </div>
        ) : inspectedDaily ? (
          <span className="text-[var(--ok)] font-num font-semibold">
            Daily {inspectedDaily.score}/{inspectedDaily.total}
          </span>
        ) : (
          <span className="text-[var(--mute)]">No questions recorded on this day</span>
        )}
      </div>
    </Card>
  );
};

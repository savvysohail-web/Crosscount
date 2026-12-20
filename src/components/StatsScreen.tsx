import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Award,
  CheckCircle2,
  Flame,
  Gauge,
  Lightbulb,
  Sparkles,
  TrendingUp,
  Trophy,
  BookMarked,
} from 'lucide-react';
import { Difficulty, PlayableOperation, PlayerProfile } from '../types/game';
import { DIFFICULTY_LABELS } from '../utils/math';
import {
  addDaysToKey,
  formatDurationShort,
  getLevelInfo,
  getTodayKey,
  getWeekDateKeys,
} from '../utils/progression';
import {
  LearningInsight,
  MIN_ATTEMPTS_FOR_MASTERY,
  TimeFilter,
  computePeriodAnalytics,
  computeRevisionAnalytics,
  computeTopicMastery,
  generateLearningInsights,
  getMonthPrefix,
} from '../utils/analytics';
import { AccuracyBreakdownBar } from './AccuracyDonutChart';
import { WeeklyActivityChart } from './WeeklyActivityChart';
import { MonthlyActivityHeatmap } from './MonthlyActivityHeatmap';
import {
  Card,
  EmptyState,
  IconTile,
  InsightRow,
  ProgressBar,
  SectionHeader,
  SegmentedControl,
  StackedProgressBar,
  StatTile,
  UiTone,
} from './ui';

interface StatsScreenProps {
  profile: PlayerProfile;
}

const TIME_FILTER_OPTIONS: Array<{ value: TimeFilter; label: string }> = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'all', label: 'All Time' },
];

const OP_TABS: Array<{
  id: PlayableOperation;
  symbol: string;
  shortLabel: string;
  fullLabel: string;
  tone: UiTone;
}> = [
  { id: 'multiplication', symbol: '×', shortLabel: 'Multiply', fullLabel: 'Multiplication', tone: 'accent' },
  { id: 'addition', symbol: '+', shortLabel: 'Add', fullLabel: 'Addition', tone: 'ok' },
  { id: 'subtraction', symbol: '−', shortLabel: 'Subtract', fullLabel: 'Subtraction', tone: 'info' },
  { id: 'division', symbol: '÷', shortLabel: 'Divide', fullLabel: 'Division', tone: 'carry' },
  { id: 'percentages', symbol: '%', shortLabel: 'Percent', fullLabel: 'Percentages', tone: 'violet' },
];

const OP_FULL_LABELS: Record<PlayableOperation, string> = {
  multiplication: 'Multiplication',
  addition: 'Addition',
  subtraction: 'Subtraction',
  division: 'Division',
  percentages: 'Percentages',
};

const OP_META_BY_ID: Record<string, { symbol: string; tone: UiTone }> = {
  multiplication: { symbol: '×', tone: 'accent' },
  addition: { symbol: '+', tone: 'ok' },
  subtraction: { symbol: '−', tone: 'info' },
  division: { symbol: '÷', tone: 'carry' },
  percentages: { symbol: '%', tone: 'violet' },
};

function accuracyToTone(pct: number | null): UiTone {
  if (pct === null) return 'neutral';
  if (pct >= 75) return 'ok';
  if (pct >= 50) return 'carry';
  return 'bad';
}

function classifyInsight(insight: LearningInsight): {
  category: 'Habit' | 'Speed' | 'Focus';
  iconTone: UiTone;
  metaTone: UiTone;
} {
  const haystack = `${insight.id} ${insight.title}`.toLowerCase();
  if (haystack.includes('speed') || haystack.includes('time') || haystack.includes('fast') || haystack.includes('pace')) {
    return {
      category: 'Speed',
      iconTone: insight.tone === 'positive' ? 'ok' : insight.tone === 'attention' ? 'carry' : 'info',
      metaTone: insight.tone === 'positive' ? 'ok' : insight.tone === 'attention' ? 'carry' : 'info',
    };
  }
  if (haystack.includes('streak') || haystack.includes('habit') || haystack.includes('day') || haystack.includes('consisten') || haystack.includes('active')) {
    return {
      category: 'Habit',
      iconTone: insight.tone === 'positive' ? 'ok' : 'accent',
      metaTone: insight.tone === 'positive' ? 'ok' : 'accent',
    };
  }
  return {
    category: 'Focus',
    iconTone: insight.tone === 'positive' ? 'ok' : insight.tone === 'attention' ? 'carry' : 'violet',
    metaTone: insight.tone === 'positive' ? 'ok' : insight.tone === 'attention' ? 'carry' : 'violet',
  };
}

export const StatsScreen: React.FC<StatsScreenProps> = ({ profile }) => {
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [selectedStatsOp, setSelectedStatsOp] = useState<PlayableOperation>(
    profile.selectedOperation ?? 'multiplication'
  );

  const todayKey = getTodayKey();
  const levelInfo = getLevelInfo(profile.xp);

  const period = useMemo(
    () => computePeriodAnalytics(profile, timeFilter),
    [profile, timeFilter]
  );

  const topicMastery = useMemo(() => computeTopicMastery(profile), [profile]);

  const revisionAnalytics = useMemo(
    () => computeRevisionAnalytics(profile),
    [profile]
  );

  // Derive exact per-status mistake counts directly from persisted recentMistakes
  const revisionStatusCounts = useMemo(() => {
    let mastered = 0;
    let learning = 0;
    let needsReviewOnly = 0;
    for (const m of profile.recentMistakes) {
      if (m.status === 'mastered') mastered += 1;
      else if (m.status === 'learning') learning += 1;
      else needsReviewOnly += 1;
    }
    return {
      mastered,
      learning,
      needsReviewOnly,
      total: mastered + learning + needsReviewOnly,
    };
  }, [profile.recentMistakes]);

  const insights = useMemo(
    () => generateLearningInsights(profile, topicMastery),
    [profile, topicMastery]
  );

  const longestDailyStreak = Math.max(
    profile.longestDailyStreak,
    profile.dailyStreak
  );

  // Filter session list to match the selected time filter cleanly
  const filteredSessions = useMemo(() => {
    if (timeFilter === 'all') return profile.sessions;
    if (timeFilter === 'week') {
      const weekKeys = new Set(getWeekDateKeys().map((d) => d.dateKey));
      return profile.sessions.filter((s) => weekKeys.has(s.date));
    }
    const now = new Date();
    const prefix = getMonthPrefix(now.getFullYear(), now.getMonth());
    return profile.sessions.filter((s) => s.date.startsWith(prefix));
  }, [profile.sessions, timeFilter]);

  // Period-filtered sparklines strictly from real dailyActivity / sessions
  const periodSparklines = useMemo(() => {
    let dateKeys: string[] = [];
    if (timeFilter === 'week') {
      dateKeys = getWeekDateKeys().map((d) => d.dateKey);
    } else if (timeFilter === 'month') {
      const now = new Date();
      const prefix = getMonthPrefix(now.getFullYear(), now.getMonth());
      const daysElapsed = now.getDate();
      for (let d = 1; d <= daysElapsed; d++) {
        dateKeys.push(`${prefix}${String(d).padStart(2, '0')}`);
      }
    } else {
      const allKeys = Object.keys(profile.dailyActivity).sort();
      if (allKeys.length > 0) {
        const recentKeys: string[] = [];
        for (let i = -13; i <= 0; i++) {
          recentKeys.push(addDaysToKey(todayKey, i));
        }
        const hasRecent = recentKeys.some((k) => (profile.dailyActivity[k]?.attempted ?? 0) > 0);
        dateKeys = hasRecent ? recentKeys : allKeys.slice(-14);
      }
    }

    const solvedSeries = dateKeys.map((k) => profile.dailyActivity[k]?.correct ?? 0);
    const activeDayAccuracy = dateKeys
      .map((k) => profile.dailyActivity[k])
      .filter((d): d is NonNullable<typeof d> => Boolean(d && d.attempted > 0))
      .map((d) => Math.round((d.correct / d.attempted) * 100));

    const timedSessions = filteredSessions.filter(
      (s) => s.avgTimeSec !== null && s.avgTimeSec > 0 && s.attempted > 0
    );
    const avgTimeSeries = timedSessions.slice(-12).map((s) => Number((s.avgTimeSec ?? 0).toFixed(2)));
    const totalTimedAttempts = timedSessions.reduce((acc, s) => acc + s.attempted, 0);
    const avgTimeSec =
      totalTimedAttempts > 0
        ? timedSessions.reduce((acc, s) => acc + (s.avgTimeSec ?? 0) * s.attempted, 0) /
          totalTimedAttempts
        : null;

    return {
      solvedSeries,
      accuracySeries: activeDayAccuracy,
      avgTimeSeries,
      avgTimeSec,
    };
  }, [filteredSessions, profile.dailyActivity, timeFilter, todayKey]);

  const recentSessions = filteredSessions.slice(-10);
  const maxSessionAvg = Math.max(
    6,
    ...recentSessions.map((s) => s.avgTimeSec ?? 0)
  );

  const fastestValues = (
    ['multiplication', 'addition', 'subtraction', 'division', 'percentages'] as PlayableOperation[]
  ).flatMap((op) =>
    ([0, 1, 2] as Difficulty[])
      .map((d) => profile.operationDifficultyStats[op][d].fastestTimeSec)
      .filter((v): v is number => v !== null)
  );
  const fastestOverall =
    fastestValues.length > 0 ? `${Math.min(...fastestValues).toFixed(1)}s` : '—';

  const activeOpDiffStats = profile.operationDifficultyStats[selectedStatsOp];
  const activeOpLabel = OP_FULL_LABELS[selectedStatsOp];

  const bestRaceScore = Math.max(
    activeOpDiffStats[0].bestRace?.bestScore ?? 0,
    activeOpDiffStats[1].bestRace?.bestScore ?? 0,
    activeOpDiffStats[2].bestRace?.bestScore ?? 0
  );

  const dailyRecords = useMemo(() => {
    const all = Object.values(profile.dailyCompletions).sort((a, b) =>
      b.date.localeCompare(a.date)
    );
    if (timeFilter === 'week') {
      const weekKeys = new Set(getWeekDateKeys().map((d) => d.dateKey));
      return all.filter((rec) => weekKeys.has(rec.date));
    }
    if (timeFilter === 'month') {
      const now = new Date();
      const prefix = getMonthPrefix(now.getFullYear(), now.getMonth());
      return all.filter((rec) => rec.date.startsWith(prefix));
    }
    return all.slice(0, 7);
  }, [profile.dailyCompletions, timeFilter]);

  const hasPractisedToday = useMemo(() => {
    const s = profile.dailyActivity[todayKey];
    return Boolean(
      (s && s.attempted > 0) || profile.dailyCompletions[todayKey]
    );
  }, [profile.dailyActivity, profile.dailyCompletions, todayKey]);

  const yesterdayKey = useMemo(() => addDaysToKey(todayKey, -1), [todayKey]);
  const streakNote = hasPractisedToday
    ? 'Practised today'
    : profile.lastDailyDate === yesterdayKey
    ? 'Play today to extend'
    : profile.dailyStreak > 0
    ? 'Active chain'
    : 'Start a daily habit';

  return (
    <div className="space-y-5 pb-4">
      {/* Header + Shared Period SegmentedControl */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-[var(--ink)] tracking-tight">
            Progress &amp; Analytics
          </h1>
          <p className="text-sm text-[var(--mute)] mt-0.5">
            Accuracy, consistency, topic mastery, and practice pace · {period.rangeLabel}
          </p>
        </div>

        <div className="w-full sm:w-auto sm:min-w-[260px] shrink-0">
          <SegmentedControl
            options={TIME_FILTER_OPTIONS}
            value={timeFilter}
            onChange={setTimeFilter}
            ariaLabel="Time period filter"
          />
        </div>
      </div>

      {/* 1. Primary 3 KPI StatTiles with real Sparklines */}
      <section aria-label="Key metrics" className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <StatTile
          label="Accuracy"
          value={period.accuracyPct !== null ? `${period.accuracyPct}%` : '—'}
          sublabel={
            period.attempted > 0
              ? `${period.correct.toLocaleString()} / ${period.attempted.toLocaleString()} correct`
              : `Lv ${levelInfo.level} · ${levelInfo.title}`
          }
          tone={period.accuracyPct !== null ? accuracyToTone(period.accuracyPct) : 'ok'}
          sparkline={periodSparklines.accuracySeries.length >= 2 ? periodSparklines.accuracySeries : undefined}
          sparklineLabel={`${period.rangeLabel} accuracy trend`}
        />

        <StatTile
          label="Avg time"
          value={
            periodSparklines.avgTimeSec !== null
              ? `${periodSparklines.avgTimeSec.toFixed(1)}s`
              : '—'
          }
          sublabel={fastestOverall !== '—' ? `Fastest ${fastestOverall}` : 'Per timed question'}
          tone="info"
          sparkline={periodSparklines.avgTimeSeries.length >= 2 ? periodSparklines.avgTimeSeries : undefined}
          sparklineLabel={`${period.rangeLabel} average solve time trend`}
        />

        <StatTile
          label="Questions solved"
          value={period.correct.toLocaleString()}
          sublabel={
            timeFilter === 'all'
              ? `${profile.totalSessions} ${profile.totalSessions === 1 ? 'session' : 'sessions'} · ${period.incorrect} missed`
              : `${period.sessions} ${period.sessions === 1 ? 'session' : 'sessions'} · ${period.incorrect} missed`
          }
          tone="gold"
          sparkline={periodSparklines.solvedSeries.length >= 2 ? periodSparklines.solvedSeries : undefined}
          sparklineLabel={`${period.rangeLabel} solved questions trend`}
        />
      </section>

      {/* 2. Secondary 4 Compact StatTiles (strictly keeping daily streak vs best answer run separate) */}
      <section
        aria-label="Analytics overview"
        className="grid grid-cols-2 lg:grid-cols-4 gap-3"
      >
        <StatTile
          compact
          label="Practice Time"
          value={period.durationSec > 0 ? formatDurationShort(period.durationSec) : '0s'}
          sublabel={period.rangeLabel}
        />
        <StatTile
          compact
          label="Current Daily Streak"
          value={`${profile.dailyStreak}d`}
          sublabel={streakNote}
          tone={profile.dailyStreak > 0 ? 'carry' : 'neutral'}
        />
        <StatTile
          compact
          label="Longest Daily Streak"
          value={`${longestDailyStreak}d`}
          sublabel={`Best run ${profile.bestStreak} Qs`}
        />
        <StatTile
          compact
          label="Active Days"
          value={period.activeDays}
          sublabel={
            timeFilter === 'week'
              ? 'of 7 days'
              : timeFilter === 'month'
              ? 'this month'
              : 'all time'
          }
        />
      </section>

      {/* 3 & 4. Horizontal Accuracy Breakdown + Weekly Activity Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-5">
          <AccuracyBreakdownBar
            attempted={period.attempted}
            correct={period.correct}
            incorrect={period.incorrect}
            accuracyPct={period.accuracyPct}
            rangeLabel={period.rangeLabel}
          />
        </div>

        <div className="lg:col-span-7">
          <WeeklyActivityChart
            dailyActivity={profile.dailyActivity}
            dailyCompletions={profile.dailyCompletions}
            todayKey={todayKey}
          />
        </div>
      </div>

      {/* 5. By Operation & Difficulty (5 rectangular selector cards, zero orphan row) */}
      <Card as="section" aria-label="Operation and difficulty breakdown" className="space-y-4">
        <SectionHeader
          title="By Operation & Difficulty"
          subtitle="Horizontal accuracy bars across Easy, Medium, and Hard"
          icon={<Trophy className="w-4 h-4" />}
          iconTone="gold"
          action={<span className="text-xs font-medium text-[var(--mute)]">All Time</span>}
        />

        <div
          role="group"
          aria-label="Select operation for difficulty breakdown"
          className="flex min-[380px]:grid min-[380px]:grid-cols-5 gap-1.5 sm:gap-2 overflow-x-auto min-[380px]:overflow-visible snap-x snap-mandatory pb-1 min-[380px]:pb-0 -mx-1 px-1 min-[380px]:mx-0 min-[380px]:px-0"
        >
          {OP_TABS.map((op) => {
            const active = selectedStatsOp === op.id;
            return (
              <button
                key={op.id}
                type="button"
                aria-pressed={active}
                aria-label={op.fullLabel}
                onClick={() => setSelectedStatsOp(op.id)}
                className={`snap-start shrink-0 min-w-[72px] min-[380px]:min-w-0 min-h-[56px] rounded-xl border px-1.5 sm:px-2.5 py-2 flex flex-col items-center justify-center gap-1 transition-all duration-150 ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-[var(--shadow-focus)]'
                    : 'border-[var(--line)] bg-[var(--surface-alt)]/55 hover:border-[var(--line-strong)]'
                }`}
              >
                <span
                  className={`font-num text-base font-bold leading-none ${
                    active ? 'text-[var(--accent)]' : 'text-[var(--ink)]'
                  }`}
                  aria-hidden="true"
                >
                  {op.symbol}
                </span>
                <span
                  className={`text-[11px] font-semibold leading-none whitespace-nowrap ${
                    active ? 'text-[var(--ink)]' : 'text-[var(--mute)]'
                  }`}
                >
                  {op.shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        <div className="divide-y divide-[var(--line)]">
          {([0, 1, 2] as Difficulty[]).map((d) => {
            const ds = activeOpDiffStats[d];
            const diffAcc =
              ds.attempted > 0 ? Math.round((ds.correct / ds.attempted) * 100) : null;
            const barTone = accuracyToTone(diffAcc);
            const accColorClass =
              diffAcc === null
                ? 'text-[var(--mute)]'
                : diffAcc >= 75
                ? 'text-[var(--ok)]'
                : diffAcc >= 50
                ? 'text-[var(--carry)]'
                : 'text-[var(--bad)]';

            return (
              <div key={d} className="py-3.5 first:pt-1 last:pb-1 space-y-2.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-display font-bold text-sm text-[var(--ink)]">
                    {DIFFICULTY_LABELS[d]}
                  </span>
                  <div className="text-xs font-num flex items-baseline gap-1.5">
                    <span className="text-[var(--mute)]">{ds.correct} solved ·</span>
                    <span className={`font-bold ${accColorClass}`}>
                      {diffAcc !== null ? `${diffAcc}%` : '—'}
                    </span>
                  </div>
                </div>

                <ProgressBar
                  value={diffAcc ?? 0}
                  max={100}
                  tone={barTone}
                  size="sm"
                  ariaLabel={`${activeOpLabel} ${DIFFICULTY_LABELS[d]} accuracy`}
                />

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-[var(--surface-alt)] px-3 py-2 flex items-center justify-between gap-2">
                    <span className="text-[var(--mute)]">60s Race</span>
                    <span className="font-num font-bold text-[var(--ink)]">
                      {ds.bestRace
                        ? `${ds.bestRace.bestScore} ${ds.bestRace.bestScore === 1 ? 'pt' : 'pts'}`
                        : '—'}
                    </span>
                  </div>
                  <div className="rounded-lg bg-[var(--surface-alt)] px-3 py-2 flex items-center justify-between gap-2">
                    <span className="text-[var(--mute)]">Fastest</span>
                    <span className="font-num font-bold text-[var(--ink)]">
                      {ds.fastestTimeSec !== null ? `${ds.fastestTimeSec.toFixed(1)}s` : '—'}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-[var(--mute)]">
            <Award className="w-4 h-4 text-[var(--gold)]" aria-hidden="true" />
            Best {activeOpLabel} Race
          </span>
          <span className="font-num font-bold text-sm text-[var(--ink)]">
            {bestRaceScore} {bestRaceScore === 1 ? 'solve' : 'solves'}
          </span>
        </div>
      </Card>

      {/* 6. Monthly Activity Heatmap + Performance Insights */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7">
          <MonthlyActivityHeatmap profile={profile} todayKey={todayKey} />
        </div>

        <Card
          as="section"
          aria-label="Performance insights"
          className="lg:col-span-5 flex flex-col gap-4"
        >
          <SectionHeader
            title="Insights"
            subtitle="Observed from your real practice history"
            icon={<Sparkles className="w-4 h-4" />}
            iconTone="accent"
            action={
              <span className="text-xs font-num text-[var(--mute)]">
                {insights.length > 0 ? `${insights.length} observed` : 'Learning'}
              </span>
            }
          />

          {insights.length === 0 ? (
            <EmptyState
              compact
              icon={<Lightbulb className="w-4 h-4" />}
              title="Not enough history for trend insights yet"
              description="Complete a few Practice or Race sessions across 2–3 days and attempt at least 10 problems to unlock accuracy, speed, and topic guidance."
              className="flex-1"
            />
          ) : (
            <div className="space-y-2.5">
              {insights.map((insight) => {
                const { category, iconTone, metaTone } = classifyInsight(insight);
                const Icon =
                  insight.tone === 'positive'
                    ? TrendingUp
                    : insight.tone === 'attention'
                    ? AlertCircle
                    : Lightbulb;

                return (
                  <InsightRow
                    key={insight.id}
                    icon={<Icon className="w-4 h-4" />}
                    iconTone={iconTone}
                    title={insight.title}
                    description={insight.detail}
                    meta={category}
                    metaTone={metaTone}
                    className="bg-[var(--surface-alt)]/35"
                  />
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* 7. Topic Mastery Breakdown */}
      <section aria-label="Topic mastery" className="space-y-3">
        <SectionHeader
          title="Topic Mastery"
          subtitle={`Scored from attempts, overall & recent accuracy, and multi-day consistency (${MIN_ATTEMPTS_FOR_MASTERY}+ attempts required)`}
        />

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {topicMastery.map((topic) => {
            const hasScore = topic.masteryScore !== null;
            const progressPct = hasScore
              ? topic.masteryScore ?? 0
              : Math.min(
                  100,
                  Math.round((topic.attempted / MIN_ATTEMPTS_FOR_MASTERY) * 100)
                );
            const meta = OP_META_BY_ID[topic.id] ?? { symbol: '•', tone: 'neutral' as UiTone };
            const barTone: UiTone = hasScore
              ? (topic.masteryScore ?? 0) >= 85
                ? 'ok'
                : (topic.masteryScore ?? 0) >= 65
                ? 'info'
                : 'carry'
              : 'neutral';

            return (
              <Card
                key={topic.id}
                padding="md"
                className="flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <IconTile tone={meta.tone} size="sm">
                      <span className="font-num font-bold text-sm" aria-hidden="true">
                        {meta.symbol}
                      </span>
                    </IconTile>
                    <div className="min-w-0">
                      <h3 className="font-display text-sm font-bold text-[var(--ink)] truncate">
                        {topic.label}
                      </h3>
                      <div className="text-xs text-[var(--mute)] mt-0.5 truncate">
                        {hasScore ? (
                          <span className="font-medium text-[var(--ink)]">
                            {topic.tierLabel}
                          </span>
                        ) : (
                          <span>Not enough data</span>
                        )}
                        {topic.attempted > 0 && (
                          <span> · {topic.attempted} solved</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    {hasScore ? (
                      <div className="font-num text-xl font-bold text-[var(--ink)] leading-none">
                        {topic.masteryScore}%
                      </div>
                    ) : (
                      <div className="font-num text-xs font-semibold text-[var(--mute)]">
                        {topic.availableInApp
                          ? `${topic.attempted}/${MIN_ATTEMPTS_FOR_MASTERY}`
                          : 'Upcoming'}
                      </div>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <ProgressBar
                    value={progressPct}
                    max={100}
                    tone={barTone}
                    size="sm"
                    ariaLabel={`${topic.label} mastery progress`}
                  />

                  <div className="flex items-start justify-between gap-2 text-[11px] text-[var(--mute)]">
                    <span className="leading-snug">{topic.statusNote}</span>
                    {hasScore && topic.accuracyPct !== null && (
                      <span className="font-num font-semibold text-[var(--ink)] shrink-0">
                        {topic.accuracyPct}% acc
                      </span>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      </section>

      {/* 8. Session Accuracy & Pace + Daily Challenge Log */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <Card as="section" className="lg:col-span-7 space-y-4">
          <SectionHeader
            title="Session Accuracy & Pace"
            subtitle={
              recentSessions.length > 0
                ? `Last ${recentSessions.length} · ${period.rangeLabel}`
                : period.rangeLabel
            }
            icon={<Gauge className="w-4 h-4" />}
            iconTone="info"
          />

          {recentSessions.length === 0 ? (
            <EmptyState
              compact
              icon={<Gauge className="w-4 h-4" />}
              title={`No sessions in ${period.rangeLabel.toLowerCase()}`}
              description="Complete a Practice, Race, or Daily 5 session to see your recent accuracy and pace bars."
            />
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-10 gap-1 sm:gap-1.5 items-end h-32 pt-2">
                {Array.from({ length: 10 }).map((_, idx) => {
                  const s = recentSessions[recentSessions.length - 10 + idx];
                  if (!s) {
                    return (
                      <div
                        key={idx}
                        className="h-full flex flex-col justify-end items-center"
                      >
                        <div className="w-full h-1.5 rounded-t bg-[var(--surface-alt)]" />
                      </div>
                    );
                  }
                  const acc =
                    s.attempted > 0
                      ? Math.round((s.correct / s.attempted) * 100)
                      : 0;
                  const barHeight = Math.max(12, acc);
                  return (
                    <div
                      key={s.id}
                      className="h-full flex flex-col justify-end items-center gap-1"
                      title={`${s.topic ? `${s.topic} · ` : ''}${s.mode === 'daily5' ? 'Daily 5' : s.mode} · ${acc}% accuracy${
                        s.avgTimeSec ? ` · ${s.avgTimeSec.toFixed(1)}s avg` : ''
                      }`}
                    >
                      <span className="hidden sm:inline text-[10px] font-num text-[var(--mute)] whitespace-nowrap">
                        {acc}%
                      </span>
                      <div className="w-full flex-1 flex items-end">
                        <div
                          className="w-full rounded-t-md transition-all"
                          style={{
                            height: `${barHeight}%`,
                            backgroundColor:
                              acc >= 75
                                ? 'var(--ok)'
                                : acc >= 50
                                ? 'var(--carry)'
                                : 'var(--bad)',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-[var(--line)] space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs text-[var(--mute)]">
                  <span>Avg solve time per session (lower is faster)</span>
                  <span className="font-num font-semibold text-[var(--ink)] shrink-0">
                    {recentSessions[recentSessions.length - 1]?.avgTimeSec
                      ? `Latest: ${recentSessions[
                          recentSessions.length - 1
                        ].avgTimeSec?.toFixed(1)}s`
                      : ''}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {recentSessions.map((s) => {
                    const t = s.avgTimeSec;
                    const ratio = t ? Math.min(1, t / maxSessionAvg) : 0;
                    const speedPct = Math.max(15, Math.round((1 - ratio * 0.7) * 100));
                    return (
                      <div
                        key={s.id}
                        className="flex-1 min-w-[38px] rounded-lg bg-[var(--surface-alt)] p-2 text-center space-y-1.5"
                      >
                        <div className="font-num text-[11px] font-bold text-[var(--ink)]">
                          {t ? `${t.toFixed(1)}` : '—'}
                        </div>
                        <ProgressBar
                          value={t ? speedPct : 0}
                          max={100}
                          tone="info"
                          size="xs"
                          ariaLabel={`Session solve time ${t ? `${t.toFixed(1)} seconds` : 'unrecorded'}`}
                        />
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </Card>

        <Card as="section" className="lg:col-span-5 space-y-4">
          <SectionHeader
            title="Daily Challenge Log"
            subtitle={`${profile.dailyStreak}d current daily streak`}
            icon={<Flame className="w-4 h-4" />}
            iconTone="carry"
          />

          {dailyRecords.length === 0 ? (
            <EmptyState
              compact
              icon={<Flame className="w-4 h-4" />}
              title={`No Daily Challenges in ${period.rangeLabel.toLowerCase()}`}
              description="Complete today's Daily Challenge to start building your log."
            />
          ) : (
            <div className="divide-y divide-[var(--line)]">
              {dailyRecords.map((rec) => (
                <div
                  key={rec.date}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-2 text-sm"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    {rec.perfect && (
                      <CheckCircle2 className="w-4 h-4 text-[var(--ok)] shrink-0" aria-hidden="true" />
                    )}
                    <span className="font-num text-xs text-[var(--mute)] shrink-0">
                      {rec.date}
                    </span>
                    <span className="text-xs text-[var(--mute)]" aria-hidden="true">·</span>
                    <span className="text-xs font-semibold text-[var(--ink)] truncate">
                      {DIFFICULTY_LABELS[rec.difficulty]}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 font-num text-xs shrink-0">
                    <span className="text-[var(--mute)]">
                      {rec.timeSec.toFixed(1)}s
                    </span>
                    <span
                      className={`font-bold ${
                        rec.perfect ? 'text-[var(--ok)]' : 'text-[var(--ink)]'
                      }`}
                    >
                      {rec.score}/{rec.total}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      {/* 9. Mistake & Revision Analytics (strictly separated from first-attempt accuracy) */}
      <Card
        as="section"
        aria-label="Mistake and revision analytics"
        className="space-y-4"
      >
        <SectionHeader
          title="Mistake & Revision Analytics"
          subtitle="Tracked separately from first-attempt accuracy metrics"
          icon={<BookMarked className="w-4 h-4" />}
          iconTone="violet"
          action={
            <span className="text-xs font-num font-medium text-[var(--mute)]">
              {revisionAnalytics.sessionsCompleted} revision{' '}
              {revisionAnalytics.sessionsCompleted === 1 ? 'session' : 'sessions'}
            </span>
          }
        />

        {/* Horizontal Stacked Status Breakdown */}
        {revisionStatusCounts.total > 0 && (
          <div className="space-y-2.5">
            <StackedProgressBar
              size="lg"
              total={revisionStatusCounts.total}
              ariaLabel={`Revision progress: ${revisionStatusCounts.mastered} mastered, ${revisionStatusCounts.learning} learning, ${revisionStatusCounts.needsReviewOnly} needs review`}
              segments={[
                {
                  id: 'mastered',
                  label: 'Mastered',
                  value: revisionStatusCounts.mastered,
                  tone: 'ok',
                },
                {
                  id: 'learning',
                  label: 'Learning',
                  value: revisionStatusCounts.learning,
                  tone: 'info',
                },
                {
                  id: 'needs_review',
                  label: 'Needs Review',
                  value: revisionStatusCounts.needsReviewOnly,
                  tone: 'carry',
                },
              ]}
            />
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs">
              <span className="inline-flex items-center gap-1.5 text-[var(--ink)]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[var(--ok)]" aria-hidden="true" />
                Mastered <strong className="font-num">{revisionStatusCounts.mastered}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[var(--ink)]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[var(--info)]" aria-hidden="true" />
                Learning <strong className="font-num">{revisionStatusCounts.learning}</strong>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[var(--ink)]">
                <span className="w-2.5 h-2.5 rounded-sm bg-[var(--carry)]" aria-hidden="true" />
                Needs Review{' '}
                <strong className="font-num">{revisionStatusCounts.needsReviewOnly}</strong>
              </span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
          <StatTile compact label="Total Captured" value={revisionAnalytics.totalCaptured} />
          <StatTile compact label="Needs Review" value={revisionAnalytics.needsReviewCount} />
          <StatTile
            compact
            label="Due Today"
            value={revisionAnalytics.dueTodayCount}
            tone={revisionAnalytics.dueTodayCount > 0 ? 'carry' : 'neutral'}
          />
          <StatTile
            compact
            label="Mastered"
            value={revisionAnalytics.masteredCount}
            tone={revisionAnalytics.masteredCount > 0 ? 'ok' : 'neutral'}
          />
          <StatTile
            compact
            label="Revision Rate"
            value={
              revisionAnalytics.revisionSuccessRate !== null
                ? `${revisionAnalytics.revisionSuccessRate}%`
                : '—'
            }
            className="col-span-2 sm:col-span-1"
          />
        </div>

        {(revisionAnalytics.mostDifficultCategory ||
          revisionAnalytics.techniquesNeedingRevision.length > 0) && (
          <div className="pt-3 border-t border-[var(--line)] grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <div className="font-display font-bold text-[var(--ink)] mb-2">
                Most Difficult Category
              </div>
              {revisionAnalytics.mostDifficultCategory ? (
                <div className="rounded-xl bg-[var(--surface-alt)] px-3.5 py-3 flex items-center justify-between gap-2">
                  <span className="font-semibold text-[var(--ink)]">
                    {revisionAnalytics.mostDifficultCategory.label}
                  </span>
                  <span className="font-num text-[var(--mute)]">
                    {revisionAnalytics.mostDifficultCategory.unresolvedCount} active ·{' '}
                    {revisionAnalytics.mostDifficultCategory.totalMisses}{' '}
                    {revisionAnalytics.mostDifficultCategory.totalMisses === 1 ? 'miss' : 'misses'}
                  </span>
                </div>
              ) : (
                <p className="text-[var(--mute)]">No unresolved category misses.</p>
              )}
            </div>

            <div>
              <div className="font-display font-bold text-[var(--ink)] mb-2">
                Techniques Needing Revision
              </div>
              {revisionAnalytics.techniquesNeedingRevision.length > 0 ? (
                <div className="divide-y divide-[var(--line)] rounded-xl bg-[var(--surface-alt)] px-3.5">
                  {revisionAnalytics.techniquesNeedingRevision.map((t) => (
                    <div
                      key={t.techniqueId}
                      className="py-2.5 flex items-center justify-between gap-2"
                    >
                      <span className="text-[var(--ink)] font-medium leading-snug">
                        {t.name}
                      </span>
                      <span className="font-num text-[var(--mute)] shrink-0">
                        {t.count} saved{t.dueCount > 0 ? ` · ${t.dueCount} due` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-[var(--mute)]">No active technique suggestions.</p>
              )}
            </div>
          </div>
        )}
      </Card>
    </div>
  );
};

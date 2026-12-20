import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarCheck,
  Check,
  ChevronRight,
  Clock,
  Flame,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Target,
  Timer,
  TrendingDown,
  TrendingUp,
  Trophy,
  X,
} from 'lucide-react';
import {
  Difficulty,
  LearningGoals,
  PlayMode,
  PlayableOperation,
  PlayerProfile,
  RotatingChallengeDef,
} from '../types/game';
import { computeRecentPerformanceSummary } from '../utils/analytics';
import {
  DAILY_FIVE_COUNT,
  getDailyFiveAnsweredCount,
  getDailyFiveDifficulty,
  loadDailyFiveDraft,
} from '../utils/dailyFive';
import { DIFFICULTY_LABELS } from '../utils/math';
import { computeRevisionDashboardSummary } from '../utils/mistakes';
import {
  addDaysToKey,
  formatDurationShort,
  formatFriendlyDate,
  getDailyChallengeForDate,
  getFeaturedRotatingChallenge,
  getLevelInfo,
  getTimeUntilNextDay,
  getTodayKey,
  getWeekDateKeys,
  isChallengeCompletedToday,
  isMeaningfulPracticeDay,
  parseDateKey,
} from '../utils/progression';
import { GOAL_LIMITS, stepGoalValue } from '../utils/storage';
import { buildDailyFiveSharePayload } from '../utils/share';
import { computeWeeklyMastery } from '../utils/weeklyBadges';
import { ActivityCalendar } from './ActivityCalendar';
import { PlayerAvatar } from './PlayerAvatar';
import { ShareResultActions } from './ShareResultActions';
import { WeeklyBadgeIcon } from './WeeklyBadgeIcon';
import {
  Card,
  EmptyState,
  IconTile,
  InsightRow,
  ProgressBar,
  SectionHeader,
  SegmentedControl,
  StatTile,
  UiTone,
} from './ui';

interface DashboardScreenProps {
  profile: PlayerProfile;
  onStartMode: (
    mode: PlayMode,
    challenge?: RotatingChallengeDef
  ) => void;
  onSelectOperation: (op: PlayableOperation) => void;
  onSelectDifficulty: (d: Difficulty) => void;
  onClaimQuest: (questId: string) => void;
  onUpdateGoals: (patch: Partial<LearningGoals>) => void;
  onOpenChallenges: () => void;
  onOpenLearn: () => void;
  onOpenStats: () => void;
  onOpenBadges: () => void;
  onOpenProfile: () => void;
  onOpenSettings: () => void;
  onOpenMistakes: (startDueRevision?: boolean) => void;
}

const OPERATIONS: PlayableOperation[] = [
  'multiplication',
  'addition',
  'subtraction',
  'division',
  'percentages',
];

const OPERATION_META: Record<
  PlayableOperation,
  { symbol: string; short: string; label: string; tone: UiTone }
> = {
  multiplication: { symbol: '×', short: 'Multiply', label: 'Multiplication', tone: 'accent' },
  addition: { symbol: '+', short: 'Add', label: 'Addition', tone: 'ok' },
  subtraction: { symbol: '−', short: 'Subtract', label: 'Subtraction', tone: 'carry' },
  division: { symbol: '÷', short: 'Divide', label: 'Division', tone: 'info' },
  percentages: { symbol: '%', short: 'Percent', label: 'Percentages', tone: 'violet' },
};

function getTimeGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return 'Good morning';
  if (hr < 17) return 'Good afternoon';
  return 'Good evening';
}

export const DashboardScreen: React.FC<DashboardScreenProps> = ({
  profile,
  onStartMode,
  onSelectOperation,
  onSelectDifficulty,
  onClaimQuest,
  onUpdateGoals,
  onOpenChallenges,
  onOpenLearn,
  onOpenStats,
  onOpenBadges,
  onOpenProfile,
  onOpenSettings,
  onOpenMistakes,
}) => {
  const [todayKey, setTodayKey] = useState<string>(getTodayKey);
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [editingGoals, setEditingGoals] = useState<boolean>(false);
  const [countdown, setCountdown] = useState(getTimeUntilNextDay);

  useEffect(() => {
    let timeoutId: number | null = null;
    let intervalId: number | null = null;
    const sync = () => {
      const nextToday = getTodayKey();
      setTodayKey((prev) => {
        if (prev !== nextToday) {
          setSelectedDate(nextToday);
        }
        return nextToday;
      });
      setCountdown(getTimeUntilNextDay());
    };
    const schedule = () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      if (intervalId !== null) window.clearInterval(intervalId);
      const msUntilNextMinute = 60_000 - (Date.now() % 60_000) + 250;
      timeoutId = window.setTimeout(() => {
        sync();
        intervalId = window.setInterval(sync, 60_000);
      }, msUntilNextMinute);
    };
    const onVisibility = () => {
      if (!document.hidden) {
        sync();
        schedule();
      }
    };
    schedule();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      if (intervalId !== null) window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const nextDailyStr = `${pad2(countdown.hours)}h ${pad2(countdown.minutes)}m`;

  const levelInfo = getLevelInfo(profile.xp);
  const displayName = (profile.displayName || '').trim() || 'Guest';

  // Daily 5 state (completely independent from Daily Challenge, Goals, and Quests)
  const dailyFiveDone = profile.dailyFiveCompletions?.[todayKey];
  const dailyFiveDraft = useMemo(
    () => (dailyFiveDone ? null : loadDailyFiveDraft(todayKey)),
    // Re-read draft if today changes or new live attempts occurred
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dailyFiveDone, todayKey, profile.totalAttempted]
  );
  const dailyFiveDifficulty: Difficulty =
    dailyFiveDone?.difficulty ??
    dailyFiveDraft?.difficulty ??
    getDailyFiveDifficulty(profile);
  const dailyFiveResults: Array<boolean | null> = dailyFiveDone
    ? dailyFiveDone.results
    : dailyFiveDraft
    ? dailyFiveDraft.results
    : Array.from({ length: DAILY_FIVE_COUNT }, () => null);
  const dailyFiveAnswered = getDailyFiveAnsweredCount(dailyFiveResults);
  const dailyFiveNextIdx = dailyFiveResults.findIndex((r) => r === null);
  const dailyFiveAccuracy = dailyFiveDone
    ? Math.round((dailyFiveDone.score / DAILY_FIVE_COUNT) * 100)
    : 0;
  const dailyFiveInProgress = !dailyFiveDone && dailyFiveAnswered > 0;
  const dailyFiveSharePayload = useMemo(
    () =>
      dailyFiveDone
        ? buildDailyFiveSharePayload({
            dateKey: dailyFiveDone.date,
            score: dailyFiveDone.score,
            total: dailyFiveDone.total,
            timeSec: dailyFiveDone.timeSec,
            isReplay: false,
          })
        : null,
    [dailyFiveDone]
  );

  // Existing Daily Challenge & featured rotating challenge
  const dailyConfig = getDailyChallengeForDate(todayKey);
  const dailyDone = profile.dailyCompletions[todayKey];
  const featuredChallenge = getFeaturedRotatingChallenge(todayKey);
  const featuredDone = isChallengeCompletedToday(
    profile,
    todayKey,
    featuredChallenge.id
  );

  // Selected operation & difficulty for Quick Access
  const selectedOp = profile.selectedOperation ?? 'multiplication';
  const selectedOpMeta = OPERATION_META[selectedOp];
  const bestRaceForSelected =
    profile.operationDifficultyStats[selectedOp]?.[profile.lastDifficulty]?.bestRace
      ?.bestScore ?? 0;

  // Today & weekly goal stats derived strictly from persisted activity
  const todaySummary = profile.dailyActivity[todayKey];
  const todayCorrect = todaySummary?.correct ?? 0;
  const todayAttempted = todaySummary?.attempted ?? 0;
  const roundedTodaySec = Math.max(0, Math.round(todaySummary?.durationSec ?? 0));
  const dailyGoalMet = todayCorrect >= profile.goals.dailyQuestionTarget;

  const dailyTimeTargetSec = Math.max(60, profile.goals.dailyMinutesTarget * 60);
  const dailyTimeMet = roundedTodaySec >= dailyTimeTargetSec;

  const weekDays = useMemo(() => getWeekDateKeys(), [todayKey]);
  const weeklyCorrect = useMemo(() => {
    let sum = 0;
    for (const day of weekDays) {
      sum += profile.dailyActivity[day.dateKey]?.correct ?? 0;
    }
    return sum;
  }, [profile.dailyActivity, weekDays]);
  const weeklyGoalMet = weeklyCorrect >= profile.goals.weeklyQuestionTarget;

  const weeklyMastery = useMemo(() => {
    const refDate = parseDateKey(todayKey) ?? new Date();
    return computeWeeklyMastery(profile, refDate);
  }, [profile, todayKey]);
  const nextWeeklyBadge = useMemo(() => {
    const locked = weeklyMastery.badges.filter((b) => !b.earned);
    if (locked.length === 0) return null;
    let best = locked[0];
    for (const item of locked) {
      if (item.progressPct > best.progressPct) best = item;
    }
    return best.progressPct > 0 ? best : null;
  }, [weeklyMastery.badges]);

  const longestDailyStreak = Math.max(
    profile.longestDailyStreak,
    profile.dailyStreak
  );
  const todayCountsForStreak = isMeaningfulPracticeDay(
    todaySummary,
    Boolean(dailyDone)
  );
  const streakCaption =
    profile.dailyStreak > 0 && todayCountsForStreak
      ? 'Today is counted — come back anytime you feel like practising.'
      : profile.dailyStreak > 0
      ? 'Solve 3 sums or play the Daily Challenge whenever you are ready.'
      : todayAttempted > 0
      ? 'Nice start — 3 solved sums counts today as a practice day.'
      : 'Every short session counts — 3 solved sums starts a streak.';

  // Recent performance & like-for-like progress feedback (strictly real saved data)
  const recentPerf = useMemo(
    () => computeRecentPerformanceSummary(profile),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [profile, todayKey]
  );

  // Real trailing 7-day sparklines derived strictly from dailyActivity
  const sevenDayMetrics = useMemo(() => {
    const keys: string[] = [];
    for (let i = -6; i <= 0; i++) {
      keys.push(addDaysToKey(todayKey, i));
    }
    const solvedSeries: number[] = [];
    const accuracySeries: number[] = [];
    const avgTimeSeries: number[] = [];
    let sevenDaySolved = 0;
    let sevenDayAttempted = 0;
    let sevenDayDuration = 0;

    for (const k of keys) {
      const s = profile.dailyActivity[k];
      const att = s?.attempted ?? 0;
      const cor = s?.correct ?? 0;
      const dur = s?.durationSec ?? 0;
      solvedSeries.push(cor);
      sevenDaySolved += cor;
      sevenDayAttempted += att;
      sevenDayDuration += dur;
      if (att > 0) {
        accuracySeries.push(Math.round((cor / att) * 100));
        if (dur > 0) {
          avgTimeSeries.push(Number((dur / att).toFixed(1)));
        }
      }
    }

    const recentTimedSessions = profile.sessions
      .filter((s) => typeof s.avgTimeSec === 'number' && s.avgTimeSec > 0)
      .slice(-7);
    const avgTimeSec =
      recentTimedSessions.length > 0
        ? recentTimedSessions.reduce((acc, s) => acc + (s.avgTimeSec ?? 0), 0) /
          recentTimedSessions.length
        : sevenDayAttempted > 0 && sevenDayDuration > 0
        ? sevenDayDuration / sevenDayAttempted
        : null;

    return {
      solvedSeries,
      accuracySeries,
      avgTimeSeries:
        avgTimeSeries.length >= 2
          ? avgTimeSeries
          : recentTimedSessions.map((s) => Number((s.avgTimeSec ?? 0).toFixed(1))),
      sevenDaySolved,
      sevenDayAttempted,
      avgTimeSec,
    };
  }, [profile.dailyActivity, profile.sessions, todayKey]);

  // Mistake notebook / revision summary
  const revisionSummary = useMemo(
    () =>
      computeRevisionDashboardSummary(
        profile.recentMistakes,
        profile.revisionStats,
        todayKey
      ),
    [profile.recentMistakes, profile.revisionStats, todayKey]
  );
  const unresolvedCount = useMemo(
    () => profile.recentMistakes.filter((m) => m.status !== 'mastered').length,
    [profile.recentMistakes]
  );

  const claimedQuestsCount = profile.dailyQuests.filter((q) => q.claimed).length;

  return (
    <div className="space-y-4 sm:space-y-5 pb-4">
      {/* 1. Welcome & Horizontal XP Progress */}
      <Card as="section" aria-label="Player welcome and level progress" padding="sm">
        <div className="flex items-center justify-between gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label="Open player profile"
            className="flex items-center gap-3 min-w-0 flex-1 min-h-[44px] text-left rounded-xl hover:opacity-90 active:scale-[0.99] transition-transform"
          >
            <span className="shrink-0">
              <span className="sm:hidden block">
                <PlayerAvatar
                  avatarId={profile.avatarId}
                  frameId={profile.cosmetics.avatarFrame}
                  size="sm"
                  level={levelInfo.level}
                />
              </span>
              <span className="hidden sm:block">
                <PlayerAvatar
                  avatarId={profile.avatarId}
                  frameId={profile.cosmetics.avatarFrame}
                  size="md"
                  level={levelInfo.level}
                />
              </span>
            </span>

            <span className="min-w-0 flex-1 block">
              <span className="font-display text-base sm:text-xl font-bold text-[var(--ink)] truncate leading-tight block">
                {getTimeGreeting()}, {displayName}
              </span>
              <span className="flex items-center gap-x-1.5 text-[11px] sm:text-xs text-[var(--mute)] mt-0.5 min-w-0">
                <span className="font-semibold text-[var(--ink)] shrink-0 font-num">
                  Lv. {levelInfo.level}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">{levelInfo.title}</span>
              </span>
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <div
              aria-label={`Daily streak: ${profile.dailyStreak} ${
                profile.dailyStreak === 1 ? 'day' : 'days'
              }`}
              className={`min-h-[44px] px-2.5 sm:px-3 rounded-xl border inline-flex items-center gap-1.5 font-num text-xs sm:text-sm font-bold ${
                profile.dailyStreak > 0
                  ? 'bg-[var(--carry-soft)] border-[var(--carry)]/30 text-[var(--carry)]'
                  : 'bg-[var(--surface-alt)] border-[var(--line)] text-[var(--mute)]'
              }`}
            >
              <Flame className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{profile.dailyStreak}</span>
            </div>

            <button
              type="button"
              onClick={onOpenSettings}
              aria-label="Open settings"
              className="hidden sm:grid w-11 h-11 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] text-[var(--ink)] hover:border-[var(--line-strong)] place-items-center transition-colors"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="mt-3 pt-2.5 border-t border-[var(--line)]/70">
          <ProgressBar
            value={levelInfo.isMaxLevel ? 100 : levelInfo.xpIntoLevel}
            max={levelInfo.isMaxLevel ? 100 : Math.max(1, levelInfo.xpNeededForLevel)}
            tone="xp"
            size="sm"
            label={
              levelInfo.isMaxLevel
                ? `${profile.xp.toLocaleString()} XP total`
                : `${levelInfo.xpIntoLevel} / ${levelInfo.xpNeededForLevel} XP`
            }
            valueLabel={
              levelInfo.isMaxLevel
                ? 'Max Level'
                : `${Math.round(levelInfo.progress * 100)}% · Lv. ${levelInfo.level + 1}`
            }
            ariaLabel="Level XP progress"
          />
        </div>
      </Card>

      {/* Primary Focus Grid: Daily 5 Hero (1) + Quick Access (2) + Streak/Today & Recent Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        {/* 2. Daily 5 — Featured Gradient Hero Card */}
        <Card
          as="section"
          variant="hero"
          aria-label="Daily 5 quick practice"
          data-testid="daily5-card"
          className="order-1 lg:col-span-7 space-y-4"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-bold tracking-wide text-[var(--accent)]">
                Today · {DIFFICULTY_LABELS[dailyFiveDifficulty]}
              </div>
              <h2 className="mt-0.5 font-display text-xl sm:text-2xl font-bold text-[var(--ink)] tracking-tight leading-tight">
                Daily 5
              </h2>
              <p className="mt-1 text-xs sm:text-sm text-[var(--mute)] leading-snug max-w-md">
                {dailyFiveDone
                  ? 'All 5 finished for today. Great consistency.'
                  : dailyFiveInProgress
                  ? `Paused at question ${dailyFiveAnswered + 1} of ${DAILY_FIVE_COUNT}.`
                  : 'Five mixed sums across all operations, ready in about 90 seconds.'}
              </p>
            </div>

            <div
              data-testid="daily5-home-count"
              className="shrink-0 text-right font-num"
            >
              <div className="text-2xl sm:text-3xl font-bold text-[var(--ink)] leading-none">
                {dailyFiveDone ? DAILY_FIVE_COUNT : dailyFiveAnswered}
                <span className="text-sm sm:text-base font-medium text-[var(--mute)]">
                  /{DAILY_FIVE_COUNT}
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[var(--mute)]">
                {dailyFiveDone ? 'done' : 'completed'}
              </div>
            </div>
          </div>

          {/* Five Horizontal Question-Progress Indicators */}
          <div
            role="list"
            aria-label="Daily 5 question progress"
            className="grid grid-cols-5 gap-1.5 sm:gap-2"
          >
            {dailyFiveResults.map((res, idx) => {
              const isCurrent =
                !dailyFiveDone && res === null && idx === dailyFiveNextIdx;
              const state =
                res === true
                  ? 'correct'
                  : res === false
                  ? 'wrong'
                  : isCurrent
                  ? 'current'
                  : 'pending';
              return (
                <div
                  key={idx}
                  role="listitem"
                  data-testid={`daily5-home-slot-${idx}`}
                  data-state={state}
                  aria-label={`Question ${idx + 1}: ${
                    state === 'correct'
                      ? 'correct'
                      : state === 'wrong'
                      ? 'incorrect'
                      : state === 'current'
                      ? 'up next'
                      : 'not started'
                  }`}
                  className="space-y-1.5"
                >
                  <div
                    className={`h-2.5 w-full rounded-full transition-colors ${
                      state === 'correct'
                        ? 'bg-[var(--ok)]'
                        : state === 'wrong'
                        ? 'bg-[var(--bad)]'
                        : state === 'current'
                        ? 'bg-[var(--accent)]'
                        : 'bg-[var(--line-strong)]/75'
                    }`}
                  />
                  <div
                    className={`flex items-center justify-center gap-1 text-[11px] font-num font-semibold ${
                      state === 'correct'
                        ? 'text-[var(--ok)]'
                        : state === 'wrong'
                        ? 'text-[var(--bad)]'
                        : state === 'current'
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--mute)]'
                    }`}
                  >
                    {state === 'correct' ? (
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : state === 'wrong' ? (
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    ) : (
                      <span>Q{idx + 1}</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {dailyFiveDone ? (
            <div className="space-y-3.5 pt-1">
              <div
                data-testid="daily5-home-summary"
                className="grid grid-cols-3 gap-2 py-3 border-y border-[var(--line)]/80 text-center"
              >
                <div>
                  <div className="text-[11px] text-[var(--mute)]">Correct</div>
                  <div className="font-num text-base sm:text-lg font-bold text-[var(--ink)]">
                    {dailyFiveDone.score}/{DAILY_FIVE_COUNT}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--mute)]">Accuracy</div>
                  <div className="font-num text-base sm:text-lg font-bold text-[var(--ok)]">
                    {dailyFiveAccuracy}%
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-[var(--mute)]">Time</div>
                  <div className="font-num text-base sm:text-lg font-bold text-[var(--ink)]">
                    {dailyFiveDone.timeSec.toFixed(1)}s
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-start gap-2">
                  {dailyFiveSharePayload && (
                    <ShareResultActions
                      payload={dailyFiveSharePayload}
                      resetKey={`d5-home-${dailyFiveDone.date}-${dailyFiveDone.score}-${dailyFiveDone.timeSec}`}
                      layout="inline"
                      testIdPrefix="daily5-home"
                      feedbackAlign="left"
                    />
                  )}
                  <button
                    type="button"
                    data-testid="daily5-replay-btn"
                    onClick={() => onStartMode('daily5')}
                    className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)] text-sm font-semibold hover:bg-[var(--surface-alt)] inline-flex items-center justify-center gap-2 whitespace-nowrap active:scale-[0.98] transition-transform"
                  >
                    <RotateCcw className="w-4 h-4 shrink-0" />
                    <span>Practise Again</span>
                  </button>
                </div>
                <p className="text-[11px] sm:text-xs text-[var(--mute)] text-center sm:text-left">
                  Original score stays saved · New set in{' '}
                  <span className="font-num">{nextDailyStr}</span>
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 pt-0.5">
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                <button
                  type="button"
                  data-testid="daily5-start-btn"
                  onClick={() => onStartMode('daily5')}
                  className="w-full sm:w-auto sm:min-w-[184px] min-h-[48px] px-6 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm sm:text-base font-bold inline-flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-transform"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>{dailyFiveInProgress ? 'Resume Daily 5' : 'Start Daily 5'}</span>
                </button>
                <div className="flex items-center justify-between sm:flex-col sm:items-start gap-1 text-xs text-[var(--mute)] min-w-0">
                  <span className="font-semibold text-[var(--ink)] font-num">
                    Streak {profile.dailyStreak} {profile.dailyStreak === 1 ? 'day' : 'days'}
                  </span>
                  <span className="font-num text-[11px]">Resets in {nextDailyStr}</span>
                </div>
              </div>
            </div>
          )}

          {/* Compact Mon–Sun Weekly Streak Indicators inside Hero */}
          <div className="pt-3 border-t border-[var(--line)]/70">
            <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
              {weekDays.map((day) => {
                const summary = profile.dailyActivity[day.dateKey];
                const hasDaily = Boolean(profile.dailyCompletions[day.dateKey]);
                const active = isMeaningfulPracticeDay(summary, hasDaily);
                const partial = !active && Boolean(summary && summary.attempted > 0);
                const isToday = day.dateKey === todayKey;

                return (
                  <button
                    key={day.dateKey}
                    type="button"
                    onClick={() => setSelectedDate(day.dateKey)}
                    aria-label={`Inspect ${day.dateKey}`}
                    className={`min-h-[44px] rounded-xl border py-1 flex flex-col items-center justify-center gap-1 transition-colors ${
                      active
                        ? 'bg-[var(--ok-soft)] border-[var(--ok)]/35 text-[var(--ink)]'
                        : partial
                        ? 'bg-[var(--surface)]/80 border-[var(--line-strong)] text-[var(--ink)]'
                        : isToday
                        ? 'bg-[var(--surface)] border-[var(--accent)] text-[var(--ink)]'
                        : 'bg-[var(--surface)]/45 border-[var(--line)]/80 text-[var(--mute)]'
                    }`}
                  >
                    <span className="text-[10px] font-semibold leading-none">
                      {day.shortDay}
                    </span>
                    {active ? (
                      <Check className="w-3 h-3 text-[var(--ok)]" aria-hidden="true" />
                    ) : partial ? (
                      <span className="w-2.5 h-1 rounded-full bg-[var(--mute)]/70" />
                    ) : (
                      <span className="font-num text-[10px] font-bold leading-none">
                        {day.dayNumber}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </Card>

        {/* 3. Today's Goal, Daily Challenge & Revision Prompt */}
        <Card
          as="section"
          aria-label="Streak and today's status"
          className="order-2 lg:col-span-5 lg:row-span-2 space-y-4"
        >
          <SectionHeader
            title={`${profile.dailyStreak} ${profile.dailyStreak === 1 ? 'day' : 'days'} streak`}
            subtitle={`Best daily streak: ${longestDailyStreak}d`}
            icon={<Flame className="w-4 h-4" />}
            iconTone={profile.dailyStreak > 0 ? 'carry' : 'neutral'}
          />
          <p className="text-xs text-[var(--mute)] leading-relaxed -mt-2">
            {streakCaption}
          </p>

          <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
            {/* Daily Challenge */}
            <div className="py-3 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[var(--ink)] truncate">
                  {dailyConfig.title}
                </div>
                <div className="text-[11px] text-[var(--mute)] mt-0.5 leading-snug">
                  {dailyDone
                    ? `Done · ${dailyDone.score}/${dailyDone.total} in ${dailyDone.timeSec.toFixed(1)}s`
                    : `${DIFFICULTY_LABELS[dailyConfig.difficulty]} · ${dailyConfig.questionCount} sums · +${dailyConfig.xpReward} XP`}
                </div>
              </div>
              <button
                type="button"
                data-testid="daily-challenge-btn"
                onClick={() => onStartMode('daily')}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold shrink-0 inline-flex items-center gap-1 transition-colors ${
                  dailyDone
                    ? 'bg-[var(--ok-soft)] text-[var(--ok)]'
                    : 'bg-[var(--ink)] text-[var(--surface)] hover:opacity-90'
                }`}
              >
                {dailyDone ? (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    <span>Replay</span>
                  </>
                ) : (
                  <span>Play</span>
                )}
              </button>
            </div>

            {/* Today's Goal */}
            <div className="py-3 last:pb-0 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--ink)]">
                    Today&apos;s Goal
                  </div>
                  <div className="text-[11px] text-[var(--mute)] font-num mt-0.5">
                    <span className="font-semibold text-[var(--ink)]">
                      {todayCorrect}
                    </span>{' '}
                    / {profile.goals.dailyQuestionTarget} correct
                    {dailyGoalMet ? ' · Reached' : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingGoals((prev) => !prev)}
                  aria-expanded={editingGoals}
                  className="min-h-[44px] px-3 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] inline-flex items-center gap-1.5 shrink-0 transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>{editingGoals ? 'Done' : 'Edit'}</span>
                </button>
              </div>

              <ProgressBar
                value={todayCorrect}
                max={Math.max(1, profile.goals.dailyQuestionTarget)}
                tone={dailyGoalMet ? 'ok' : 'accent'}
                size="sm"
                ariaLabel="Today's question goal progress"
              />

              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-[11px] text-[var(--mute)] font-num">
                <span className={dailyTimeMet ? 'text-[var(--ok)] font-semibold' : ''}>
                  Time {roundedTodaySec > 0 ? formatDurationShort(roundedTodaySec) : '0m'}/
                  {profile.goals.dailyMinutesTarget}m
                </span>
                <span className={weeklyGoalMet ? 'text-[var(--ok)] font-semibold' : ''}>
                  Week {weeklyCorrect}/{profile.goals.weeklyQuestionTarget}
                </span>
              </div>

              {editingGoals && (
                <div className="border-t border-[var(--line)] pt-3 space-y-2.5">
                  {(
                    [
                      {
                        label: 'Daily questions',
                        hint: `${GOAL_LIMITS.dailyQuestions.min}–${GOAL_LIMITS.dailyQuestions.max}`,
                        val: profile.goals.dailyQuestionTarget,
                        decLabel: 'Decrease daily question target',
                        incLabel: 'Increase daily question target',
                        limits: GOAL_LIMITS.dailyQuestions,
                        apply: (v: number) => onUpdateGoals({ dailyQuestionTarget: v }),
                      },
                      {
                        label: 'Daily minutes',
                        hint: `${GOAL_LIMITS.dailyMinutes.min}–${GOAL_LIMITS.dailyMinutes.max} min`,
                        val: profile.goals.dailyMinutesTarget,
                        decLabel: 'Decrease daily minutes target',
                        incLabel: 'Increase daily minutes target',
                        limits: GOAL_LIMITS.dailyMinutes,
                        apply: (v: number) => onUpdateGoals({ dailyMinutesTarget: v }),
                      },
                      {
                        label: 'Weekly questions',
                        hint: `${GOAL_LIMITS.weeklyQuestions.min}–${GOAL_LIMITS.weeklyQuestions.max}`,
                        val: profile.goals.weeklyQuestionTarget,
                        decLabel: 'Decrease weekly question target',
                        incLabel: 'Increase weekly question target',
                        limits: GOAL_LIMITS.weeklyQuestions,
                        apply: (v: number) => onUpdateGoals({ weeklyQuestionTarget: v }),
                      },
                    ] as const
                  ).map((row) => (
                    <div key={row.label} className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-[var(--ink)]">{row.label}</div>
                        <div className="text-[11px] text-[var(--mute)]">{row.hint}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          aria-label={row.decLabel}
                          disabled={row.val <= row.limits.min}
                          onClick={() =>
                            row.apply(stepGoalValue(row.val, -1, row.limits.min, row.limits.max, row.limits.step))
                          }
                          className="w-11 h-11 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] grid place-items-center text-[var(--ink)] disabled:opacity-35"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="font-num text-sm font-bold text-[var(--ink)] w-9 text-center">
                          {row.val}
                        </span>
                        <button
                          type="button"
                          aria-label={row.incLabel}
                          disabled={row.val >= row.limits.max}
                          onClick={() =>
                            row.apply(stepGoalValue(row.val, 1, row.limits.min, row.limits.max, row.limits.step))
                          }
                          className="w-11 h-11 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] grid place-items-center text-[var(--ink)] disabled:opacity-35"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {revisionSummary.dueTodayCount > 0 && (
              <div className="pt-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[var(--ink)]">
                    Smart Revision
                  </div>
                  <div className="text-[11px] text-[var(--bad)] font-semibold mt-0.5">
                    {revisionSummary.dueTodayCount}{' '}
                    {revisionSummary.dueTodayCount === 1 ? 'mistake' : 'mistakes'} due today
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onOpenMistakes(true)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[var(--bad-soft)] border border-[var(--bad)]/30 text-xs font-bold text-[var(--bad)] shrink-0"
                >
                  Review
                </button>
              </div>
            )}
          </div>
        </Card>

        {/* 4. Quick Access: 5 Rectangular Operator Cards + Difficulty SegmentedControl + 2x2 Primary Shortcuts */}
        <Card
          as="section"
          aria-label="Quick access shortcuts"
          className="order-3 lg:col-span-7 space-y-3.5"
        >
          <SectionHeader
            title="Quick Access"
            action={
              <button
                type="button"
                onClick={onOpenLearn}
                className="min-h-[44px] px-2 -mr-2 text-xs font-semibold text-[var(--accent)] hover:opacity-85 inline-flex items-center gap-1 whitespace-nowrap"
              >
                <span>Technique library</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            }
          />

          {/* 5 Rectangular Operator Cards (horizontal scroll-snap on narrow mobile, 5-col grid sm+) */}
          <div
            role="group"
            aria-label="Choose mathematical operation"
            className="flex min-[380px]:grid min-[380px]:grid-cols-5 gap-1.5 sm:gap-2 overflow-x-auto min-[380px]:overflow-visible snap-x snap-mandatory pb-1 min-[380px]:pb-0"
          >
            {OPERATIONS.map((op) => {
              const active = selectedOp === op;
              const meta = OPERATION_META[op];
              return (
                <button
                  key={op}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectOperation(op)}
                  className={`snap-start shrink-0 min-w-[72px] min-[380px]:min-w-0 min-h-[64px] px-1.5 sm:px-2.5 py-2.5 rounded-2xl border flex flex-col items-center justify-center gap-1 transition-all duration-150 ${
                    active
                      ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--ink)] shadow-[var(--shadow-focus)]'
                      : 'bg-[var(--surface-alt)]/60 border-[var(--line)] text-[var(--mute)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span
                    className={`font-num text-xl font-bold leading-none ${
                      active ? 'text-[var(--accent)]' : 'text-[var(--ink)]'
                    }`}
                  >
                    {meta.symbol}
                  </span>
                  <span className="text-[11px] font-semibold leading-none whitespace-nowrap">
                    {meta.short}
                  </span>
                </button>
              );
            })}
          </div>

          <SegmentedControl
            ariaLabel="Practice and Race difficulty"
            value={String(profile.lastDifficulty) as '0' | '1' | '2'}
            onChange={(val) => onSelectDifficulty(Number(val) as Difficulty)}
            options={([0, 1, 2] as Difficulty[]).map((d) => ({
              value: String(d) as '0' | '1' | '2',
              label: DIFFICULTY_LABELS[d],
            }))}
          />

          {/* Balanced 2x2 Primary Shortcut Cards */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              data-testid="shortcut-learn"
              onClick={() => onStartMode('learn')}
              className="min-h-[82px] p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--surface-alt)]/45 hover:border-[var(--line-strong)] text-left flex flex-col justify-between gap-2.5 transition-colors active:scale-[0.99]"
            >
              <IconTile tone="info" size="sm">
                <BookOpen className="w-4 h-4" />
              </IconTile>
              <div>
                <div className="font-display text-sm font-bold text-[var(--ink)] leading-tight">
                  Learn
                </div>
                <div className="text-[11px] text-[var(--mute)] truncate mt-0.5">
                  {selectedOpMeta.short} guide
                </div>
              </div>
            </button>

            <button
              type="button"
              data-testid="shortcut-practice"
              onClick={() => onStartMode('practice')}
              className="min-h-[82px] p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--surface-alt)]/45 hover:border-[var(--line-strong)] text-left flex flex-col justify-between gap-2.5 transition-colors active:scale-[0.99]"
            >
              <IconTile tone="ok" size="sm">
                <Target className="w-4 h-4" />
              </IconTile>
              <div>
                <div className="font-display text-sm font-bold text-[var(--ink)] leading-tight">
                  Practice
                </div>
                <div className="text-[11px] text-[var(--mute)] truncate mt-0.5">
                  {DIFFICULTY_LABELS[profile.lastDifficulty]} · untimed
                </div>
              </div>
            </button>

            <button
              type="button"
              data-testid="shortcut-race"
              onClick={() => onStartMode('race')}
              className="min-h-[82px] p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--surface-alt)]/45 hover:border-[var(--line-strong)] text-left flex flex-col justify-between gap-2.5 transition-colors active:scale-[0.99]"
            >
              <IconTile tone="carry" size="sm">
                <Timer className="w-4 h-4" />
              </IconTile>
              <div>
                <div className="font-display text-sm font-bold text-[var(--ink)] leading-tight">
                  Race
                </div>
                <div className="text-[11px] text-[var(--mute)] font-num truncate mt-0.5">
                  {bestRaceForSelected > 0 ? `Best ${bestRaceForSelected}` : '60s sprint'}
                </div>
              </div>
            </button>

            <button
              type="button"
              data-testid="shortcut-mistakes"
              onClick={() => onOpenMistakes(false)}
              className="relative min-h-[82px] p-3.5 rounded-2xl border border-[var(--line)] bg-[var(--surface-alt)]/45 hover:border-[var(--line-strong)] text-left flex flex-col justify-between gap-2.5 transition-colors active:scale-[0.99]"
            >
              <div className="flex items-start justify-between gap-2 w-full">
                <IconTile tone="bad" size="sm">
                  <RotateCcw className="w-4 h-4" />
                </IconTile>
                {revisionSummary.dueTodayCount > 0 && (
                  <span
                    aria-label={`${revisionSummary.dueTodayCount} due today`}
                    className="min-w-[22px] h-[22px] px-1.5 rounded-full bg-[var(--bad)] text-white font-num text-[11px] font-bold inline-flex items-center justify-center shrink-0"
                  >
                    {revisionSummary.dueTodayCount}
                  </span>
                )}
              </div>
              <div>
                <div className="font-display text-sm font-bold text-[var(--ink)] leading-tight">
                  Notebook
                </div>
                <div className="text-[11px] text-[var(--mute)] font-num truncate mt-0.5">
                  {revisionSummary.dueTodayCount > 0
                    ? `${revisionSummary.dueTodayCount} due today`
                    : unresolvedCount > 0
                    ? `${unresolvedCount} saved`
                    : 'All clear'}
                </div>
              </div>
            </button>
          </div>

          {/* Secondary Quick Links: Statistics & Challenges */}
          <div className="grid grid-cols-2 gap-2.5 pt-0.5">
            <button
              type="button"
              data-testid="shortcut-stats"
              onClick={onOpenStats}
              className="min-h-[46px] px-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-strong)] flex items-center gap-2 text-left transition-colors"
            >
              <BarChart3 className="w-4 h-4 text-[var(--info)] shrink-0" />
              <span className="text-xs font-semibold text-[var(--ink)] truncate">
                Statistics
              </span>
            </button>

            <button
              type="button"
              data-testid="shortcut-challenges"
              onClick={onOpenChallenges}
              className="min-h-[46px] px-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-strong)] flex items-center gap-2 text-left transition-colors"
            >
              <Sparkles className="w-4 h-4 text-[var(--carry)] shrink-0" />
              <span className="text-xs font-semibold text-[var(--ink)] truncate">
                Challenges
              </span>
            </button>
          </div>
        </Card>
      </div>

      {/* 5. Recent Performance — 3 Sparkline StatTiles + Insight Feedback */}
      <Card
        as="section"
        aria-label="Recent performance and improvement"
        data-testid="recent-performance-card"
        className="space-y-4"
      >
        <SectionHeader
          title="Recent Performance"
          subtitle={recentPerf.hasAnyData ? 'Trailing 7-day activity & session trends' : undefined}
          icon={<TrendingUp className="w-4 h-4" />}
          iconTone="ok"
          action={
            <button
              type="button"
              onClick={onOpenStats}
              className="min-h-[44px] px-2 -mr-2 text-xs font-semibold text-[var(--mute)] hover:text-[var(--ink)] inline-flex items-center gap-0.5 whitespace-nowrap"
            >
              <span>Full stats</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          }
        />

        {!recentPerf.hasAnyData ? (
          <EmptyState
            compact
            icon={<BarChart3 className="w-4 h-4" />}
            iconTone="info"
            title="No completed sessions yet"
            description="Finish today's Daily 5 or a quick Practice set to unlock real accuracy, speed, and volume trends."
            actionLabel="Start Daily 5"
            onAction={() => onStartMode('daily5')}
          />
        ) : (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <StatTile
                label="Accuracy"
                value={
                  recentPerf.recentAccuracyPct !== null
                    ? `${recentPerf.recentAccuracyPct}%`
                    : '—'
                }
                sublabel={
                  recentPerf.recentSessionCount > 0
                    ? `Last ${recentPerf.recentSessionCount} ${
                        recentPerf.recentSessionCount === 1 ? 'session' : 'sessions'
                      }`
                    : 'Need more attempts'
                }
                tone="ok"
                sparkline={sevenDayMetrics.accuracySeries}
                sparklineLabel="7-day accuracy trend"
              />

              <StatTile
                label="Avg time"
                value={
                  sevenDayMetrics.avgTimeSec !== null
                    ? `${sevenDayMetrics.avgTimeSec.toFixed(1)}s`
                    : '—'
                }
                sublabel="Per question (timed)"
                tone="info"
                sparkline={sevenDayMetrics.avgTimeSeries}
                sparklineLabel="Recent average solve time trend"
              />

              <StatTile
                label="Solved (7d)"
                value={sevenDayMetrics.sevenDaySolved.toLocaleString()}
                sublabel={
                  recentPerf.mostRecent
                    ? `Last: ${recentPerf.mostRecent.correct}/${recentPerf.mostRecent.attempted} · ${recentPerf.mostRecent.modeLabel}`
                    : `${sevenDayMetrics.sevenDayAttempted} attempted`
                }
                tone="gold"
                sparkline={sevenDayMetrics.solvedSeries}
                sparklineLabel="7-day solved count trend"
              />
            </div>

            {/* Like-for-like Progress Feedback */}
            <div
              data-testid="progress-feedback"
              aria-label="Progress feedback"
              className="grid grid-cols-1 md:grid-cols-2 gap-2.5"
            >
              <InsightRow
                testId="feedback-accuracy"
                icon={
                  recentPerf.feedback.accuracy.status === 'dipping' ? (
                    <TrendingDown className="w-4 h-4" />
                  ) : recentPerf.feedback.accuracy.status === 'steady' ? (
                    <Minus className="w-4 h-4" />
                  ) : (
                    <TrendingUp className="w-4 h-4" />
                  )
                }
                iconTone={
                  recentPerf.feedback.accuracy.status === 'improving'
                    ? 'ok'
                    : recentPerf.feedback.accuracy.status === 'dipping'
                    ? 'carry'
                    : 'neutral'
                }
                title="Accuracy"
                meta={recentPerf.feedback.accuracy.headline}
                metaTone={
                  recentPerf.feedback.accuracy.status === 'improving'
                    ? 'ok'
                    : recentPerf.feedback.accuracy.status === 'dipping'
                    ? 'carry'
                    : 'neutral'
                }
                description={recentPerf.feedback.accuracy.detail}
                className="bg-[var(--surface-alt)]/35"
              />

              <InsightRow
                testId="feedback-speed"
                icon={
                  recentPerf.feedback.speed.status === 'improving' ? (
                    <TrendingUp className="w-4 h-4" />
                  ) : recentPerf.feedback.speed.status === 'dipping' ? (
                    <TrendingDown className="w-4 h-4" />
                  ) : (
                    <Timer className="w-4 h-4" />
                  )
                }
                iconTone={
                  recentPerf.feedback.speed.status === 'improving' ? 'ok' : 'info'
                }
                title="Speed"
                meta={recentPerf.feedback.speed.headline}
                metaTone={
                  recentPerf.feedback.speed.status === 'improving' ? 'ok' : 'neutral'
                }
                description={recentPerf.feedback.speed.detail}
                className="bg-[var(--surface-alt)]/35"
              />

              <InsightRow
                testId="feedback-operations"
                icon={<Target className="w-4 h-4" />}
                iconTone={
                  recentPerf.feedback.operations.status === 'compared' ||
                  recentPerf.feedback.operations.status === 'balanced'
                    ? 'ok'
                    : 'violet'
                }
                title="Operations"
                meta={recentPerf.feedback.operations.headline}
                metaTone={
                  recentPerf.feedback.operations.status === 'compared' ||
                  recentPerf.feedback.operations.status === 'balanced'
                    ? 'ok'
                    : 'neutral'
                }
                description={recentPerf.feedback.operations.detail}
                className="bg-[var(--surface-alt)]/35"
              />

              <InsightRow
                testId="feedback-habit"
                icon={<CalendarCheck className="w-4 h-4" />}
                iconTone={
                  recentPerf.feedback.habit.status === 'consistent' ? 'ok' : 'carry'
                }
                title="Habit"
                meta={recentPerf.feedback.habit.headline}
                metaTone={
                  recentPerf.feedback.habit.status === 'consistent' ? 'ok' : 'neutral'
                }
                description={recentPerf.feedback.habit.detail}
                className="bg-[var(--surface-alt)]/35"
              />
            </div>

            {recentPerf.recentActivity.length > 0 && (
              <div className="divide-y divide-[var(--line)] border-t border-[var(--line)]">
                {recentPerf.recentActivity.slice(0, 3).map((item) => (
                  <div
                    key={item.id}
                    className="py-2 last:pb-0 flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-semibold text-[var(--ink)]">
                        {item.modeLabel}
                      </span>
                      <span className="text-[var(--mute)]"> · {item.scopeLabel}</span>
                    </div>
                    <div className="font-num text-[var(--mute)] shrink-0 whitespace-nowrap">
                      <span className="font-semibold text-[var(--ink)]">
                        {item.correct}/{item.attempted}
                      </span>{' '}
                      · {item.date === todayKey ? 'Today' : formatFriendlyDate(item.date)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </Card>

      {/* 6. Weekly Mastery Preview */}
      <Card
        as="section"
        aria-label="Weekly mastery badges"
        data-testid="weekly-mastery-preview"
        className="space-y-3"
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="min-w-0 space-y-2 lg:max-w-sm lg:flex-1">
            <SectionHeader
              title="Weekly Mastery"
              subtitle={`${weeklyMastery.compactRangeLabel} · Mon–Sun`}
              icon={<Trophy className="w-4 h-4" />}
              iconTone="gold"
              action={
                <button
                  type="button"
                  onClick={onOpenBadges}
                  className="lg:hidden min-h-[44px] px-2 -mr-2 text-xs font-semibold text-[var(--mute)] hover:text-[var(--ink)] inline-flex items-center gap-0.5 whitespace-nowrap"
                >
                  <span>All badges</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              }
            />

            <ProgressBar
              value={weeklyMastery.earnedCount}
              max={Math.max(1, weeklyMastery.totalCount)}
              tone="ok"
              size="sm"
              label={`${weeklyMastery.earnedCount} of ${weeklyMastery.totalCount} earned`}
              valueLabel={
                weeklyMastery.pastEarnedCount > 0
                  ? `${weeklyMastery.pastEarnedCount} prior`
                  : undefined
              }
              ariaLabel="Weekly mastery badge progress"
            />

            <p className="text-[11px] text-[var(--mute)] leading-snug">
              {weeklyMastery.earnedCount === weeklyMastery.totalCount
                ? 'All 7 badges earned this week.'
                : nextWeeklyBadge
                ? `Closest: ${nextWeeklyBadge.def.title} · ${nextWeeklyBadge.progressLabel}`
                : 'Complete a practice session or Daily 5 to start earning this week.'}
            </p>
          </div>

          <div className="flex items-center justify-between gap-3">
            <div
              className="grid grid-cols-7 gap-1 sm:gap-2 flex-1 lg:flex-none"
              aria-label="Current week badge status"
            >
              {weeklyMastery.badges.map((item) => (
                <div
                  key={item.def.id}
                  data-testid={`weekly-preview-badge-${item.def.id}`}
                  data-earned={item.earned ? 'true' : 'false'}
                  title={`${item.def.title}: ${
                    item.earned ? `Earned — ${item.earnedSummary}` : item.progressLabel
                  }`}
                  className="flex flex-col items-center gap-1 min-w-0"
                >
                  <WeeklyBadgeIcon
                    badgeId={item.def.id}
                    earned={item.earned}
                    size="xs"
                    className="sm:w-9 sm:h-9 sm:rounded-xl"
                  />
                  <span
                    className={`hidden sm:block text-[10px] leading-tight whitespace-nowrap ${
                      item.earned ? 'text-[var(--ink)] font-semibold' : 'text-[var(--mute)]'
                    }`}
                  >
                    {item.def.shortTitle}
                  </span>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={onOpenBadges}
              className="hidden lg:inline-flex min-h-[44px] px-2 -mr-2 text-xs font-semibold text-[var(--mute)] hover:text-[var(--ink)] items-center gap-0.5 shrink-0 whitespace-nowrap"
            >
              <span>All badges</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </Card>

      {/* 7. Daily Quests & Activity Calendar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5 items-start">
        <Card
          as="section"
          aria-label="Daily quests and featured challenge"
          className="lg:col-span-7 space-y-3"
        >
          <SectionHeader
            title="Daily Quests"
            subtitle={`${claimedQuestsCount}/${profile.dailyQuests.length} claimed · Resets in ${nextDailyStr}`}
            icon={<Clock className="w-4 h-4" />}
            iconTone="violet"
          />

          <div className="divide-y divide-[var(--line)]">
            {profile.dailyQuests.map((quest) => {
              const done = quest.progress >= quest.target;
              return (
                <div key={quest.id} className="py-3 first:pt-1 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm font-semibold text-[var(--ink)]">
                        <span className="leading-snug">{quest.title}</span>
                        <span className="text-xs font-num text-[var(--mute)]">
                          {Math.min(quest.progress, quest.target)}/{quest.target}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--mute)] mt-0.5">
                        {quest.description}
                      </p>
                    </div>

                    {quest.claimed ? (
                      <span className="text-xs font-semibold text-[var(--ok)] shrink-0">
                        Claimed
                      </span>
                    ) : done ? (
                      <button
                        type="button"
                        onClick={() => onClaimQuest(quest.id)}
                        className="min-h-[44px] px-3.5 rounded-xl bg-[var(--ok)] text-[var(--on-ok)] text-xs font-bold shrink-0 active:scale-[0.96] transition-transform"
                      >
                        Claim +{quest.xpReward}
                      </button>
                    ) : (
                      <span className="text-xs font-num font-semibold text-[var(--mute)] shrink-0">
                        +{quest.xpReward} XP
                      </span>
                    )}
                  </div>

                  <ProgressBar
                    value={quest.progress}
                    max={Math.max(1, quest.target)}
                    tone={done ? 'ok' : 'accent'}
                    size="xs"
                    ariaLabel={`${quest.title} progress`}
                  />
                </div>
              );
            })}

            {/* Featured Rotating Challenge */}
            <div className="pt-3 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-[var(--ink)] truncate">
                  Featured: {featuredChallenge.title}
                </div>
                <p className="text-[11px] text-[var(--mute)] mt-0.5 leading-snug">
                  {featuredChallenge.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onStartMode('challenge', featuredChallenge)}
                className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold shrink-0 transition-colors ${
                  featuredDone
                    ? 'bg-[var(--ok-soft)] text-[var(--ok)]'
                    : 'border border-[var(--line)] bg-[var(--surface-alt)] text-[var(--ink)] hover:border-[var(--line-strong)]'
                }`}
              >
                {featuredDone ? 'Cleared' : `+${featuredChallenge.xpReward} XP`}
              </button>
            </div>
          </div>
        </Card>

        <div className="lg:col-span-5">
          <ActivityCalendar
            dailyActivity={profile.dailyActivity}
            dailyCompletions={profile.dailyCompletions}
            todayKey={todayKey}
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
          />
        </div>
      </div>
    </div>
  );
};

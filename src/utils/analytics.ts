import { getTechniqueById } from '../data/techniques';
import {
  DailyActivitySummary,
  Difficulty,
  PlayMode,
  PlayableOperation,
  PlayerProfile,
  SessionRecord,
  TopicId,
  TopicStats,
} from '../types/game';
import { isMistakeDue } from './mistakes';
import {
  addDaysToKey,
  getMonthCalendarGrid,
  getTodayKey,
  getWeekDateKeys,
  isMeaningfulPracticeDay,
  parseDateKey,
} from './progression';

export type TimeFilter = 'week' | 'month' | 'all';

export interface PeriodAnalytics {
  filter: TimeFilter;
  rangeLabel: string;
  attempted: number;
  correct: number;
  incorrect: number;
  accuracyPct: number | null;
  durationSec: number;
  sessions: number;
  activeDays: number;
  xpEarned: number;
}

export interface TopicMasteryInfo {
  id: TopicId;
  label: string;
  availableInApp: boolean;
  attempted: number;
  correct: number;
  accuracyPct: number | null;
  recentAccuracyPct: number | null;
  recentSampleCount: number;
  masteryScore: number | null;
  tierLabel: 'Not enough data' | 'Building' | 'Developing' | 'Proficient' | 'Mastered';
  statusNote: string;
}

export interface LearningInsight {
  id: string;
  tone: 'positive' | 'neutral' | 'attention';
  title: string;
  detail: string;
}

export const MIN_ATTEMPTS_FOR_MASTERY = 10;

export const TOPIC_CATALOG: Array<{
  id: TopicId;
  label: string;
  availableInApp: boolean;
}> = [
  { id: 'multiplication', label: 'Multiplication', availableInApp: true },
  { id: 'addition', label: 'Addition', availableInApp: true },
  { id: 'subtraction', label: 'Subtraction', availableInApp: true },
  { id: 'division', label: 'Division', availableInApp: true },
  { id: 'percentages', label: 'Percentages', availableInApp: true },
];

export function getMonthPrefix(year: number, monthIndex: number): string {
  const dt = new Date(year, monthIndex, 1);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}-`;
}

export function computePeriodAnalytics(
  profile: PlayerProfile,
  filter: TimeFilter,
  referenceDate = new Date()
): PeriodAnalytics {
  const entries = Object.values(profile.dailyActivity);

  if (filter === 'week') {
    const weekDays = getWeekDateKeys(referenceDate);
    const weekKeySet = new Set(weekDays.map((d) => d.dateKey));
    let attempted = 0;
    let correct = 0;
    let durationSec = 0;
    let sessions = 0;
    let activeDays = 0;
    let xpEarned = 0;

    let hasDailyEntryInWeek = false;

    for (const day of weekDays) {
      const summary = profile.dailyActivity[day.dateKey];
      const hasDaily = Boolean(profile.dailyCompletions[day.dateKey]);
      if (summary) {
        hasDailyEntryInWeek = true;
        attempted += summary.attempted;
        correct += summary.correct;
        durationSec += summary.durationSec;
        sessions += summary.sessions;
        xpEarned += summary.xpEarned;
      }
      if ((summary && summary.attempted > 0) || hasDaily) {
        activeDays += 1;
      }
    }

    // Fallback to legacy session records only when dailyActivity has no entries for this week
    if (sessions === 0 && !hasDailyEntryInWeek) {
      sessions = profile.sessions.filter(
        (s) => weekKeySet.has(s.date) && s.attempted > 0
      ).length;
    }

    const incorrect = Math.max(0, attempted - correct);
    return {
      filter,
      rangeLabel: 'This Week (Mon–Sun)',
      attempted,
      correct,
      incorrect,
      accuracyPct: attempted > 0 ? Math.round((correct / attempted) * 100) : null,
      durationSec: Number(durationSec.toFixed(1)),
      sessions,
      activeDays,
      xpEarned,
    };
  }

  if (filter === 'month') {
    const prefix = getMonthPrefix(
      referenceDate.getFullYear(),
      referenceDate.getMonth()
    );
    const monthName = referenceDate.toLocaleDateString(undefined, {
      month: 'long',
      year: 'numeric',
    });

    let attempted = 0;
    let correct = 0;
    let durationSec = 0;
    let sessions = 0;
    let xpEarned = 0;
    const activeSet = new Set<string>();
    let hasDailyEntryInMonth = false;

    for (const summary of entries) {
      if (!summary.date.startsWith(prefix)) continue;
      hasDailyEntryInMonth = true;
      attempted += summary.attempted;
      correct += summary.correct;
      durationSec += summary.durationSec;
      sessions += summary.sessions;
      xpEarned += summary.xpEarned;
      if (summary.attempted > 0) activeSet.add(summary.date);
    }

    for (const dateKey of Object.keys(profile.dailyCompletions)) {
      if (dateKey.startsWith(prefix)) activeSet.add(dateKey);
    }

    // Match weekly fallback: only derive session count from sessions[] when dailyActivity has no entries for this month
    if (sessions === 0 && !hasDailyEntryInMonth) {
      sessions = profile.sessions.filter(
        (s) => s.date.startsWith(prefix) && s.attempted > 0
      ).length;
    }

    const incorrect = Math.max(0, attempted - correct);
    return {
      filter,
      rangeLabel: monthName,
      attempted,
      correct,
      incorrect,
      accuracyPct: attempted > 0 ? Math.round((correct / attempted) * 100) : null,
      durationSec: Number(durationSec.toFixed(1)),
      sessions,
      activeDays: activeSet.size,
      xpEarned,
    };
  }

  // All Time
  let activityAttempted = 0;
  let activityCorrect = 0;
  let activityDuration = 0;
  let activityXp = 0;
  const activeSet = new Set<string>();

  for (const summary of entries) {
    activityAttempted += summary.attempted;
    activityCorrect += summary.correct;
    activityDuration += summary.durationSec;
    activityXp += summary.xpEarned;
    if (summary.attempted > 0) activeSet.add(summary.date);
  }
  for (const dateKey of Object.keys(profile.dailyCompletions)) {
    activeSet.add(dateKey);
  }

  const opBuckets = profile.operationDifficultyStats
    ? [
        profile.operationDifficultyStats.multiplication,
        profile.operationDifficultyStats.addition,
        profile.operationDifficultyStats.subtraction,
        profile.operationDifficultyStats.division,
        profile.operationDifficultyStats.percentages,
      ]
    : [profile.difficultyStats];
  const diffDuration = opBuckets.reduce(
    (sum, b) =>
      sum + b[0].totalTimeSec + b[1].totalTimeSec + b[2].totalTimeSec,
    0
  );

  const attempted = Math.max(profile.totalAttempted, activityAttempted);
  const correct = Math.min(attempted, Math.max(profile.totalCorrect, activityCorrect));
  const incorrect = Math.max(0, attempted - correct);
  const durationSec = Math.max(activityDuration, diffDuration);

  return {
    filter,
    rangeLabel: 'All Recorded History',
    attempted,
    correct,
    incorrect,
    accuracyPct: attempted > 0 ? Math.round((correct / attempted) * 100) : null,
    durationSec: Number(durationSec.toFixed(1)),
    sessions: profile.totalSessions,
    activeDays: activeSet.size,
    xpEarned: Math.max(profile.xp, activityXp),
  };
}

export function computeTopicMastery(
  profile: PlayerProfile
): TopicMasteryInfo[] {
  const totalActiveDays = Object.values(profile.dailyActivity).filter(
    (d) => d.attempted > 0
  ).length;

  return TOPIC_CATALOG.map((meta) => {
    const stat: TopicStats | undefined = profile.topicStats[meta.id];
    const attempted = stat?.attempted ?? 0;
    const correct = stat?.correct ?? 0;
    const recent = stat?.recentOutcomes ?? [];

    if (attempted < MIN_ATTEMPTS_FOR_MASTERY) {
      const remaining = MIN_ATTEMPTS_FOR_MASTERY - attempted;
      return {
        id: meta.id,
        label: meta.label,
        availableInApp: meta.availableInApp,
        attempted,
        correct,
        accuracyPct: null,
        recentAccuracyPct: null,
        recentSampleCount: recent.length,
        masteryScore: null,
        tierLabel: 'Not enough data',
        statusNote: meta.availableInApp
          ? attempted === 0
            ? `Solve at least ${MIN_ATTEMPTS_FOR_MASTERY} problems to unlock mastery`
            : `${attempted}/${MIN_ATTEMPTS_FOR_MASTERY} attempted — solve ${remaining} more to unlock mastery`
          : 'Practice modes for this topic are planned for a future update',
      };
    }

    const overallAcc = correct / attempted;
    const accuracyPct = Math.round(overallAcc * 100);
    const hasRecent = recent.length >= 5;
    const recentAcc = hasRecent
      ? recent.filter(Boolean).length / recent.length
      : overallAcc;
    const recentAccuracyPct = hasRecent ? Math.round(recentAcc * 100) : null;

    // Volume factor: reaches 1.0 at 40+ questions so small sample sizes don't cap at 100%
    const volumeFactor = Math.min(1, attempted / 40);

    // Consistency factor: rewards sustained accuracy + multi-day practice
    const consistencyDayFactor = Math.min(1, Math.max(0.25, totalActiveDays / 5));
    const consistencyScore = hasRecent
      ? Math.min(1, (recentAcc * 0.7 + consistencyDayFactor * 0.3))
      : Math.min(1, overallAcc * 0.7 + consistencyDayFactor * 0.3);

    const rawScore =
      overallAcc * 45 +
      recentAcc * 25 +
      volumeFactor * 15 +
      consistencyScore * 15;
    const masteryScore = Math.min(100, Math.max(0, Math.round(rawScore)));

    let tierLabel: TopicMasteryInfo['tierLabel'] = 'Building';
    if (masteryScore >= 90 && attempted >= 25) {
      tierLabel = 'Mastered';
    } else if (masteryScore >= 75) {
      tierLabel = 'Proficient';
    } else if (masteryScore >= 55) {
      tierLabel = 'Developing';
    }

    const statusNote = hasRecent
      ? `Recent ${recent.filter(Boolean).length}/${recent.length} correct (${recentAccuracyPct}%)`
      : `Based on ${attempted} ${attempted === 1 ? 'problem' : 'problems'} across ${Math.max(1, totalActiveDays)} active ${
          totalActiveDays === 1 ? 'day' : 'days'
        }`;

    return {
      id: meta.id,
      label: meta.label,
      availableInApp: meta.availableInApp,
      attempted,
      correct,
      accuracyPct,
      recentAccuracyPct,
      recentSampleCount: recent.length,
      masteryScore,
      tierLabel,
      statusNote,
    };
  });
}

export interface MonthlyHeatmapCell {
  dateKey: string;
  day: number;
  summary: DailyActivitySummary | undefined;
  hasDailyCompletion: boolean;
  attempted: number;
  correct: number;
  durationSec: number;
  intensity: 0 | 1 | 2 | 3 | 4;
  state: 'active' | 'inactive' | 'future' | 'pre_member';
}

export interface MonthlyHeatmapData {
  monthLabel: string;
  leadingEmpty: number;
  cells: MonthlyHeatmapCell[];
  daysInMonth: number;
  elapsedDaysInMonth: number;
  activeDays: number;
  totalAttempted: number;
  totalCorrect: number;
  totalDurationSec: number;
  practiceFrequencyPct: number;
}

export function buildMonthlyHeatmapData(
  profile: PlayerProfile,
  year: number,
  monthIndex: number,
  referenceDate = new Date()
): MonthlyHeatmapData {
  const todayKey = getTodayKey(referenceDate);
  const grid = getMonthCalendarGrid(year, monthIndex);
  const firstOfView = new Date(year, monthIndex, 1);
  const viewYear = firstOfView.getFullYear();
  const viewMonth = firstOfView.getMonth();

  const isCurrentMonth =
    viewYear === referenceDate.getFullYear() &&
    viewMonth === referenceDate.getMonth();
  const isFutureMonth =
    viewYear > referenceDate.getFullYear() ||
    (viewYear === referenceDate.getFullYear() && viewMonth > referenceDate.getMonth());

  const elapsedDaysInMonth = isFutureMonth
    ? 0
    : isCurrentMonth
    ? referenceDate.getDate()
    : grid.days.length;

  let activeDays = 0;
  let totalAttempted = 0;
  let totalCorrect = 0;
  let totalDurationSec = 0;

  const cells: MonthlyHeatmapCell[] = grid.days.map((d) => {
    const summary = profile.dailyActivity[d.dateKey];
    const hasDailyCompletion = Boolean(profile.dailyCompletions[d.dateKey]);
    const attempted = summary?.attempted ?? 0;
    const correct = summary?.correct ?? 0;
    const durationSec = summary?.durationSec ?? 0;

    if (attempted > 0 || hasDailyCompletion) {
      activeDays += 1;
    }
    totalAttempted += attempted;
    totalCorrect += correct;
    totalDurationSec += durationSec;

    let intensity: 0 | 1 | 2 | 3 | 4 = 0;
    if (attempted >= 25) intensity = 4;
    else if (attempted >= 12) intensity = 3;
    else if (attempted >= 5) intensity = 2;
    else if (attempted > 0 || hasDailyCompletion) intensity = 1;

    let state: MonthlyHeatmapCell['state'] = 'inactive';
    if (attempted > 0 || hasDailyCompletion) {
      state = 'active';
    } else if (d.dateKey > todayKey) {
      state = 'future';
    } else if (profile.memberSince && d.dateKey < profile.memberSince) {
      state = 'pre_member';
    }

    return {
      dateKey: d.dateKey,
      day: d.day,
      summary,
      hasDailyCompletion,
      attempted,
      correct,
      durationSec,
      intensity,
      state,
    };
  });

  const practiceFrequencyPct =
    elapsedDaysInMonth > 0
      ? Math.round((activeDays / elapsedDaysInMonth) * 100)
      : 0;

  return {
    monthLabel: grid.monthLabel,
    leadingEmpty: grid.leadingEmpty,
    cells,
    daysInMonth: grid.days.length,
    elapsedDaysInMonth,
    activeDays,
    totalAttempted,
    totalCorrect,
    totalDurationSec: Number(totalDurationSec.toFixed(1)),
    practiceFrequencyPct,
  };
}

export function generateLearningInsights(
  profile: PlayerProfile,
  topicMastery: TopicMasteryInfo[],
  referenceDate = new Date()
): LearningInsight[] {
  const insights: LearningInsight[] = [];
  const todayKey = getTodayKey(referenceDate);

  // 1. Week-over-week accuracy comparison (requires >= 5 attempts in both weeks)
  const thisWeek = getWeekDateKeys(referenceDate);
  const prevWeekRef = parseDateKey(addDaysToKey(thisWeek[0].dateKey, -1)) ?? referenceDate;
  const prevWeek = getWeekDateKeys(prevWeekRef);

  const sumWeek = (keys: string[]) => {
    let att = 0;
    let cor = 0;
    let days = 0;
    for (const k of keys) {
      const s = profile.dailyActivity[k];
      if (s && s.attempted > 0) {
        att += s.attempted;
        cor += s.correct;
        days += 1;
      } else if (profile.dailyCompletions[k]) {
        days += 1;
      }
    }
    return { att, cor, days };
  };

  const curW = sumWeek(thisWeek.map((d) => d.dateKey));
  const lastW = sumWeek(prevWeek.map((d) => d.dateKey));

  if (curW.att >= 5 && lastW.att >= 5) {
    const curAcc = Math.round((curW.cor / curW.att) * 100);
    const lastAcc = Math.round((lastW.cor / lastW.att) * 100);
    const diff = curAcc - lastAcc;
    if (diff >= 3) {
      insights.push({
        id: 'weekly-acc-up',
        tone: 'positive',
        title: 'Your accuracy improved this week',
        detail: `${curAcc}% accuracy across ${curW.att} problems this week, up from ${lastAcc}% last week.`,
      });
    } else if (diff <= -4) {
      insights.push({
        id: 'weekly-acc-down',
        tone: 'attention',
        title: 'Accuracy dipped slightly this week',
        detail: `${curAcc}% across ${curW.att} problems compared to ${lastAcc}% last week. Try a slower Practice run or guided Learn refresh.`,
      });
    }
  }

  // 2. Practice consistency across distinct days
  const allActiveDays = Object.values(profile.dailyActivity).filter(
    (d) => d.attempted > 0
  ).length;

  if (curW.days >= 3) {
    insights.push({
      id: 'weekly-consistency',
      tone: 'positive',
      title: `You practised on ${curW.days} different days this week`,
      detail: `Consistent short sessions build faster recall (${curW.att} questions attempted this week).`,
    });
  } else if (allActiveDays >= 3) {
    insights.push({
      id: 'overall-consistency',
      tone: 'positive',
      title: `Active on ${allActiveDays} separate calendar days`,
      detail:
        profile.dailyStreak >= 2
          ? `You are on a ${profile.dailyStreak}-day daily streak.`
          : 'Spaced practice across multiple days strengthens mental carry speed.',
    });
  }

  // 3. Solving speed trend: compare strictly like-for-like timed sessions
  // (same operation, difficulty, and mode; excludes guided learn)
  const buckets = new Map<string, SessionRecord[]>();
  for (const s of profile.sessions) {
    if (
      s.mode === 'learn' ||
      typeof s.avgTimeSec !== 'number' ||
      !Number.isFinite(s.avgTimeSec) ||
      s.avgTimeSec <= 0 ||
      s.attempted < 2
    ) {
      continue;
    }
    const topic = s.mode === 'daily5' ? 'mixed' : (s.topic ?? 'multiplication');
    const key = `${topic}|${s.difficulty}|${s.mode}`;
    const list = buckets.get(key) ?? [];
    list.push(s);
    buckets.set(key, list);
  }

  let chosenBucket: SessionRecord[] | null = null;
  for (const list of buckets.values()) {
    if (list.length < 4) continue;
    if (!chosenBucket) {
      chosenBucket = list;
      continue;
    }
    const curLatest = list[list.length - 1]?.timestamp ?? 0;
    const bestLatest = chosenBucket[chosenBucket.length - 1]?.timestamp ?? 0;
    if (list.length > chosenBucket.length || (list.length === chosenBucket.length && curLatest > bestLatest)) {
      chosenBucket = list;
    }
  }

  if (chosenBucket && chosenBucket.length >= 4) {
    const split = Math.floor(chosenBucket.length / 2);
    const earlier = chosenBucket.slice(0, split);
    const recent = chosenBucket.slice(split);
    const avg = (arr: SessionRecord[]) =>
      arr.reduce((sum, s) => sum + (s.avgTimeSec ?? 0), 0) / arr.length;
    const earlierAvg = avg(earlier);
    const recentAvg = avg(recent);
    const delta = earlierAvg - recentAvg;

    const sample = chosenBucket[0];
    const diffLabel =
      sample.difficulty === 0 ? 'Easy' : sample.difficulty === 1 ? 'Medium' : 'Hard';
    const topicName =
      sample.mode === 'daily5'
        ? 'Mixed'
        : sample.topic === 'addition'
        ? 'Addition'
        : sample.topic === 'subtraction'
        ? 'Subtraction'
        : sample.topic === 'division'
        ? 'Division'
        : sample.topic === 'percentages'
        ? 'Percentages'
        : 'Multiplication';
    const modeLabel =
      sample.mode === 'race'
        ? 'Race'
        : sample.mode === 'daily'
        ? 'Daily'
        : sample.mode === 'daily5'
        ? 'Daily 5'
        : sample.mode === 'challenge'
        ? 'Challenge'
        : 'Practice';
    const scopeLabel = `${diffLabel} ${topicName} ${modeLabel}`;

    if (delta >= 0.3) {
      insights.push({
        id: 'speed-improved',
        tone: 'positive',
        title: `Faster ${topicName.toLowerCase()} solving speed`,
        detail: `${scopeLabel} averaged ${recentAvg.toFixed(1)}s per problem recently, down from ${earlierAvg.toFixed(1)}s across earlier sessions.`,
      });
    } else if (delta <= -0.5) {
      insights.push({
        id: 'speed-slower',
        tone: 'neutral',
        title: `Slower ${topicName.toLowerCase()} pace recently`,
        detail: `${scopeLabel} shifted from ${earlierAvg.toFixed(1)}s to ${recentAvg.toFixed(1)}s per problem across your ${chosenBucket.length} matching sessions.`,
      });
    }
  }

  // 4. Topic mastery & balance insights (only for unlocked topics >= 10 attempts)
  const qualifiedTopics = topicMastery.filter(
    (t) => t.masteryScore !== null && t.accuracyPct !== null
  );
  if (qualifiedTopics.length > 0) {
    const sorted = [...qualifiedTopics].sort(
      (a, b) => (b.masteryScore ?? 0) - (a.masteryScore ?? 0)
    );
    const strongest = sorted[0];

    if (
      strongest.recentAccuracyPct !== null &&
      strongest.accuracyPct !== null &&
      strongest.recentAccuracyPct <= strongest.accuracyPct - 10
    ) {
      insights.push({
        id: `topic-revisit-${strongest.id}`,
        tone: 'attention',
        title: `Revisit ${strongest.label} fundamentals`,
        detail:
          strongest.id === 'multiplication'
            ? `Recent accuracy in ${strongest.label} (${strongest.recentAccuracyPct}%) is below your overall ${strongest.accuracyPct}%. A quick guided Learn round can sharpen crosswise carries.`
            : `Recent accuracy in ${strongest.label} (${strongest.recentAccuracyPct}%) is below your overall ${strongest.accuracyPct}%. A quick guided Learn lesson can sharpen your mental steps.`,
      });
    } else if ((strongest.accuracyPct ?? 0) >= 75) {
      insights.push({
        id: `topic-strong-${strongest.id}`,
        tone: 'positive',
        title:
          qualifiedTopics.length >= 2
            ? `${strongest.label} is your strongest topic`
            : `Strong accuracy in ${strongest.label}`,
        detail:
          qualifiedTopics.length >= 2
            ? `${strongest.accuracyPct}% accuracy across ${strongest.attempted} problems (${strongest.tierLabel} tier).`
            : `${strongest.accuracyPct}% accuracy across ${strongest.attempted} problems. Practise 10+ in another topic to compare strengths.`,
      });
    } else if ((strongest.accuracyPct ?? 100) < 65) {
      insights.push({
        id: `topic-focus-${strongest.id}`,
        tone: 'attention',
        title: `Focus on accuracy in ${strongest.label}`,
        detail:
          strongest.id === 'multiplication'
            ? `Currently at ${strongest.accuracyPct}% across ${strongest.attempted} problems. Use the Practice carry tracker to reduce carry slips.`
            : `Currently at ${strongest.accuracyPct}% across ${strongest.attempted} problems. Walk through the worked examples and retry missed items in the Mistake Notebook.`,
      });
    }

    if (qualifiedTopics.length >= 2) {
      const byAcc = [...qualifiedTopics].sort(
        (a, b) => (b.accuracyPct ?? 0) - (a.accuracyPct ?? 0)
      );
      const topAcc = byAcc[0];
      const lowAcc = byAcc[byAcc.length - 1];
      const gap = (topAcc.accuracyPct ?? 0) - (lowAcc.accuracyPct ?? 0);
      if (gap >= 8 && lowAcc.id !== topAcc.id) {
        insights.push({
          id: `topic-practice-next-${lowAcc.id}`,
          tone: 'attention',
          title: `${lowAcc.label} could use more practice`,
          detail: `${lowAcc.accuracyPct}% accuracy across ${lowAcc.attempted} problems, compared with ${topAcc.accuracyPct}% in ${topAcc.label}.`,
        });
      }
    }
  }

  // 5. Mistake Notebook reminder (only when unresolved mistakes exist)
  const unresolvedCount = profile.recentMistakes.filter(
    (m) => m.status !== 'mastered'
  ).length;
  if (unresolvedCount >= 2 && insights.length < 4) {
    insights.push({
      id: 'review-mistakes',
      tone: 'neutral',
      title: `${unresolvedCount} missed problems in your Mistake Notebook`,
      detail: `Revisit them in Smart Revision to build spaced mastery without affecting normal accuracy.`,
    });
  }

  void todayKey;

  return insights.slice(0, 4);
}

export interface RevisionAnalyticsSummary {
  totalCaptured: number;
  activeNotebookCount: number;
  needsReviewCount: number;
  dueTodayCount: number;
  masteredCount: number;
  revisionAttempts: number;
  revisionCorrect: number;
  revisionSuccessRate: number | null;
  sessionsCompleted: number;
  mostDifficultCategory: {
    id: TopicId;
    label: string;
    unresolvedCount: number;
    totalMisses: number;
  } | null;
  techniquesNeedingRevision: Array<{
    techniqueId: string;
    name: string;
    categoryLabel: string;
    count: number;
    dueCount: number;
  }>;
}

export function computeRevisionAnalytics(
  profile: PlayerProfile,
  referenceDate = new Date()
): RevisionAnalyticsSummary {
  const todayKey = getTodayKey(referenceDate);
  let needsReviewCount = 0;
  let dueTodayCount = 0;
  let masteredCount = 0;

  const categoryAgg = new Map<
    TopicId,
    { unresolvedCount: number; totalMisses: number }
  >();
  const techAgg = new Map<
    string,
    { count: number; dueCount: number; category: TopicId }
  >();

  for (const m of profile.recentMistakes) {
    if (m.status === 'mastered') {
      masteredCount += 1;
    } else {
      needsReviewCount += 1;
      const due = isMistakeDue(m, todayKey);
      if (due) dueTodayCount += 1;

      const catCur = categoryAgg.get(m.category) ?? {
        unresolvedCount: 0,
        totalMisses: 0,
      };
      catCur.unresolvedCount += 1;
      catCur.totalMisses += m.encounterCount;
      categoryAgg.set(m.category, catCur);

      const techKey = m.techniqueId ?? 'standard';
      const techCur = techAgg.get(techKey) ?? {
        count: 0,
        dueCount: 0,
        category: m.category,
      };
      techCur.count += 1;
      if (due) techCur.dueCount += 1;
      techAgg.set(techKey, techCur);
    }
  }

  let mostDifficultCategory: RevisionAnalyticsSummary['mostDifficultCategory'] = null;
  for (const [id, data] of categoryAgg.entries()) {
    if (
      !mostDifficultCategory ||
      data.totalMisses > mostDifficultCategory.totalMisses ||
      (data.totalMisses === mostDifficultCategory.totalMisses &&
        data.unresolvedCount > mostDifficultCategory.unresolvedCount)
    ) {
      const label =
        TOPIC_CATALOG.find((t) => t.id === id)?.label ?? id;
      mostDifficultCategory = {
        id,
        label,
        unresolvedCount: data.unresolvedCount,
        totalMisses: data.totalMisses,
      };
    }
  }

  const techniquesNeedingRevision = Array.from(techAgg.entries())
    .filter(([techniqueId]) => {
      if (techniqueId === 'standard') return true;
      const tech = getTechniqueById(techniqueId);
      return Boolean(tech && !tech.hidden);
    })
    .map(([techniqueId, data]) => {
      const tech = techniqueId !== 'standard' ? getTechniqueById(techniqueId) : undefined;
      const categoryLabel =
        TOPIC_CATALOG.find((t) => t.id === data.category)?.label ?? data.category;
      return {
        techniqueId,
        name: tech?.name ?? 'Standard Method',
        categoryLabel,
        count: data.count,
        dueCount: data.dueCount,
      };
    })
    .sort((a, b) => b.dueCount - a.dueCount || b.count - a.count)
    .slice(0, 5);

  const revisionAttempts = profile.revisionStats.totalRevisionAttempts;
  const revisionCorrect = profile.revisionStats.totalRevisionCorrect;
  const revisionSuccessRate =
    revisionAttempts > 0
      ? Math.round((revisionCorrect / revisionAttempts) * 100)
      : null;

  return {
    totalCaptured: Math.max(profile.revisionStats.totalCaptured, profile.recentMistakes.length),
    activeNotebookCount: profile.recentMistakes.length,
    needsReviewCount,
    dueTodayCount,
    masteredCount,
    revisionAttempts,
    revisionCorrect,
    revisionSuccessRate,
    sessionsCompleted: profile.revisionStats.sessionsCompleted,
    mostDifficultCategory,
    techniquesNeedingRevision,
  };
}

export interface RecentSessionSnapshot {
  id: string;
  date: string;
  mode: PlayMode;
  modeLabel: string;
  scopeLabel: string;
  correct: number;
  attempted: number;
  accuracyPct: number;
  avgTimeSec: number | null;
}

/** Minimum attempts in a session before it can join a like-for-like trend bucket. */
export const MIN_ATTEMPTS_PER_TREND_SESSION = 3;

/** Minimum matching sessions (same mode, operation, and difficulty) required to compare earlier vs recent halves. */
export const MIN_SESSIONS_FOR_TREND = 4;

/** Minimum attempts in a playable operation before comparing strengths across operations. */
export const MIN_ATTEMPTS_FOR_OP_COMPARISON = MIN_ATTEMPTS_FOR_MASTERY;

export type TrendDirection = 'improving' | 'steady' | 'dipping' | 'insufficient';

export interface ProgressTrendFeedback {
  status: TrendDirection;
  headline: string;
  detail: string;
  scopeLabel: string | null;
  sampleCount: number;
  neededCount: number;
  earlierValue: number | null;
  recentValue: number | null;
  delta: number | null;
}

export interface OperationSummaryItem {
  id: PlayableOperation;
  label: string;
  accuracyPct: number;
  attempted: number;
}

export interface OperationBalanceFeedback {
  status: 'compared' | 'balanced' | 'single' | 'insufficient';
  headline: string;
  detail: string;
  strongest: OperationSummaryItem | null;
  needsPractice: OperationSummaryItem | null;
  qualifiedCount: number;
}

export interface HabitFeedback {
  status: 'consistent' | 'building' | 'early' | 'insufficient';
  headline: string;
  detail: string;
  activeDaysLast7: number;
  activeDaysLast14: number;
  totalActiveDays: number;
}

export interface ProgressFeedbackSummary {
  accuracy: ProgressTrendFeedback;
  speed: ProgressTrendFeedback;
  operations: OperationBalanceFeedback;
  habit: HabitFeedback;
}

export interface RecentPerformanceImprovement {
  status: 'up' | 'down' | 'same' | 'insufficient';
  deltaPct: number | null;
  detail: string;
}

export interface RecentPerformanceSummary {
  hasAnyData: boolean;
  mostRecent: RecentSessionSnapshot | null;
  recentAccuracyPct: number | null;
  recentSessionCount: number;
  bestRace: {
    score: number;
    opLabel: string;
    diffLabel: string;
  } | null;
  improvement: RecentPerformanceImprovement;
  feedback: ProgressFeedbackSummary;
  recentActivity: RecentSessionSnapshot[];
}

const MODE_LABELS: Record<PlayMode, string> = {
  learn: 'Learn',
  practice: 'Practice',
  race: 'Race',
  daily: 'Daily Challenge',
  daily5: 'Daily 5',
  challenge: 'Challenge',
};

const FULL_OP_LABELS: Record<PlayableOperation, string> = {
  addition: 'Addition',
  subtraction: 'Subtraction',
  multiplication: 'Multiplication',
  division: 'Division',
  percentages: 'Percentages',
};

const SHORT_OP_LABELS: Record<PlayableOperation, string> = {
  multiplication: 'Multiply',
  addition: 'Add',
  subtraction: 'Subtract',
  division: 'Divide',
  percentages: 'Percent',
};

const SHORT_DIFF_LABELS: Record<Difficulty, string> = {
  0: 'Easy',
  1: 'Medium',
  2: 'Hard',
};

export function formatBucketScopeLabel(sample: SessionRecord): string {
  const diffLabel = SHORT_DIFF_LABELS[sample.difficulty] ?? 'Easy';
  const modeLabel =
    sample.mode === 'daily' ? 'Daily' : MODE_LABELS[sample.mode] ?? 'Practice';
  if (sample.mode === 'daily5') {
    return `${diffLabel} Daily 5`;
  }
  const opLabel =
    sample.topic === 'addition'
      ? 'Addition'
      : sample.topic === 'subtraction'
      ? 'Subtraction'
      : sample.topic === 'division'
      ? 'Division'
      : sample.topic === 'percentages'
      ? 'Percentages'
      : 'Multiplication';
  return `${diffLabel} ${opLabel} ${modeLabel}`;
}

export function getComparableBucketKey(s: SessionRecord): string | null {
  if (s.mode === 'learn') return null;
  if (s.mode === 'daily5') return `daily5|mixed|${s.difficulty}`;
  const topic =
    s.topic === 'addition' ||
    s.topic === 'subtraction' ||
    s.topic === 'multiplication' ||
    s.topic === 'division' ||
    s.topic === 'percentages'
      ? s.topic
      : s.mode === 'daily' || s.mode === 'challenge'
      ? 'multiplication'
      : null;
  if (!topic) return null;
  return `${s.mode}|${topic}|${s.difficulty}`;
}

function pickBestBucket(
  buckets: Map<string, SessionRecord[]>,
  minCount: number
): SessionRecord[] | null {
  let chosen: SessionRecord[] | null = null;
  let chosenLatest = -Infinity;
  for (const list of buckets.values()) {
    if (list.length < minCount) continue;
    const latest = list[list.length - 1]?.timestamp ?? 0;
    if (
      !chosen ||
      latest > chosenLatest ||
      (latest === chosenLatest && list.length > chosen.length)
    ) {
      chosen = list;
      chosenLatest = latest;
    }
  }
  return chosen;
}

function pickClosestBucket(buckets: Map<string, SessionRecord[]>): SessionRecord[] | null {
  let chosen: SessionRecord[] | null = null;
  let chosenLatest = -Infinity;
  for (const list of buckets.values()) {
    if (list.length === 0) continue;
    const latest = list[list.length - 1]?.timestamp ?? 0;
    if (
      !chosen ||
      list.length > chosen.length ||
      (list.length === chosen.length && latest > chosenLatest)
    ) {
      chosen = list;
      chosenLatest = latest;
    }
  }
  return chosen;
}

function plural(n: number, singular: string, pluralWord = `${singular}s`): string {
  return n === 1 ? singular : pluralWord;
}

/**
 * Computes strictly factual, like-for-like progress feedback derived solely
 * from persisted profile data. Compares only matching (mode, operation,
 * difficulty) session buckets with at least 4 sessions of 3+ attempts each
 * (2 earlier vs 2 recent), keeps accuracy and speed separate, and explains
 * what is needed whenever data is insufficient.
 */
export function computeProgressFeedback(
  profile: PlayerProfile,
  referenceDate = new Date()
): ProgressFeedbackSummary {
  const chronological = profile.sessions
    .map((session, idx) => ({ session, idx }))
    .sort((a, b) => a.session.timestamp - b.session.timestamp || a.idx - b.idx)
    .map(({ session }) => session);

  const accBuckets = new Map<string, SessionRecord[]>();
  const speedBuckets = new Map<string, SessionRecord[]>();

  for (const s of chronological) {
    if (s.attempted < MIN_ATTEMPTS_PER_TREND_SESSION) continue;
    const key = getComparableBucketKey(s);
    if (!key) continue;

    const accList = accBuckets.get(key) ?? [];
    accList.push(s);
    accBuckets.set(key, accList);

    if (
      typeof s.avgTimeSec === 'number' &&
      Number.isFinite(s.avgTimeSec) &&
      s.avgTimeSec > 0
    ) {
      const speedList = speedBuckets.get(key) ?? [];
      speedList.push(s);
      speedBuckets.set(key, speedList);
    }
  }

  // 1. Accuracy trend (like-for-like weighted accuracy: earlier half vs recent half)
  const chosenAcc = pickBestBucket(accBuckets, MIN_SESSIONS_FOR_TREND);
  let accuracy: ProgressTrendFeedback;
  if (chosenAcc) {
    const scopeLabel = formatBucketScopeLabel(chosenAcc[0]);
    const split = Math.floor(chosenAcc.length / 2);
    const earlier = chosenAcc.slice(0, split);
    const recent = chosenAcc.slice(split);

    const sumAcc = (arr: SessionRecord[]) => {
      let cor = 0;
      let att = 0;
      for (const s of arr) {
        cor += Math.min(s.attempted, Math.max(0, s.correct));
        att += s.attempted;
      }
      return att > 0 ? Math.round((cor / att) * 100) : 0;
    };

    const earlierPct = sumAcc(earlier);
    const recentPct = sumAcc(recent);
    const delta = recentPct - earlierPct;

    if (delta >= 4) {
      accuracy = {
        status: 'improving',
        headline: `Improving (+${delta}%)`,
        detail: `${recentPct}% vs ${earlierPct}% earlier · ${scopeLabel}`,
        scopeLabel,
        sampleCount: chosenAcc.length,
        neededCount: 0,
        earlierValue: earlierPct,
        recentValue: recentPct,
        delta,
      };
    } else if (delta <= -4) {
      accuracy = {
        status: 'dipping',
        headline: `Down slightly (${delta}%)`,
        detail: `${recentPct}% vs ${earlierPct}% earlier · ${scopeLabel}`,
        scopeLabel,
        sampleCount: chosenAcc.length,
        neededCount: 0,
        earlierValue: earlierPct,
        recentValue: recentPct,
        delta,
      };
    } else {
      accuracy = {
        status: 'steady',
        headline: `Steady at ${recentPct}%`,
        detail: `Compared with ${earlierPct}% earlier · ${scopeLabel}`,
        scopeLabel,
        sampleCount: chosenAcc.length,
        neededCount: 0,
        earlierValue: earlierPct,
        recentValue: recentPct,
        delta,
      };
    }
  } else {
    const closest = pickClosestBucket(accBuckets);
    if (closest) {
      const scopeLabel = formatBucketScopeLabel(closest[0]);
      const needed = MIN_SESSIONS_FOR_TREND - closest.length;
      accuracy = {
        status: 'insufficient',
        headline: 'Not enough data',
        detail: `Finish ${needed} more ${scopeLabel} ${plural(needed, 'session')} (${MIN_ATTEMPTS_PER_TREND_SESSION}+ sums) to compare.`,
        scopeLabel,
        sampleCount: closest.length,
        neededCount: needed,
        earlierValue: null,
        recentValue: null,
        delta: null,
      };
    } else {
      accuracy = {
        status: 'insufficient',
        headline: 'Not enough data',
        detail: `Finish ${MIN_SESSIONS_FOR_TREND} matching sessions (${MIN_ATTEMPTS_PER_TREND_SESSION}+ sums each) to track accuracy.`,
        scopeLabel: null,
        sampleCount: 0,
        neededCount: MIN_SESSIONS_FOR_TREND,
        earlierValue: null,
        recentValue: null,
        delta: null,
      };
    }
  }

  // 2. Speed trend (like-for-like avg solve time: earlier half vs recent half)
  const chosenSpeed = pickBestBucket(speedBuckets, MIN_SESSIONS_FOR_TREND);
  let speed: ProgressTrendFeedback;
  if (chosenSpeed) {
    const scopeLabel = formatBucketScopeLabel(chosenSpeed[0]);
    const split = Math.floor(chosenSpeed.length / 2);
    const earlier = chosenSpeed.slice(0, split);
    const recent = chosenSpeed.slice(split);

    const meanTime = (arr: SessionRecord[]) =>
      arr.reduce((sum, s) => sum + (s.avgTimeSec ?? 0), 0) / arr.length;

    const earlierAvg = Number(meanTime(earlier).toFixed(2));
    const recentAvg = Number(meanTime(recent).toFixed(2));
    // Positive delta means faster (fewer seconds per problem)
    const fasterBy = Number((earlierAvg - recentAvg).toFixed(2));

    if (fasterBy >= 0.3) {
      speed = {
        status: 'improving',
        headline: `Faster (−${fasterBy.toFixed(1)}s/sum)`,
        detail: `${recentAvg.toFixed(1)}s vs ${earlierAvg.toFixed(1)}s earlier · ${scopeLabel}`,
        scopeLabel,
        sampleCount: chosenSpeed.length,
        neededCount: 0,
        earlierValue: earlierAvg,
        recentValue: recentAvg,
        delta: fasterBy,
      };
    } else if (fasterBy <= -0.5) {
      const slowerBy = Math.abs(fasterBy);
      speed = {
        status: 'dipping',
        headline: `Slower (+${slowerBy.toFixed(1)}s/sum)`,
        detail: `${recentAvg.toFixed(1)}s vs ${earlierAvg.toFixed(1)}s earlier · ${scopeLabel}`,
        scopeLabel,
        sampleCount: chosenSpeed.length,
        neededCount: 0,
        earlierValue: earlierAvg,
        recentValue: recentAvg,
        delta: fasterBy,
      };
    } else {
      speed = {
        status: 'steady',
        headline: `Steady at ${recentAvg.toFixed(1)}s/sum`,
        detail: `Compared with ${earlierAvg.toFixed(1)}s earlier · ${scopeLabel}`,
        scopeLabel,
        sampleCount: chosenSpeed.length,
        neededCount: 0,
        earlierValue: earlierAvg,
        recentValue: recentAvg,
        delta: fasterBy,
      };
    }
  } else {
    const closest = pickClosestBucket(speedBuckets);
    if (closest) {
      const scopeLabel = formatBucketScopeLabel(closest[0]);
      const needed = MIN_SESSIONS_FOR_TREND - closest.length;
      speed = {
        status: 'insufficient',
        headline: 'Not enough data',
        detail: `Finish ${needed} more timed ${scopeLabel} ${plural(needed, 'session')} to compare pace.`,
        scopeLabel,
        sampleCount: closest.length,
        neededCount: needed,
        earlierValue: null,
        recentValue: null,
        delta: null,
      };
    } else {
      speed = {
        status: 'insufficient',
        headline: 'Not enough data',
        detail: `Finish ${MIN_SESSIONS_FOR_TREND} matching timed sessions (${MIN_ATTEMPTS_PER_TREND_SESSION}+ sums each) to track speed.`,
        scopeLabel: null,
        sampleCount: 0,
        neededCount: MIN_SESSIONS_FOR_TREND,
        earlierValue: null,
        recentValue: null,
        delta: null,
      };
    }
  }

  // 3. Strongest vs needs-practice operation (requires >= 10 attempts per compared op)
  const playableOps: PlayableOperation[] = ['addition', 'subtraction', 'multiplication', 'division', 'percentages'];
  const qualifiedOps: OperationSummaryItem[] = [];
  const unqualifiedOps: Array<{ id: PlayableOperation; label: string; attempted: number }> = [];

  for (const op of playableOps) {
    const stat = profile.topicStats[op];
    const attempted = stat?.attempted ?? 0;
    const correct = Math.min(attempted, Math.max(0, stat?.correct ?? 0));
    if (attempted >= MIN_ATTEMPTS_FOR_OP_COMPARISON) {
      qualifiedOps.push({
        id: op,
        label: FULL_OP_LABELS[op],
        accuracyPct: Math.round((correct / attempted) * 100),
        attempted,
      });
    } else {
      unqualifiedOps.push({
        id: op,
        label: FULL_OP_LABELS[op],
        attempted,
      });
    }
  }

  let operations: OperationBalanceFeedback;
  if (qualifiedOps.length >= 2) {
    const ranked = [...qualifiedOps].sort(
      (a, b) => b.accuracyPct - a.accuracyPct || b.attempted - a.attempted
    );
    const strongest = ranked[0];
    const weakest = ranked[ranked.length - 1];
    const gap = strongest.accuracyPct - weakest.accuracyPct;

    if (gap >= 5) {
      operations = {
        status: 'compared',
        headline: `Strongest: ${strongest.label} (${strongest.accuracyPct}%)`,
        detail: `Practice next: ${weakest.label} (${weakest.accuracyPct}% across ${weakest.attempted} sums).`,
        strongest,
        needsPractice: weakest,
        qualifiedCount: qualifiedOps.length,
      };
    } else {
      const names = ranked.map((o) => o.label).join(' & ');
      operations = {
        status: 'balanced',
        headline: 'Well balanced',
        detail:
          ranked.length === 4
            ? `All four operations are within ${gap}% accuracy (${weakest.accuracyPct}%–${strongest.accuracyPct}%).`
            : ranked.length === 3
            ? `All three played operations are within ${gap}% accuracy (${weakest.accuracyPct}%–${strongest.accuracyPct}%).`
            : `${names} are within ${gap}% accuracy (${weakest.accuracyPct}%–${strongest.accuracyPct}%).`,
        strongest: null,
        needsPractice: null,
        qualifiedCount: qualifiedOps.length,
      };
    }
  } else if (qualifiedOps.length === 1) {
    const only = qualifiedOps[0];
    const nextCandidate = [...unqualifiedOps].sort((a, b) => b.attempted - a.attempted)[0];
    const remaining = nextCandidate
      ? MIN_ATTEMPTS_FOR_OP_COMPARISON - nextCandidate.attempted
      : MIN_ATTEMPTS_FOR_OP_COMPARISON;
    operations = {
      status: 'single',
      headline: `${only.label}: ${only.accuracyPct}%`,
      detail: nextCandidate
        ? `Solve ${remaining} more ${nextCandidate.label} ${plural(remaining, 'sum')} to compare operations.`
        : `Solve ${MIN_ATTEMPTS_FOR_OP_COMPARISON}+ sums in a second operation to compare.`,
      strongest: null,
      needsPractice: null,
      qualifiedCount: 1,
    };
  } else {
    operations = {
      status: 'insufficient',
      headline: 'Not enough data',
      detail: `Solve ${MIN_ATTEMPTS_FOR_OP_COMPARISON}+ sums in at least two operations to compare strengths.`,
      strongest: null,
      needsPractice: null,
      qualifiedCount: 0,
    };
  }

  // 4. Practice habit consistency (rolling 7-day & 14-day meaningful practice days)
  const todayKey = getTodayKey(referenceDate);
  let activeDaysLast7 = 0;
  let activeDaysLast14 = 0;

  for (let offset = 0; offset < 14; offset++) {
    const key = addDaysToKey(todayKey, -offset);
    const summary = profile.dailyActivity[key];
    const hasDaily = Boolean(profile.dailyCompletions[key]);
    if (isMeaningfulPracticeDay(summary, hasDaily)) {
      activeDaysLast14 += 1;
      if (offset < 7) activeDaysLast7 += 1;
    }
  }

  const allActiveSet = new Set<string>();
  for (const [key, summary] of Object.entries(profile.dailyActivity)) {
    if (isMeaningfulPracticeDay(summary, false)) {
      allActiveSet.add(key);
    }
  }
  for (const key of Object.keys(profile.dailyCompletions)) {
    allActiveSet.add(key);
  }
  const totalActiveDays = allActiveSet.size;

  let habit: HabitFeedback;
  if (totalActiveDays === 0) {
    habit = {
      status: 'insufficient',
      headline: 'Not enough data',
      detail: 'Practise on 3 separate days (3+ sums each) to measure consistency.',
      activeDaysLast7,
      activeDaysLast14,
      totalActiveDays,
    };
  } else if (activeDaysLast7 >= 5 || (activeDaysLast14 >= 10 && activeDaysLast7 >= 4)) {
    habit = {
      status: 'consistent',
      headline: 'Consistent habit',
      detail: `Practised on ${activeDaysLast7} of the last 7 days (${activeDaysLast14} of 14).`,
      activeDaysLast7,
      activeDaysLast14,
      totalActiveDays,
    };
  } else if (activeDaysLast7 >= 3 || activeDaysLast14 >= 5) {
    habit = {
      status: 'building',
      headline: 'Building consistency',
      detail: `${activeDaysLast7} of the last 7 days — reach 5 days in a week for a steady habit.`,
      activeDaysLast7,
      activeDaysLast14,
      totalActiveDays,
    };
  } else {
    const returning = activeDaysLast7 === 0 && totalActiveDays >= 3;
    habit = {
      status: 'early',
      headline: returning ? 'Ready to restart' : 'Getting started',
      detail: returning
        ? `0 of the last 7 days (${totalActiveDays} active ${plural(totalActiveDays, 'day')} overall) — aim for 3+ days this week.`
        : `${activeDaysLast7} of the last 7 days — aim for 3+ active days in a week.`,
      activeDaysLast7,
      activeDaysLast14,
      totalActiveDays,
    };
  }

  return { accuracy, speed, operations, habit };
}

function toSessionSnapshot(s: SessionRecord): RecentSessionSnapshot {
  const accuracyPct =
    s.attempted > 0 ? Math.round((s.correct / s.attempted) * 100) : 0;
  const diffLabel = SHORT_DIFF_LABELS[s.difficulty] ?? 'Easy';
  const topicLabel =
    s.mode === 'daily5'
      ? 'Mixed'
      : s.topic === 'addition'
      ? 'Add'
      : s.topic === 'subtraction'
      ? 'Subtract'
      : s.topic === 'multiplication'
      ? 'Multiply'
      : s.topic === 'division'
      ? 'Divide'
      : s.topic === 'percentages'
      ? 'Percent'
      : 'Mixed';
  return {
    id: s.id,
    date: s.date,
    mode: s.mode,
    modeLabel: MODE_LABELS[s.mode] ?? 'Practice',
    scopeLabel: `${topicLabel} · ${diffLabel}`,
    correct: s.correct,
    attempted: s.attempted,
    accuracyPct,
    avgTimeSec: s.avgTimeSec,
  };
}

/**
 * Computes compact, strictly factual recent performance metrics for the Home
 * screen using only persisted sessions and race records. Never fabricates
 * history or compares unrelated session types.
 */
export function computeRecentPerformanceSummary(
  profile: PlayerProfile,
  referenceDate = new Date()
): RecentPerformanceSummary {
  const withAttempts = profile.sessions
    .map((session, idx) => ({ session, idx }))
    .filter(({ session }) => session.attempted > 0)
    .sort((a, b) => b.session.timestamp - a.session.timestamp || b.idx - a.idx)
    .map(({ session }) => session);

  const independentSessions = withAttempts.filter((s) => s.mode !== 'learn');
  const mostRecent =
    independentSessions.length > 0 ? toSessionSnapshot(independentSessions[0]) : null;

  const recentWindow = independentSessions.slice(0, 5);
  let recentAccuracyPct: number | null = null;
  if (recentWindow.length > 0) {
    let sumCorrect = 0;
    let sumAttempted = 0;
    for (const s of recentWindow) {
      sumCorrect += s.correct;
      sumAttempted += s.attempted;
    }
    recentAccuracyPct =
      sumAttempted > 0 ? Math.round((sumCorrect / sumAttempted) * 100) : null;
  }

  let bestRace: RecentPerformanceSummary['bestRace'] = null;
  const ops: PlayableOperation[] = ['multiplication', 'addition', 'subtraction', 'division', 'percentages'];
  const diffs: Difficulty[] = [0, 1, 2];
  for (const op of ops) {
    for (const d of diffs) {
      const rec = profile.operationDifficultyStats[op]?.[d]?.bestRace;
      if (rec && rec.bestScore > 0 && (!bestRace || rec.bestScore > bestRace.score)) {
        bestRace = {
          score: rec.bestScore,
          opLabel: SHORT_OP_LABELS[op],
          diffLabel: SHORT_DIFF_LABELS[d],
        };
      }
    }
  }

  const feedback = computeProgressFeedback(profile, referenceDate);

  // Mirror the like-for-like accuracy comparison so callers never receive cross-mode swings
  let improvement: RecentPerformanceImprovement;
  if (feedback.accuracy.status === 'insufficient') {
    improvement = {
      status: 'insufficient',
      deltaPct: null,
      detail: feedback.accuracy.detail,
    };
  } else if (feedback.accuracy.status === 'improving') {
    improvement = {
      status: 'up',
      deltaPct: feedback.accuracy.delta,
      detail: feedback.accuracy.detail,
    };
  } else if (feedback.accuracy.status === 'dipping') {
    improvement = {
      status: 'down',
      deltaPct: feedback.accuracy.delta,
      detail: feedback.accuracy.detail,
    };
  } else {
    improvement = {
      status: 'same',
      deltaPct: feedback.accuracy.delta ?? 0,
      detail: feedback.accuracy.detail,
    };
  }

  const recentActivity = withAttempts.slice(0, 4).map(toSessionSnapshot);

  return {
    hasAnyData: Boolean(
      mostRecent ||
        bestRace ||
        recentActivity.length > 0 ||
        feedback.operations.qualifiedCount > 0 ||
        feedback.habit.totalActiveDays > 0
    ),
    mostRecent,
    recentAccuracyPct,
    recentSessionCount: recentWindow.length,
    bestRace,
    improvement,
    feedback,
    recentActivity,
  };
}


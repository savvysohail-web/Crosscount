import {
  PlayableOperation,
  PlayerProfile,
  SessionRecord,
  WeeklyBadgeId,
  WeeklyBadgeRecord,
} from '../types/game';
import {
  MIN_ATTEMPTS_FOR_MASTERY,
  MIN_ATTEMPTS_PER_TREND_SESSION,
  MIN_SESSIONS_FOR_TREND,
  formatBucketScopeLabel,
  getComparableBucketKey,
} from './analytics';
import { DAILY_FIVE_COUNT, generateDailyFiveSet } from './dailyFive';
import {
  addDaysToKey,
  getWeekDateKeys,
  isMeaningfulPracticeDay,
  parseDateKey,
} from './progression';

export const MAX_WEEKLY_BADGE_SUMMARY_LENGTH = 160;

export const WEEKLY_BADGE_THRESHOLDS = {
  accuracyBuilderMinAttempts: 20,
  accuracyBuilderMinPct: 80,
  operationMinAttempts: MIN_ATTEMPTS_FOR_MASTERY, // 10
  operationMinPct: 75,
  consistencyMinDays: 3,
  speedMinSessionsTotal: MIN_SESSIONS_FOR_TREND, // 4
  speedMinSessionsThisWeek: 2,
  speedMinAttemptsPerSession: MIN_ATTEMPTS_PER_TREND_SESSION, // 3
  speedMinFasterSec: 0.3,
  allRounderMinPerOp: 5,
} as const;

export interface WeeklyBadgeDef {
  id: WeeklyBadgeId;
  title: string;
  shortTitle: string;
  criterion: string;
}

export const WEEKLY_BADGE_DEFINITIONS: ReadonlyArray<WeeklyBadgeDef> = [
  {
    id: 'accuracy-builder',
    title: 'Accuracy Builder',
    shortTitle: 'Accuracy',
    criterion: `Solve ${WEEKLY_BADGE_THRESHOLDS.accuracyBuilderMinAttempts}+ sums with ${WEEKLY_BADGE_THRESHOLDS.accuracyBuilderMinPct}%+ accuracy in completed sessions this week.`,
  },
  {
    id: 'addition-progress',
    title: 'Addition Progress',
    shortTitle: 'Add',
    criterion: `Solve ${WEEKLY_BADGE_THRESHOLDS.operationMinAttempts}+ addition sums with ${WEEKLY_BADGE_THRESHOLDS.operationMinPct}%+ accuracy this week.`,
  },
  {
    id: 'subtraction-progress',
    title: 'Subtraction Progress',
    shortTitle: 'Subtract',
    criterion: `Solve ${WEEKLY_BADGE_THRESHOLDS.operationMinAttempts}+ subtraction sums with ${WEEKLY_BADGE_THRESHOLDS.operationMinPct}%+ accuracy this week.`,
  },
  {
    id: 'multiplication-progress',
    title: 'Multiplication Progress',
    shortTitle: 'Multiply',
    criterion: `Solve ${WEEKLY_BADGE_THRESHOLDS.operationMinAttempts}+ multiplication sums with ${WEEKLY_BADGE_THRESHOLDS.operationMinPct}%+ accuracy this week.`,
  },
  {
    id: 'division-progress',
    title: 'Division Progress',
    shortTitle: 'Divide',
    criterion: `Solve ${WEEKLY_BADGE_THRESHOLDS.operationMinAttempts}+ division sums with ${WEEKLY_BADGE_THRESHOLDS.operationMinPct}%+ accuracy this week.`,
  },
  {
    id: 'percentages-progress',
    title: 'Percentages Progress',
    shortTitle: 'Percent',
    criterion: `Solve ${WEEKLY_BADGE_THRESHOLDS.operationMinAttempts}+ percentage sums with ${WEEKLY_BADGE_THRESHOLDS.operationMinPct}%+ accuracy this week.`,
  },
  {
    id: 'consistency',
    title: 'Steady Week',
    shortTitle: 'Steady',
    criterion: `Practise on ${WEEKLY_BADGE_THRESHOLDS.consistencyMinDays} or more different days this Monday–Sunday week.`,
  },
  {
    id: 'speed-improvement',
    title: 'Speed Improvement',
    shortTitle: 'Speed',
    criterion: `Average ${WEEKLY_BADGE_THRESHOLDS.speedMinFasterSec}s+ faster across ${WEEKLY_BADGE_THRESHOLDS.speedMinSessionsTotal}+ matching timed sessions (${WEEKLY_BADGE_THRESHOLDS.speedMinSessionsThisWeek}+ this week).`,
  },
  {
    id: 'all-rounder',
    title: 'All-Rounder',
    shortTitle: 'All-Round',
    criterion: `Solve ${WEEKLY_BADGE_THRESHOLDS.allRounderMinPerOp}+ addition, ${WEEKLY_BADGE_THRESHOLDS.allRounderMinPerOp}+ subtraction, and ${WEEKLY_BADGE_THRESHOLDS.allRounderMinPerOp}+ multiplication sums this week.`,
  },
];

export const VALID_WEEKLY_BADGE_IDS = new Set<string>(
  WEEKLY_BADGE_DEFINITIONS.map((d) => d.id)
);

const BADGE_DEF_MAP = new Map<WeeklyBadgeId, WeeklyBadgeDef>(
  WEEKLY_BADGE_DEFINITIONS.map((d) => [d.id, d])
);

const BADGE_ORDER_MAP = new Map<WeeklyBadgeId, number>(
  WEEKLY_BADGE_DEFINITIONS.map((d, idx) => [d.id, idx])
);

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function getWeeklyBadgeDef(id: WeeklyBadgeId): WeeklyBadgeDef | undefined {
  return BADGE_DEF_MAP.get(id);
}

/**
 * Returns true strictly when `dateKey` is a valid local YYYY-MM-DD Monday.
 */
export function isMondayDateKey(dateKey: string): boolean {
  const dt = parseDateKey(dateKey);
  return dt !== null && dt.getDay() === 1;
}

/**
 * Returns the canonical local Monday YYYY-MM-DD week key for the Monday–Sunday
 * calendar week containing `referenceDate`.
 */
export function getWeekKey(referenceDate = new Date()): string {
  return getWeekDateKeys(referenceDate)[0].dateKey;
}

export function buildWeeklyBadgeStorageKey(
  weekKey: string,
  badgeId: WeeklyBadgeId
): string {
  return `${weekKey}:${badgeId}`;
}

export function parseWeeklyBadgeStorageKey(
  storageKey: string
): { weekKey: string; badgeId: WeeklyBadgeId } | null {
  const sepIdx = storageKey.indexOf(':');
  if (sepIdx <= 0 || sepIdx !== storageKey.lastIndexOf(':')) return null;
  const weekKey = storageKey.slice(0, sepIdx);
  const badgeId = storageKey.slice(sepIdx + 1);
  if (!isMondayDateKey(weekKey) || !VALID_WEEKLY_BADGE_IDS.has(badgeId)) {
    return null;
  }
  return { weekKey, badgeId: badgeId as WeeklyBadgeId };
}

/**
 * Formats a Monday–Sunday week range from its canonical Monday `weekKey`,
 * e.g. "Dec 14 – Dec 20, 2026" or "Dec 28, 2026 – Jan 3, 2027".
 */
export function formatWeekRangeLabel(
  weekKey: string,
  options: { includeYear?: boolean; compact?: boolean } = {}
): string {
  const { includeYear = true, compact = false } = options;
  const start = parseDateKey(weekKey);
  if (!start) return weekKey;
  const endKey = addDaysToKey(weekKey, 6);
  const end = parseDateKey(endKey);
  if (!end) return weekKey;

  const sm = SHORT_MONTHS[start.getMonth()];
  const sd = start.getDate();
  const sy = start.getFullYear();
  const em = SHORT_MONTHS[end.getMonth()];
  const ed = end.getDate();
  const ey = end.getFullYear();

  if (sy !== ey) {
    return `${sm} ${sd}, ${sy} – ${em} ${ed}, ${ey}`;
  }
  if (sm === em && compact) {
    return includeYear ? `${sm} ${sd}–${ed}, ${sy}` : `${sm} ${sd}–${ed}`;
  }
  return includeYear ? `${sm} ${sd} – ${em} ${ed}, ${sy}` : `${sm} ${sd} – ${em} ${ed}`;
}

export interface WeeklyBadgeProgress {
  def: WeeklyBadgeDef;
  earned: boolean;
  eligible: boolean;
  earnedRecord: WeeklyBadgeRecord | null;
  progressPct: number; // 0..100
  progressLabel: string;
  earnedSummary: string;
}

export interface HistoricalWeekGroup {
  weekKey: string;
  rangeLabel: string;
  records: WeeklyBadgeRecord[];
}

export interface WeeklyMasterySnapshot {
  weekKey: string;
  weekEndKey: string;
  rangeLabel: string;
  compactRangeLabel: string;
  badges: WeeklyBadgeProgress[];
  earnedCount: number;
  totalCount: number;
  pastWeeks: HistoricalWeekGroup[];
  pastEarnedCount: number;
}

function plural(n: number, singular: string, pluralWord = `${singular}s`): string {
  return n === 1 ? singular : pluralWord;
}

function floorAccuracyPct(correct: number, attempted: number): number {
  if (attempted <= 0) return 0;
  return Math.floor((Math.max(0, Math.min(correct, attempted)) * 100) / attempted);
}

function resolveSessionOperation(s: SessionRecord): PlayableOperation | null {
  if (
    s.topic === 'addition' ||
    s.topic === 'subtraction' ||
    s.topic === 'multiplication' ||
    s.topic === 'division' ||
    s.topic === 'percentages'
  ) {
    return s.topic;
  }
  if (s.mode === 'daily' || s.mode === 'challenge') {
    return 'multiplication';
  }
  return null;
}

function computeAccuracyProgressPct(
  attempted: number,
  minAttempts: number,
  accPct: number,
  minPct: number,
  eligible: boolean
): number {
  if (eligible) return 100;
  if (attempted <= 0) return 0;
  if (attempted < minAttempts) {
    return Math.min(95, Math.round((attempted / minAttempts) * 100));
  }
  return Math.min(95, Math.round((accPct / minPct) * 100));
}

function evaluateSpeedBucket(bucket: SessionRecord[]): {
  earlierAvg: number;
  recentAvg: number;
  fasterBy: number;
  scopeLabel: string;
} {
  const split = Math.floor(bucket.length / 2);
  const earlier = bucket.slice(0, split);
  const recent = bucket.slice(split);
  const meanTime = (arr: SessionRecord[]) =>
    arr.reduce((sum, s) => sum + (s.avgTimeSec ?? 0), 0) / arr.length;
  const earlierAvg = Number(meanTime(earlier).toFixed(2));
  const recentAvg = Number(meanTime(recent).toFixed(2));
  const fasterBy = Number((earlierAvg - recentAvg).toFixed(2));
  return {
    earlierAvg,
    recentAvg,
    fasterBy,
    scopeLabel: formatBucketScopeLabel(bucket[0]),
  };
}

/**
 * Computes current Monday–Sunday week mastery progress and historical earned
 * weekly badges strictly from persisted `PlayerProfile` records.
 */
export function computeWeeklyMastery(
  profile: PlayerProfile,
  referenceDate = new Date()
): WeeklyMasterySnapshot {
  const weekDays = getWeekDateKeys(referenceDate);
  const weekKey = weekDays[0].dateKey;
  const weekEndKey = weekDays[6].dateKey;
  const weekDateSet = new Set(weekDays.map((d) => d.dateKey));
  const savedBadges = profile.weeklyBadges ?? {};
  const dailyFiveCompletions = profile.dailyFiveCompletions ?? {};

  // Deduplicate retained sessions by id (and Daily 5 by date) and track days
  // whose only retained record is an abandoned session.
  const seenIds = new Set<string>();
  const qualifyingSessions: SessionRecord[] = [];
  const countedDailyFiveDates = new Set<string>();
  const daysWithCompletedSession = new Set<string>();
  const daysWithAbortedSession = new Set<string>();
  const daysWithLearnOnly = new Set<string>();

  for (const s of profile.sessions ?? []) {
    if (!s || typeof s.id !== 'string' || s.id.length === 0) continue;
    if (seenIds.has(s.id)) continue;
    seenIds.add(s.id);
    if (s.attempted <= 0) continue;

    if (s.abortedEarly === true) {
      daysWithAbortedSession.add(s.date);
      continue;
    }
    if (s.mode === 'learn') {
      daysWithLearnOnly.add(s.date);
      continue;
    }
    if (s.mode === 'daily5') {
      if (s.attempted < DAILY_FIVE_COUNT) {
        daysWithAbortedSession.add(s.date);
        continue;
      }
      if (countedDailyFiveDates.has(s.date)) {
        continue;
      }
      countedDailyFiveDates.add(s.date);
    }

    daysWithCompletedSession.add(s.date);
    qualifyingSessions.push(s);
  }

  // Current-week overall and per-operation totals
  let weekAttempted = 0;
  let weekCorrect = 0;
  const opCounts: Record<PlayableOperation, { attempted: number; correct: number }> = {
    addition: { attempted: 0, correct: 0 },
    subtraction: { attempted: 0, correct: 0 },
    multiplication: { attempted: 0, correct: 0 },
    division: { attempted: 0, correct: 0 },
    percentages: { attempted: 0, correct: 0 },
  };

  for (const s of qualifyingSessions) {
    if (!weekDateSet.has(s.date)) continue;
    weekAttempted += s.attempted;
    weekCorrect += Math.min(s.attempted, s.correct);

    if (s.mode === 'daily5') {
      const comp = dailyFiveCompletions[s.date];
      if (comp && Array.isArray(comp.results) && comp.results.length === DAILY_FIVE_COUNT) {
        const questions = generateDailyFiveSet(
          comp.date,
          comp.difficulty,
          comp.version ?? 1
        );
        for (let i = 0; i < DAILY_FIVE_COUNT; i++) {
          const q = questions[i];
          if (!q) continue;
          opCounts[q.operation].attempted += 1;
          if (comp.results[i]) {
            opCounts[q.operation].correct += 1;
          }
        }
      }
    } else {
      const op = resolveSessionOperation(s);
      if (op) {
        opCounts[op].attempted += s.attempted;
        opCounts[op].correct += Math.min(s.attempted, s.correct);
      }
    }
  }

  // Consistency: distinct meaningful practice days in current Mon–Sun week
  let activeDays = 0;
  for (const day of weekDays) {
    const dk = day.dateKey;
    const hasDailyDone = Boolean(
      profile.dailyCompletions?.[dk] || dailyFiveCompletions[dk]
    );
    const hasCompletedNonLearn = daysWithCompletedSession.has(dk) || hasDailyDone;
    // Do not count a day whose only retained sessions were abandoned.
    if (
      !hasCompletedNonLearn &&
      daysWithAbortedSession.has(dk) &&
      !daysWithLearnOnly.has(dk)
    ) {
      continue;
    }
    if (isMeaningfulPracticeDay(profile.dailyActivity?.[dk], hasDailyDone)) {
      activeDays += 1;
    }
  }

  // Speed improvement: strictly like-for-like single-operation timed sessions
  // (same mode, operation, difficulty), excluding Learn, Daily 5 (rotating mix),
  // aborted sessions, and sessions dated after the current week.
  const timedSessions = qualifyingSessions
    .map((s, idx) => ({ s, idx }))
    .filter(
      ({ s }) =>
        s.mode !== 'daily5' &&
        s.date <= weekEndKey &&
        s.attempted >= WEEKLY_BADGE_THRESHOLDS.speedMinAttemptsPerSession &&
        typeof s.avgTimeSec === 'number' &&
        Number.isFinite(s.avgTimeSec) &&
        s.avgTimeSec > 0
    )
    .sort((a, b) => {
      if (a.s.timestamp !== b.s.timestamp) return a.s.timestamp - b.s.timestamp;
      if (a.s.date !== b.s.date) return a.s.date.localeCompare(b.s.date);
      return a.idx - b.idx;
    });

  const speedBuckets = new Map<string, SessionRecord[]>();
  for (const { s } of timedSessions) {
    const key = getComparableBucketKey(s);
    if (!key) continue;
    const list = speedBuckets.get(key);
    if (list) list.push(s);
    else speedBuckets.set(key, [s]);
  }

  let winningSpeed: {
    evalRes: ReturnType<typeof evaluateSpeedBucket>;
    latestTs: number;
  } | null = null;
  let closestSpeed: {
    bucket: SessionRecord[];
    thisWeekCount: number;
    latestTs: number;
  } | null = null;

  for (const bucket of speedBuckets.values()) {
    const thisWeekCount = bucket.filter((s) => weekDateSet.has(s.date)).length;
    if (thisWeekCount === 0) continue;
    const latestTs = bucket[bucket.length - 1]?.timestamp ?? 0;

    if (
      !closestSpeed ||
      thisWeekCount > closestSpeed.thisWeekCount ||
      (thisWeekCount === closestSpeed.thisWeekCount &&
        bucket.length > closestSpeed.bucket.length) ||
      (thisWeekCount === closestSpeed.thisWeekCount &&
        bucket.length === closestSpeed.bucket.length &&
        latestTs > closestSpeed.latestTs)
    ) {
      closestSpeed = { bucket, thisWeekCount, latestTs };
    }

    if (
      bucket.length >= WEEKLY_BADGE_THRESHOLDS.speedMinSessionsTotal &&
      thisWeekCount >= WEEKLY_BADGE_THRESHOLDS.speedMinSessionsThisWeek
    ) {
      const evalRes = evaluateSpeedBucket(bucket);
      if (evalRes.fasterBy >= WEEKLY_BADGE_THRESHOLDS.speedMinFasterSec) {
        if (
          !winningSpeed ||
          latestTs > winningSpeed.latestTs ||
          (latestTs === winningSpeed.latestTs &&
            evalRes.fasterBy > winningSpeed.evalRes.fasterBy)
        ) {
          winningSpeed = { evalRes, latestTs };
        }
      }
    }
  }

  const makeEntry = (
    id: WeeklyBadgeId,
    eligible: boolean,
    progressPct: number,
    progressLabel: string,
    earnedSummary: string
  ): WeeklyBadgeProgress => {
    const def = BADGE_DEF_MAP.get(id)!;
    const storageKey = buildWeeklyBadgeStorageKey(weekKey, id);
    const earnedRecord = savedBadges[storageKey] ?? null;
    const earned = earnedRecord !== null;
    return {
      def,
      earned,
      eligible,
      earnedRecord,
      progressPct: earned ? 100 : Math.max(0, Math.min(100, progressPct)),
      progressLabel,
      earnedSummary: earnedRecord?.summary || earnedSummary,
    };
  };

  // 1. Accuracy Builder
  const weekAcc = floorAccuracyPct(weekCorrect, weekAttempted);
  const accEligible =
    weekAttempted >= WEEKLY_BADGE_THRESHOLDS.accuracyBuilderMinAttempts &&
    weekAcc >= WEEKLY_BADGE_THRESHOLDS.accuracyBuilderMinPct;
  const accProgressLabel =
    weekAttempted === 0
      ? `0/${WEEKLY_BADGE_THRESHOLDS.accuracyBuilderMinAttempts} sums`
      : weekAttempted < WEEKLY_BADGE_THRESHOLDS.accuracyBuilderMinAttempts
      ? `${weekAttempted}/${WEEKLY_BADGE_THRESHOLDS.accuracyBuilderMinAttempts} sums · ${weekAcc}%`
      : `${weekAcc}% across ${weekAttempted} sums (need ${WEEKLY_BADGE_THRESHOLDS.accuracyBuilderMinPct}%+)`;

  // 2–5. Operation Progress
  const buildOpBadge = (
    id:
      | 'addition-progress'
      | 'subtraction-progress'
      | 'multiplication-progress'
      | 'division-progress'
      | 'percentages-progress',
    op: PlayableOperation,
    label: string
  ): WeeklyBadgeProgress => {
    const { attempted, correct } = opCounts[op];
    const acc = floorAccuracyPct(correct, attempted);
    const eligible =
      attempted >= WEEKLY_BADGE_THRESHOLDS.operationMinAttempts &&
      acc >= WEEKLY_BADGE_THRESHOLDS.operationMinPct;
    const progressLabel =
      attempted === 0
        ? `0/${WEEKLY_BADGE_THRESHOLDS.operationMinAttempts} sums`
        : attempted < WEEKLY_BADGE_THRESHOLDS.operationMinAttempts
        ? `${attempted}/${WEEKLY_BADGE_THRESHOLDS.operationMinAttempts} sums · ${acc}%`
        : `${acc}% across ${attempted} sums (need ${WEEKLY_BADGE_THRESHOLDS.operationMinPct}%+)`;
    return makeEntry(
      id,
      eligible,
      computeAccuracyProgressPct(
        attempted,
        WEEKLY_BADGE_THRESHOLDS.operationMinAttempts,
        acc,
        WEEKLY_BADGE_THRESHOLDS.operationMinPct,
        eligible
      ),
      progressLabel,
      `${acc}% accuracy across ${attempted} ${label} sums`
    );
  };

  // 5. Consistency
  const consistencyEligible = activeDays >= WEEKLY_BADGE_THRESHOLDS.consistencyMinDays;
  const consistencyPct = consistencyEligible
    ? 100
    : Math.round((activeDays / WEEKLY_BADGE_THRESHOLDS.consistencyMinDays) * 100);

  // 6. Speed Improvement
  let speedEligible = false;
  let speedPct = 0;
  let speedProgressLabel = `0/${WEEKLY_BADGE_THRESHOLDS.speedMinSessionsTotal} matching timed sessions`;
  let speedSummary = 'Faster average solve time in matching sessions';
  if (winningSpeed) {
    const { fasterBy, recentAvg, earlierAvg, scopeLabel } = winningSpeed.evalRes;
    speedEligible = true;
    speedPct = 100;
    speedProgressLabel = `${fasterBy.toFixed(1)}s faster · ${scopeLabel}`;
    speedSummary = `${recentAvg.toFixed(1)}s vs ${earlierAvg.toFixed(1)}s earlier (${scopeLabel})`;
  } else if (closestSpeed) {
    const { bucket, thisWeekCount } = closestSpeed;
    const scopeLabel = formatBucketScopeLabel(bucket[0]);
    if (
      bucket.length >= WEEKLY_BADGE_THRESHOLDS.speedMinSessionsTotal &&
      thisWeekCount >= WEEKLY_BADGE_THRESHOLDS.speedMinSessionsThisWeek
    ) {
      const ev = evaluateSpeedBucket(bucket);
      speedPct =
        ev.fasterBy > 0
          ? Math.min(
              95,
              Math.round((ev.fasterBy / WEEKLY_BADGE_THRESHOLDS.speedMinFasterSec) * 100)
            )
          : 50;
      speedProgressLabel =
        ev.fasterBy > 0
          ? `${ev.fasterBy.toFixed(1)}s faster (need ${WEEKLY_BADGE_THRESHOLDS.speedMinFasterSec}s+) · ${scopeLabel}`
          : `No faster yet · ${scopeLabel}`;
    } else {
      const needTotal = Math.max(
        0,
        WEEKLY_BADGE_THRESHOLDS.speedMinSessionsTotal - bucket.length
      );
      const needWeek = Math.max(
        0,
        WEEKLY_BADGE_THRESHOLDS.speedMinSessionsThisWeek - thisWeekCount
      );
      const need = Math.max(needTotal, needWeek);
      speedPct = Math.min(
        90,
        Math.round(
          (Math.min(bucket.length, WEEKLY_BADGE_THRESHOLDS.speedMinSessionsTotal) /
            WEEKLY_BADGE_THRESHOLDS.speedMinSessionsTotal) *
            100
        )
      );
      if (thisWeekCount < WEEKLY_BADGE_THRESHOLDS.speedMinSessionsThisWeek) {
        speedPct = Math.min(speedPct, 75);
      }
      speedProgressLabel = `${need} more ${scopeLabel} ${plural(need, 'session')}`;
    }
  }

  // 7. All-Rounder (original meaning preserved: 5+ in each of +, −, ×)
  const arTarget = WEEKLY_BADGE_THRESHOLDS.allRounderMinPerOp;
  const addC = opCounts.addition.attempted;
  const subC = opCounts.subtraction.attempted;
  const mulC = opCounts.multiplication.attempted;
  const arEligible = addC >= arTarget && subC >= arTarget && mulC >= arTarget;
  const arCapped =
    Math.min(addC, arTarget) +
    Math.min(subC, arTarget) +
    Math.min(mulC, arTarget);
  const arPct = arEligible ? 100 : Math.round((arCapped / (arTarget * 3)) * 100);

  const badges: WeeklyBadgeProgress[] = [
    makeEntry(
      'accuracy-builder',
      accEligible,
      computeAccuracyProgressPct(
        weekAttempted,
        WEEKLY_BADGE_THRESHOLDS.accuracyBuilderMinAttempts,
        weekAcc,
        WEEKLY_BADGE_THRESHOLDS.accuracyBuilderMinPct,
        accEligible
      ),
      accProgressLabel,
      `${weekAcc}% accuracy across ${weekAttempted} sums`
    ),
    buildOpBadge('addition-progress', 'addition', 'addition'),
    buildOpBadge('subtraction-progress', 'subtraction', 'subtraction'),
    buildOpBadge('multiplication-progress', 'multiplication', 'multiplication'),
    buildOpBadge('division-progress', 'division', 'division'),
    buildOpBadge('percentages-progress', 'percentages', 'percentage'),
    makeEntry(
      'consistency',
      consistencyEligible,
      consistencyPct,
      `${activeDays}/${WEEKLY_BADGE_THRESHOLDS.consistencyMinDays} active ${plural(activeDays, 'day')}`,
      `Practised on ${activeDays} ${plural(activeDays, 'day')} this week`
    ),
    makeEntry(
      'speed-improvement',
      speedEligible,
      speedPct,
      speedProgressLabel,
      speedSummary
    ),
    makeEntry(
      'all-rounder',
      arEligible,
      arPct,
      `+${Math.min(addC, arTarget)}/${arTarget} · −${Math.min(subC, arTarget)}/${arTarget} · ×${Math.min(mulC, arTarget)}/${arTarget}`,
      `Practised all 3 core operations (${addC} +, ${subC} −, ${mulC} ×)`
    ),
  ];

  // Build permanent historical archive (all saved weeks other than current week)
  const historyMap = new Map<string, WeeklyBadgeRecord[]>();
  let pastEarnedCount = 0;
  for (const record of Object.values(savedBadges)) {
    if (!record || record.weekKey === weekKey) continue;
    pastEarnedCount += 1;
    const list = historyMap.get(record.weekKey);
    if (list) list.push(record);
    else historyMap.set(record.weekKey, [record]);
  }

  const pastWeeks: HistoricalWeekGroup[] = Array.from(historyMap.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([wk, records]) => ({
      weekKey: wk,
      rangeLabel: formatWeekRangeLabel(wk, { includeYear: true, compact: false }),
      records: [...records].sort(
        (a, b) =>
          (BADGE_ORDER_MAP.get(a.badgeId) ?? 99) -
          (BADGE_ORDER_MAP.get(b.badgeId) ?? 99)
      ),
    }));

  const earnedCount = badges.filter((b) => b.earned).length;

  return {
    weekKey,
    weekEndKey,
    rangeLabel: formatWeekRangeLabel(weekKey, { includeYear: true, compact: false }),
    compactRangeLabel: formatWeekRangeLabel(weekKey, {
      includeYear: false,
      compact: true,
    }),
    badges,
    earnedCount,
    totalCount: badges.length,
    pastWeeks,
    pastEarnedCount,
  };
}

/**
 * Purely evaluates and records any newly earned weekly mastery badges for the
 * current Monday–Sunday week. Grants 0 XP, never removes existing records, and
 * saves each (weekKey, badgeId) at most once.
 */
export function awardEarnedWeeklyBadges(
  profile: PlayerProfile,
  referenceDate = new Date(),
  nowMs = Date.now()
): { nextProfile: PlayerProfile; newlyEarned: WeeklyBadgeRecord[] } {
  const snapshot = computeWeeklyMastery(profile, referenceDate);
  const existing = profile.weeklyBadges ?? {};
  const newlyEarned: WeeklyBadgeRecord[] = [];
  let nextWeeklyBadges: Record<string, WeeklyBadgeRecord> | null = null;

  for (const item of snapshot.badges) {
    if (!item.eligible) continue;
    const storageKey = buildWeeklyBadgeStorageKey(snapshot.weekKey, item.def.id);
    if (existing[storageKey]) continue;
    if (!nextWeeklyBadges) {
      nextWeeklyBadges = { ...existing };
    }
    const record: WeeklyBadgeRecord = {
      badgeId: item.def.id,
      weekKey: snapshot.weekKey,
      earnedAt: Number.isFinite(nowMs) && nowMs >= 0 ? Math.floor(nowMs) : 0,
      summary: item.earnedSummary.slice(0, MAX_WEEKLY_BADGE_SUMMARY_LENGTH),
    };
    nextWeeklyBadges[storageKey] = record;
    newlyEarned.push(record);
  }

  if (!nextWeeklyBadges || newlyEarned.length === 0) {
    return { nextProfile: profile, newlyEarned: [] };
  }

  return {
    nextProfile: {
      ...profile,
      weeklyBadges: nextWeeklyBadges,
    },
    newlyEarned,
  };
}

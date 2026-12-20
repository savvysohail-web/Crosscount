import {
  CrestId,
  DailyActivitySummary,
  DailyCompletion,
  DailyFiveCompletion,
  DailyQuest,
  Difficulty,
  DifficultyStats,
  LearningGoals,
  MistakeRecord,
  PadStyleId,
  PlayableOperation,
  PlayerProfile,
  RevisionStats,
  RevisionStatus,
  SessionRecord,
  TechniqueProgress,
  ThemeId,
  TopicId,
  TopicStats,
  WeeklyBadgeRecord,
} from '../types/game';
import { DEFAULT_AVATAR_ID } from './avatars';
import {
  DEFAULT_UNLOCKED_HUMAN_AVATARS,
  evaluateHumanAvatarUnlocks,
  isAnyValidAvatarId,
  sanitizeAvatarMastery,
  sanitizeAvatarStats,
  sanitizeUnlockedAvatars,
} from './humanAvatars';
import { buildMistakeId, trimMistakesSafely } from './mistakes';
import {
  DEFAULT_AVATAR_FRAME_ID,
  DEFAULT_UNLOCKED_PADS,
  DEFAULT_UNLOCKED_THEMES,
  VALID_AVATAR_FRAMES,
  evaluateCosmeticUnlocks,
  generateDailyQuests,
  getTodayKey,
  getYesterdayKey,
  isValidAvatarFrameId,
  parseDateKey,
} from './progression';
import {
  MAX_WEEKLY_BADGE_SUMMARY_LENGTH,
  parseWeeklyBadgeStorageKey,
} from './weeklyBadges';

export const MAX_DISPLAY_NAME_LENGTH = 24;

export function normalizeDisplayName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_DISPLAY_NAME_LENGTH);
}

export const STORAGE_KEY = 'crosscount-profile-v2';
const LEGACY_KEYS = ['cc-level', 'cc-best0', 'cc-best1', 'cc-best2'];

export const VALID_DIFFICULTIES: Difficulty[] = [0, 1, 2];
export const VALID_THEMES: ThemeId[] = [
  'studio',
  'midnight',
  'emerald-paper',
  'obsidian-gold',
  'high-contrast',
  'sunset',
  'aurora',
];
export const VALID_PADS: PadStyleId[] = [
  'classic',
  'tactile',
  'minimal',
  'blueprint',
  'neon',
  'glass',
  'arcade',
];
export const VALID_CRESTS: CrestId[] = ['initiate', 'compass', 'velocity', 'crown'];
export { DEFAULT_AVATAR_FRAME_ID, VALID_AVATAR_FRAMES };

const nonNegInt = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : fallback;

const nonNegNum = (v: unknown, fallback = 0): number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : fallback;

const clamp01 = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v)
    ? Math.min(1, Math.max(0, v))
    : fallback;

function sanitizeDifficulty(v: unknown, fallback: Difficulty = 0): Difficulty {
  return VALID_DIFFICULTIES.includes(v as Difficulty) ? (v as Difficulty) : fallback;
}

function sanitizeDiffStats(
  raw: unknown,
  fallback: DifficultyStats
): DifficultyStats {
  if (!raw || typeof raw !== 'object') return fallback;
  const r = raw as Record<string, unknown>;
  const br = r.bestRace as Record<string, unknown> | null | undefined;
  const bestRace =
    br &&
    typeof br === 'object' &&
    typeof br.bestScore === 'number' &&
    Number.isFinite(br.bestScore) &&
    br.bestScore >= 0
      ? {
          bestScore: Math.floor(br.bestScore),
          bestAccuracy: Math.min(100, Math.max(0, nonNegInt(br.bestAccuracy, 100))),
          achievedAt:
            typeof br.achievedAt === 'string' && parseDateKey(br.achievedAt)
              ? br.achievedAt
              : getTodayKey(),
        }
      : fallback.bestRace;

  const attempted = nonNegInt(r.attempted, fallback.attempted);
  const correct = Math.min(attempted, nonNegInt(r.correct, fallback.correct));

  return {
    attempted,
    correct,
    totalTimeSec: nonNegNum(r.totalTimeSec, fallback.totalTimeSec),
    fastestTimeSec:
      typeof r.fastestTimeSec === 'number' &&
      Number.isFinite(r.fastestTimeSec) &&
      r.fastestTimeSec > 0
        ? r.fastestTimeSec
        : fallback.fastestTimeSec,
    bestRace,
  };
}

export const PLAYABLE_OPERATIONS: PlayableOperation[] = [
  'multiplication',
  'addition',
  'subtraction',
  'division',
  'percentages',
];

function sanitizePlayableOperation(
  v: unknown,
  fallback: PlayableOperation = 'multiplication'
): PlayableOperation {
  return PLAYABLE_OPERATIONS.includes(v as PlayableOperation)
    ? (v as PlayableOperation)
    : fallback;
}

export function createEmptyLearnLessonsByOperation(): Record<PlayableOperation, number> {
  return {
    multiplication: 0,
    addition: 0,
    subtraction: 0,
    division: 0,
    percentages: 0,
  };
}

function sanitizeLearnLessonsByOperation(
  raw: unknown,
  legacyTotal: number,
  topicStats: Record<TopicId, TopicStats>,
  opDiffStats: Record<PlayableOperation, Record<Difficulty, DifficultyStats>>,
  techniqueProgress: Record<string, TechniqueProgress>,
  sessions: SessionRecord[]
): Record<PlayableOperation, number> {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const r = raw as Record<string, unknown>;
    return {
      multiplication: nonNegInt(r.multiplication, 0),
      addition: nonNegInt(r.addition, 0),
      subtraction: nonNegInt(r.subtraction, 0),
      division: nonNegInt(r.division, 0),
      percentages: nonNegInt(r.percentages, 0),
    };
  }

  const hasOpDiffActivity = (op: PlayableOperation) =>
    opDiffStats[op][0].attempted > 0 ||
    opDiffStats[op][1].attempted > 0 ||
    opDiffStats[op][2].attempted > 0;
  const hasTechActivity = (id: string) => {
    const t = techniqueProgress[id];
    return Boolean(t && (t.started || t.attempted > 0 || t.lessonsCompleted > 0));
  };

  const hasAddActivity =
    topicStats.addition.attempted > 0 ||
    hasOpDiffActivity('addition') ||
    hasTechActivity('add-left-to-right') ||
    sessions.some((s) => s.topic === 'addition');
  const hasSubActivity =
    topicStats.subtraction.attempted > 0 ||
    hasOpDiffActivity('subtraction') ||
    hasTechActivity('sub-place-value') ||
    sessions.some((s) => s.topic === 'subtraction');
  const hasDivActivity =
    topicStats.division.attempted > 0 ||
    hasOpDiffActivity('division') ||
    hasTechActivity('short-division') ||
    sessions.some((s) => s.topic === 'division');
  const hasPctActivity =
    topicStats.percentages.attempted > 0 ||
    hasOpDiffActivity('percentages') ||
    hasTechActivity('pct-10-5') ||
    sessions.some((s) => s.topic === 'percentages');

  // Pre-multi-operation legacy profile: all prior Learn completions were multiplication.
  if (!hasAddActivity && !hasSubActivity && !hasDivActivity && !hasPctActivity) {
    return {
      multiplication: legacyTotal,
      addition: 0,
      subtraction: 0,
      division: 0,
      percentages: 0,
    };
  }

  // Multi-operation legacy profile: avoid guessing how the shared counter was split.
  // Only credit explicit recorded Learn sessions, clamped to legacyTotal.
  const fromSessions = createEmptyLearnLessonsByOperation();
  for (const s of sessions) {
    if (
      s.mode === 'learn' &&
      (s.topic === 'multiplication' ||
        s.topic === 'addition' ||
        s.topic === 'subtraction' ||
        s.topic === 'division' ||
        s.topic === 'percentages')
    ) {
      fromSessions[s.topic] += s.correct;
    }
  }

  let remaining = legacyTotal;
  const result = createEmptyLearnLessonsByOperation();
  for (const op of PLAYABLE_OPERATIONS) {
    const credit = Math.min(fromSessions[op], remaining);
    result[op] = credit;
    remaining -= credit;
  }
  return result;
}

export function createEmptyDifficultyStatsMap(): Record<Difficulty, DifficultyStats> {
  return {
    0: { attempted: 0, correct: 0, totalTimeSec: 0, fastestTimeSec: null, bestRace: null },
    1: { attempted: 0, correct: 0, totalTimeSec: 0, fastestTimeSec: null, bestRace: null },
    2: { attempted: 0, correct: 0, totalTimeSec: 0, fastestTimeSec: null, bestRace: null },
  };
}

function sanitizeSessions(raw: unknown): SessionRecord[] {
  if (!Array.isArray(raw)) return [];
  const validModes = ['learn', 'practice', 'race', 'daily', 'daily5', 'challenge'];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => {
      const attempted = nonNegInt(item.attempted, 0);
      const correct = Math.min(attempted, nonNegInt(item.correct, 0));
      return {
        id: typeof item.id === 'string' ? item.id : String(Date.now()),
        date:
          typeof item.date === 'string' && parseDateKey(item.date)
            ? item.date
            : getTodayKey(),
        timestamp: nonNegNum(item.timestamp, Date.now()),
        mode: validModes.includes(item.mode as string)
          ? (item.mode as SessionRecord['mode'])
          : 'practice',
        topic: ALL_TOPICS.includes(item.topic as TopicId)
          ? (item.topic as TopicId)
          : undefined,
        difficulty: sanitizeDifficulty(item.difficulty, 0),
        attempted,
        correct,
        avgTimeSec:
          typeof item.avgTimeSec === 'number' &&
          Number.isFinite(item.avgTimeSec) &&
          item.avgTimeSec >= 0
            ? item.avgTimeSec
            : null,
        bestTimeSec:
          typeof item.bestTimeSec === 'number' &&
          Number.isFinite(item.bestTimeSec) &&
          item.bestTimeSec >= 0
            ? item.bestTimeSec
            : null,
        ...(item.abortedEarly === true ? { abortedEarly: true } : {}),
      };
    })
    .slice(-20);
}

function sanitizeDailyCompletions(raw: unknown): Record<string, DailyCompletion> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, DailyCompletion> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!parseDateKey(k) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
    const item = v as Record<string, unknown>;
    const total = Math.max(1, nonNegInt(item.total, 5));
    const score = Math.min(total, nonNegInt(item.score, 0));
    result[k] = {
      date:
        typeof item.date === 'string' && parseDateKey(item.date) ? item.date : k,
      difficulty: sanitizeDifficulty(item.difficulty, 1),
      score,
      total,
      timeSec: nonNegNum(item.timeSec, 0),
      perfect: Boolean(item.perfect) && score === total,
    };
  }
  return result;
}

function sanitizeDailyFiveCompletions(
  raw: unknown
): Record<string, DailyFiveCompletion> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, DailyFiveCompletion> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (!parseDateKey(k) || !v || typeof v !== 'object' || Array.isArray(v)) continue;
    const item = v as Record<string, unknown>;
    const total = 5;
    let results: boolean[] | null = null;
    if (Array.isArray(item.results) && item.results.length === total) {
      if (item.results.every((entry) => typeof entry === 'boolean')) {
        results = [...item.results];
      }
    }
    const rawScore = Math.min(total, nonNegInt(item.score, 0));
    const score = results ? results.filter(Boolean).length : rawScore;
    const normalizedResults =
      results ?? Array.from({ length: total }, (_, idx) => idx < score);
    const version =
      item.version === 1 || item.version === 2 || item.version === 3
        ? item.version
        : undefined;
    result[k] = {
      date:
        typeof item.date === 'string' && parseDateKey(item.date) ? item.date : k,
      difficulty: sanitizeDifficulty(item.difficulty, 0),
      score,
      total,
      timeSec: nonNegNum(item.timeSec, 0),
      results: normalizedResults,
      ...(version !== undefined ? { version } : {}),
    };
  }
  return result;
}

function sanitizeWeeklyBadges(raw: unknown): Record<string, WeeklyBadgeRecord> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, WeeklyBadgeRecord> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const parsedKey = parseWeeklyBadgeStorageKey(k);
    if (!parsedKey || !v || typeof v !== 'object' || Array.isArray(v)) continue;
    const item = v as Record<string, unknown>;
    const summary =
      typeof item.summary === 'string'
        ? item.summary.trim().slice(0, MAX_WEEKLY_BADGE_SUMMARY_LENGTH)
        : '';
    result[k] = {
      badgeId: parsedKey.badgeId,
      weekKey: parsedKey.weekKey,
      earnedAt: nonNegNum(item.earnedAt, 0),
      summary,
    };
  }
  return result;
}

function sanitizeQuests(raw: unknown, today: string): DailyQuest[] {
  const fresh = generateDailyQuests(today);
  if (!Array.isArray(raw) || raw.length === 0) return fresh;
  const validKinds = ['solve_count', 'finish_race', 'reach_streak', 'learn_solve', 'fast_solve'];
  const sanitized = raw
    .filter((q): q is Record<string, unknown> => Boolean(q && typeof q === 'object'))
    .filter((q) => typeof q.id === 'string' && validKinds.includes(q.kind as string))
    .map((q) => {
      const target = Math.max(1, nonNegInt(q.target, 1));
      const progress = Math.min(target, nonNegInt(q.progress, 0));
      return {
        id: q.id as string,
        title: typeof q.title === 'string' ? q.title : 'Daily Quest',
        description: typeof q.description === 'string' ? q.description : '',
        kind: q.kind as DailyQuest['kind'],
        target,
        progress,
        xpReward: nonNegInt(q.xpReward, 50),
        claimed: Boolean(q.claimed) && progress >= target,
      };
    });
  return sanitized.length > 0 ? sanitized : fresh;
}

export const GOAL_LIMITS = {
  dailyQuestions: { min: 5, max: 100, step: 5 },
  dailyMinutes: { min: 1, max: 60, step: 1 },
  weeklyQuestions: { min: 10, max: 500, step: 10 },
} as const;

/**
 * Steps a learning goal to the next aligned multiple of `step` within `[min, max]`.
 * Legacy off-step values (e.g. 3 or 8 for step 5) snap cleanly onto the grid.
 */
export function stepGoalValue(
  current: number,
  direction: -1 | 1,
  min: number,
  max: number,
  step: number
): number {
  const safe = Number.isFinite(current) ? current : min;
  const next =
    direction > 0
      ? (Math.floor(safe / step) + 1) * step
      : (Math.ceil(safe / step) - 1) * step;
  return Math.min(max, Math.max(min, next));
}

const DEFAULT_GOALS: LearningGoals = {
  dailyQuestionTarget: 10,
  dailyMinutesTarget: 5,
  weeklyQuestionTarget: 50,
};

export function sanitizeGoals(raw: unknown): LearningGoals {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ...DEFAULT_GOALS };
  }
  const r = raw as Record<string, unknown>;
  const clampGoal = (v: unknown, min: number, max: number, fallback: number) =>
    typeof v === 'number' && Number.isFinite(v)
      ? Math.min(max, Math.max(min, Math.round(v)))
      : fallback;

  return {
    dailyQuestionTarget: clampGoal(r.dailyQuestionTarget, 3, 100, DEFAULT_GOALS.dailyQuestionTarget),
    dailyMinutesTarget: clampGoal(r.dailyMinutesTarget, 1, 60, DEFAULT_GOALS.dailyMinutesTarget),
    weeklyQuestionTarget: clampGoal(r.weeklyQuestionTarget, 5, 500, DEFAULT_GOALS.weeklyQuestionTarget),
  };
}

function sanitizeDailyActivity(raw: unknown): Record<string, DailyActivitySummary> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, DailyActivitySummary> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!parseDateKey(key) || !val || typeof val !== 'object' || Array.isArray(val)) continue;
    const item = val as Record<string, unknown>;
    const attempted = nonNegInt(item.attempted, 0);
    const correct = Math.min(attempted, nonNegInt(item.correct, 0));
    result[key] = {
      date: key,
      attempted,
      correct,
      sessions: nonNegInt(item.sessions, 0),
      durationSec: nonNegNum(item.durationSec, 0),
      xpEarned: nonNegInt(item.xpEarned, 0),
    };
  }
  return result;
}

function backfillDailyActivityFromLegacy(
  sessions: SessionRecord[],
  dailyCompletions: Record<string, DailyCompletion>
): Record<string, DailyActivitySummary> {
  const result: Record<string, DailyActivitySummary> = {};

  for (const s of sessions) {
    if (!parseDateKey(s.date) || s.attempted <= 0) continue;
    const existing = result[s.date] ?? {
      date: s.date,
      attempted: 0,
      correct: 0,
      sessions: 0,
      durationSec: 0,
      xpEarned: 0,
    };
    existing.attempted += s.attempted;
    existing.correct += s.correct;
    existing.sessions += 1;
    if (typeof s.avgTimeSec === 'number' && s.correct > 0) {
      existing.durationSec += Number((s.avgTimeSec * s.correct).toFixed(1));
    }
    result[s.date] = existing;
  }

  for (const [dateKey, dc] of Object.entries(dailyCompletions)) {
    if (!parseDateKey(dateKey) || result[dateKey]) continue;
    result[dateKey] = {
      date: dateKey,
      attempted: dc.total,
      correct: dc.score,
      sessions: 1,
      durationSec: Number(dc.timeSec.toFixed(1)),
      xpEarned: 0,
    };
  }

  return result;
}

export const VALID_REVISION_STATUSES: RevisionStatus[] = [
  'needs_review',
  'learning',
  'mastered',
];

function sanitizeMistakes(raw: unknown): MistakeRecord[] {
  if (!Array.isArray(raw)) return [];
  const todayKey = getTodayKey();
  const seen = new Set<string>();
  const out: MistakeRecord[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const r = item as Record<string, unknown>;

    // 1. Upgraded MistakeRecord format
    if (
      typeof r.questionKey === 'string' &&
      typeof r.questionPrompt === 'string' &&
      typeof r.correctAnswer === 'number' &&
      Number.isFinite(r.correctAnswer)
    ) {
      const category: TopicId = ALL_TOPICS.includes(r.category as TopicId)
        ? (r.category as TopicId)
        : 'multiplication';
      const techniqueId =
        typeof r.techniqueId === 'string' && r.techniqueId.trim().length > 0
          ? r.techniqueId
          : null;
      const id =
        typeof r.id === 'string' && r.id.length > 0
          ? r.id
          : buildMistakeId(category, techniqueId, r.questionKey);
      if (seen.has(id)) continue;
      seen.add(id);

      const date =
        typeof r.date === 'string' && parseDateKey(r.date) ? r.date : todayKey;
      const firstDate =
        typeof r.firstDate === 'string' && parseDateKey(r.firstDate)
          ? r.firstDate
          : date;
      const timestamp = nonNegNum(r.timestamp, Date.now());
      const firstTimestamp = nonNegNum(r.firstTimestamp, timestamp);
      const status: RevisionStatus = VALID_REVISION_STATUSES.includes(
        r.status as RevisionStatus
      )
        ? (r.status as RevisionStatus)
        : 'needs_review';
      const nextReviewDate =
        typeof r.nextReviewDate === 'string' && parseDateKey(r.nextReviewDate)
          ? r.nextReviewDate
          : todayKey;

      let operands: [number, number] | undefined;
      if (
        Array.isArray(r.operands) &&
        r.operands.length === 2 &&
        typeof r.operands[0] === 'number' &&
        typeof r.operands[1] === 'number' &&
        Number.isFinite(r.operands[0]) &&
        Number.isFinite(r.operands[1])
      ) {
        operands = [r.operands[0], r.operands[1]];
      } else if (typeof r.a === 'number' && typeof r.b === 'number') {
        operands = [r.a, r.b];
      }

      const revisionAttempts = nonNegInt(r.revisionAttempts, 0);
      const revisionCorrect = Math.min(
        revisionAttempts,
        nonNegInt(r.revisionCorrect, 0)
      );

      out.push({
        id,
        questionKey: r.questionKey,
        questionPrompt: r.questionPrompt,
        operands,
        a: operands ? operands[0] : undefined,
        b: operands ? operands[1] : undefined,
        lastUserAnswer:
          typeof r.lastUserAnswer === 'string' ? r.lastUserAnswer : null,
        correctAnswer: r.correctAnswer,
        category,
        techniqueId,
        firstDate,
        firstTimestamp,
        date,
        timestamp,
        encounterCount: Math.max(1, nonNegInt(r.encounterCount, 1)),
        revisionAttempts,
        revisionCorrect,
        consecutiveCorrect: nonNegInt(r.consecutiveCorrect, 0),
        status,
        nextReviewDate,
        lastReviewedDate:
          typeof r.lastReviewedDate === 'string' && parseDateKey(r.lastReviewedDate)
            ? r.lastReviewedDate
            : null,
        lastXpAwardedDate:
          typeof r.lastXpAwardedDate === 'string' &&
          parseDateKey(r.lastXpAwardedDate)
            ? r.lastXpAwardedDate
            : null,
      });
      continue;
    }

    // 2. Legacy pre-Phase-6 MistakeRecord migration: { a, b, date, timestamp }
    const a =
      typeof r.a === 'number' && Number.isInteger(r.a) && r.a >= 10 && r.a <= 99
        ? r.a
        : null;
    const b =
      typeof r.b === 'number' && Number.isInteger(r.b) && r.b >= 10 && r.b <= 99
        ? r.b
        : null;
    if (a === null || b === null) continue;

    const questionKey = `${a}x${b}`;
    const id = buildMistakeId('multiplication', 'crosswise-2digit', questionKey);
    if (seen.has(id)) continue;
    seen.add(id);

    const legacyDate =
      typeof r.date === 'string' && parseDateKey(r.date) ? r.date : todayKey;
    const legacyTimestamp = nonNegNum(r.timestamp, Date.now());

    out.push({
      id,
      questionKey,
      questionPrompt: `${a} × ${b}`,
      operands: [a, b],
      a,
      b,
      lastUserAnswer: null,
      correctAnswer: a * b,
      category: 'multiplication',
      techniqueId: 'crosswise-2digit',
      firstDate: legacyDate,
      firstTimestamp: legacyTimestamp,
      date: legacyDate,
      timestamp: legacyTimestamp,
      encounterCount: 1,
      revisionAttempts: 0,
      revisionCorrect: 0,
      consecutiveCorrect: 0,
      status: 'needs_review',
      nextReviewDate: todayKey,
      lastReviewedDate: null,
      lastXpAwardedDate: null,
    });
  }

  return trimMistakesSafely(out);
}

function sanitizeRevisionStats(
  raw: unknown,
  migratedMistakeCount: number
): RevisionStats {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      totalCaptured: migratedMistakeCount,
      totalRevisionAttempts: 0,
      totalRevisionCorrect: 0,
      sessionsCompleted: 0,
    };
  }
  const r = raw as Record<string, unknown>;
  const totalRevisionAttempts = nonNegInt(r.totalRevisionAttempts, 0);
  const totalRevisionCorrect = Math.min(
    totalRevisionAttempts,
    nonNegInt(r.totalRevisionCorrect, 0)
  );
  return {
    totalCaptured: Math.max(
      migratedMistakeCount,
      nonNegInt(r.totalCaptured, migratedMistakeCount)
    ),
    totalRevisionAttempts,
    totalRevisionCorrect,
    sessionsCompleted: nonNegInt(r.sessionsCompleted, 0),
  };
}

export const ALL_TOPICS: TopicId[] = [
  'multiplication',
  'addition',
  'subtraction',
  'division',
  'percentages',
];

function emptyTopicStat(): TopicStats {
  return {
    attempted: 0,
    correct: 0,
    totalTimeSec: 0,
    recentOutcomes: [],
  };
}

export function createDefaultTopicStats(): Record<TopicId, TopicStats> {
  return {
    multiplication: emptyTopicStat(),
    addition: emptyTopicStat(),
    subtraction: emptyTopicStat(),
    division: emptyTopicStat(),
    percentages: emptyTopicStat(),
  };
}

function sanitizeTopicStats(
  raw: unknown,
  legacyTotalAttempted: number,
  legacyTotalCorrect: number,
  legacyDiffStats: Record<Difficulty, DifficultyStats>
): Record<TopicId, TopicStats> {
  const result = createDefaultTopicStats();

  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const r = raw as Record<string, unknown>;
    for (const topic of ALL_TOPICS) {
      const entry = r[topic];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const e = entry as Record<string, unknown>;
      const attempted = nonNegInt(e.attempted, 0);
      const correct = Math.min(attempted, nonNegInt(e.correct, 0));
      const recentOutcomes = Array.isArray(e.recentOutcomes)
        ? e.recentOutcomes.filter((x): x is boolean => typeof x === 'boolean').slice(-20)
        : [];
      result[topic] = {
        attempted,
        correct,
        totalTimeSec: nonNegNum(e.totalTimeSec, 0),
        recentOutcomes,
      };
    }
    return result;
  }

  // Backward-compatible backfill for existing profiles: all existing Crosswise sums are multiplication
  const diffAttempted =
    legacyDiffStats[0].attempted +
    legacyDiffStats[1].attempted +
    legacyDiffStats[2].attempted;
  const diffCorrect =
    legacyDiffStats[0].correct +
    legacyDiffStats[1].correct +
    legacyDiffStats[2].correct;
  const diffTime =
    legacyDiffStats[0].totalTimeSec +
    legacyDiffStats[1].totalTimeSec +
    legacyDiffStats[2].totalTimeSec;

  const multAttempted = Math.max(legacyTotalAttempted, diffAttempted);
  const multCorrect = Math.min(multAttempted, Math.max(legacyTotalCorrect, diffCorrect));

  result.multiplication = {
    attempted: multAttempted,
    correct: multCorrect,
    totalTimeSec: Number(diffTime.toFixed(2)),
    recentOutcomes: [],
  };

  return result;
}

export function createEmptyTechniqueProgress(techniqueId: string): TechniqueProgress {
  return {
    techniqueId,
    started: false,
    lessonsCompleted: 0,
    attempted: 0,
    correct: 0,
    totalTimeSec: 0,
    practiceSessions: 0,
    bestScore: 0,
    bestAccuracy: 0,
    bestAvgTimeSec: null,
    lastPracticedDate: null,
  };
}

function sanitizeTechniqueProgress(
  raw: unknown,
  legacyLearnLessonsCompleted: number,
  legacyTotalAttempted: number,
  legacyTotalCorrect: number,
  legacyDiffStats: Record<Difficulty, DifficultyStats>,
  legacySessions: SessionRecord[]
): Record<string, TechniqueProgress> {
  const result: Record<string, TechniqueProgress> = {};

  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
      if (!id || !entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const e = entry as Record<string, unknown>;
      const attempted = nonNegInt(e.attempted, 0);
      const correct = Math.min(attempted, nonNegInt(e.correct, 0));
      result[id] = {
        techniqueId: id,
        started: Boolean(e.started) || attempted > 0,
        lessonsCompleted: nonNegInt(e.lessonsCompleted, 0),
        attempted,
        correct,
        totalTimeSec: nonNegNum(e.totalTimeSec, 0),
        practiceSessions: nonNegInt(e.practiceSessions, 0),
        bestScore: nonNegInt(e.bestScore, 0),
        bestAccuracy: Math.min(100, nonNegInt(e.bestAccuracy, 0)),
        bestAvgTimeSec:
          typeof e.bestAvgTimeSec === 'number' &&
          Number.isFinite(e.bestAvgTimeSec) &&
          e.bestAvgTimeSec > 0
            ? e.bestAvgTimeSec
            : null,
        lastPracticedDate:
          typeof e.lastPracticedDate === 'string' && parseDateKey(e.lastPracticedDate)
            ? e.lastPracticedDate
            : null,
      };
    }
    return result;
  }

  // Backward-compatible backfill for Crosswise Multiplication from pre-Phase-5 profiles
  const diffTime =
    legacyDiffStats[0].totalTimeSec +
    legacyDiffStats[1].totalTimeSec +
    legacyDiffStats[2].totalTimeSec;

  if (legacyTotalAttempted > 0 || legacyLearnLessonsCompleted > 0) {
    const sortedDates = legacySessions
      .map((s) => s.date)
      .filter((d) => Boolean(parseDateKey(d)))
      .sort();
    const lastDate = sortedDates.length > 0 ? sortedDates[sortedDates.length - 1] : null;
    const acc =
      legacyTotalAttempted > 0
        ? Math.round((legacyTotalCorrect / legacyTotalAttempted) * 100)
        : 0;
    result['crosswise-2digit'] = {
      techniqueId: 'crosswise-2digit',
      started: true,
      lessonsCompleted: legacyLearnLessonsCompleted >= 3 && legacyTotalAttempted >= 3 ? 1 : 0,
      attempted: legacyTotalAttempted,
      correct: legacyTotalCorrect,
      totalTimeSec: Number(diffTime.toFixed(2)),
      practiceSessions: legacySessions.length,
      bestScore: legacyTotalCorrect,
      bestAccuracy: acc,
      bestAvgTimeSec: null,
      lastPracticedDate: lastDate,
    };
  }

  return result;
}

function inferEarliestActivityDate(
  sessions: SessionRecord[],
  dailyActivity: Record<string, DailyActivitySummary>,
  dailyCompletions: Record<string, DailyCompletion>,
  unlockedAchievements: Record<string, number>
): string | null {
  const candidates: string[] = [];

  for (const s of sessions) {
    if (parseDateKey(s.date)) candidates.push(s.date);
  }
  for (const key of Object.keys(dailyActivity)) {
    if (parseDateKey(key)) candidates.push(key);
  }
  for (const key of Object.keys(dailyCompletions)) {
    if (parseDateKey(key)) candidates.push(key);
  }
  for (const ts of Object.values(unlockedAchievements)) {
    if (typeof ts === 'number' && Number.isFinite(ts) && ts > 0) {
      candidates.push(getTodayKey(new Date(ts)));
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort();
  return candidates[0];
}

export function createDefaultProfile(skipLegacyMigration = false): PlayerProfile {
  const today = getTodayKey();
  let legacyLevel: Difficulty = 0;
  let best0 = 0;
  let best1 = 0;
  let best2 = 0;

  if (!skipLegacyMigration) {
    try {
      const lv = localStorage.getItem('cc-level');
      if (lv === '1' || lv === '2') legacyLevel = Number(lv) as Difficulty;
      best0 = Math.max(0, nonNegInt(Number(localStorage.getItem('cc-best0') || 0)));
      best1 = Math.max(0, nonNegInt(Number(localStorage.getItem('cc-best1') || 0)));
      best2 = Math.max(0, nonNegInt(Number(localStorage.getItem('cc-best2') || 0)));
    } catch {
      // Ignore storage errors
    }
  }

  const prefersDark =
    typeof window !== 'undefined' &&
    window.matchMedia &&
    window.matchMedia('(prefers-color-scheme: dark)').matches;

  const multDiffStats: Record<Difficulty, DifficultyStats> = {
    0: {
      attempted: 0,
      correct: 0,
      totalTimeSec: 0,
      fastestTimeSec: null,
      bestRace: best0 > 0 ? { bestScore: best0, bestAccuracy: 100, achievedAt: today } : null,
    },
    1: {
      attempted: 0,
      correct: 0,
      totalTimeSec: 0,
      fastestTimeSec: null,
      bestRace: best1 > 0 ? { bestScore: best1, bestAccuracy: 100, achievedAt: today } : null,
    },
    2: {
      attempted: 0,
      correct: 0,
      totalTimeSec: 0,
      fastestTimeSec: null,
      bestRace: best2 > 0 ? { bestScore: best2, bestAccuracy: 100, achievedAt: today } : null,
    },
  };

  return {
    displayName: 'Guest',
    avatarId: DEFAULT_AVATAR_ID,
    memberSince: today,
    xp: 0,
    learnLessonsCompleted: 0,
    learnLessonsByOperation: createEmptyLearnLessonsByOperation(),
    totalAttempted: 0,
    totalCorrect: 0,
    totalSessions: 0,
    currentStreak: 0,
    bestStreak: 0,
    perfectTenRun: 0,
    hasTenPerfect: false,
    hasBeatRecord: false,
    lastDifficulty: legacyLevel,
    selectedOperation: 'multiplication',
    difficultyStats: multDiffStats,
    operationDifficultyStats: {
      multiplication: {
        0: { ...multDiffStats[0] },
        1: { ...multDiffStats[1] },
        2: { ...multDiffStats[2] },
      },
      addition: createEmptyDifficultyStatsMap(),
      subtraction: createEmptyDifficultyStatsMap(),
      division: createEmptyDifficultyStatsMap(),
      percentages: createEmptyDifficultyStatsMap(),
    },
    topicStats: createDefaultTopicStats(),
    techniqueProgress: {},
    sessions: [],
    dailyActivity: {},
    recentMistakes: [],
    revisionStats: {
      totalCaptured: 0,
      totalRevisionAttempts: 0,
      totalRevisionCorrect: 0,
      sessionsCompleted: 0,
    },
    goals: { ...DEFAULT_GOALS },
    unlockedAchievements: {},
    weeklyBadges: {},
    dailyStreak: 0,
    longestDailyStreak: 0,
    lastDailyDate: null,
    dailyCompletions: {},
    dailyFiveCompletions: {},
    completedChallenges: {},
    dailyQuestsDate: today,
    dailyQuests: generateDailyQuests(today),
    audio: {
      sfxEnabled: true,
      sfxVolume: 0.75,
      musicEnabled: false,
      musicVolume: 0.3,
      hapticsEnabled: true,
    },
    cosmetics: {
      theme: prefersDark ? 'midnight' : 'studio',
      padStyle: 'classic',
      crest: 'initiate',
      avatarFrame: DEFAULT_AVATAR_FRAME_ID,
      reducedMotion: false,
    },
    unlockedPads: [...DEFAULT_UNLOCKED_PADS],
    unlockedThemes: [...DEFAULT_UNLOCKED_THEMES],
    unlockedAvatars: [...DEFAULT_UNLOCKED_HUMAN_AVATARS],
  };
}

export function refreshProfileForNewDay(
  profile: PlayerProfile,
  referenceDate = new Date()
): PlayerProfile {
  const today = getTodayKey(referenceDate);
  const yesterday = getYesterdayKey(referenceDate);
  let changed = false;
  let next = profile;

  if (profile.dailyQuestsDate !== today || profile.dailyQuests.length === 0) {
    next = {
      ...next,
      dailyQuestsDate: today,
      dailyQuests: generateDailyQuests(today),
    };
    changed = true;
  }

  if (
    next.lastDailyDate &&
    next.lastDailyDate !== today &&
    next.lastDailyDate !== yesterday &&
    next.dailyStreak !== 0
  ) {
    next = {
      ...next,
      longestDailyStreak: Math.max(next.longestDailyStreak, next.dailyStreak),
      dailyStreak: 0,
    };
    changed = true;
  }

  return changed ? next : profile;
}

export interface SanitizeProfileOptions {
  /** Whether to roll over stale daily quests and expired daily streaks to `referenceDate`. Defaults to true. */
  refreshDay?: boolean;
  /** Whether to skip reading legacy v1 localStorage keys when building fallback defaults. Defaults to false. */
  skipLegacyMigration?: boolean;
  /** Optional reference clock used when resolving local date keys. */
  referenceDate?: Date;
}

export function sanitizeProfile(
  raw: unknown,
  options: SanitizeProfileOptions = {}
): PlayerProfile {
  const {
    refreshDay = true,
    skipLegacyMigration = false,
    referenceDate,
  } = options;
  const fallback = createDefaultProfile(skipLegacyMigration);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return fallback;
  }

  const p = raw as Record<string, unknown>;
  const today = getTodayKey(referenceDate);
    const rawAudio = (p.audio && typeof p.audio === 'object' ? p.audio : {}) as Record<string, unknown>;
    const rawCosm = (p.cosmetics && typeof p.cosmetics === 'object' ? p.cosmetics : {}) as Record<string, unknown>;
    const rawDiffStats = (p.difficultyStats && typeof p.difficultyStats === 'object'
      ? p.difficultyStats
      : {}) as Record<string, unknown>;

    const rawUnlocked =
      p.unlockedAchievements && typeof p.unlockedAchievements === 'object' && !Array.isArray(p.unlockedAchievements)
        ? (p.unlockedAchievements as Record<string, number>)
        : {};
    const unlockedAchievements: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawUnlocked)) {
      if (typeof v === 'number' && Number.isFinite(v)) unlockedAchievements[k] = v;
    }
    const weeklyBadges = sanitizeWeeklyBadges(p.weeklyBadges);

    const rawCompletedCh =
      p.completedChallenges && typeof p.completedChallenges === 'object' && !Array.isArray(p.completedChallenges)
        ? (p.completedChallenges as Record<string, number>)
        : {};
    const completedChallenges: Record<string, number> = {};
    for (const [k, v] of Object.entries(rawCompletedCh)) {
      if (typeof v === 'number' && Number.isFinite(v)) completedChallenges[k] = v;
    }

    const questsDate =
      typeof p.dailyQuestsDate === 'string' && parseDateKey(p.dailyQuestsDate)
        ? p.dailyQuestsDate
        : today;
    const sessions = sanitizeSessions(p.sessions);
    const dailyCompletions = sanitizeDailyCompletions(p.dailyCompletions);
    const dailyFiveCompletions = sanitizeDailyFiveCompletions(p.dailyFiveCompletions);
    const hasDailyActivity =
      p.dailyActivity && typeof p.dailyActivity === 'object' && !Array.isArray(p.dailyActivity);
    const dailyActivity = hasDailyActivity
      ? sanitizeDailyActivity(p.dailyActivity)
      : backfillDailyActivityFromLegacy(sessions, dailyCompletions);

    const parsedDailyStreak = nonNegInt(p.dailyStreak, 0);
    const parsedLongestDailyStreak = Math.max(
      parsedDailyStreak,
      nonNegInt(p.longestDailyStreak, 0)
    );
    const normalizedName =
      typeof p.displayName === 'string' ? normalizeDisplayName(p.displayName) : '';
    const displayName = normalizedName.length > 0 ? normalizedName : fallback.displayName;
    const avatarId = isAnyValidAvatarId(p.avatarId) ? p.avatarId : DEFAULT_AVATAR_ID;
    const memberSince =
      typeof p.memberSince === 'string' && parseDateKey(p.memberSince)
        ? p.memberSince
        : p.memberSince === null
        ? null
        : inferEarliestActivityDate(
            sessions,
            dailyActivity,
            dailyCompletions,
            unlockedAchievements
          );

    const sanitizedDiffStats: Record<Difficulty, DifficultyStats> = {
      0: sanitizeDiffStats(rawDiffStats[0] ?? rawDiffStats['0'], fallback.difficultyStats[0]),
      1: sanitizeDiffStats(rawDiffStats[1] ?? rawDiffStats['1'], fallback.difficultyStats[1]),
      2: sanitizeDiffStats(rawDiffStats[2] ?? rawDiffStats['2'], fallback.difficultyStats[2]),
    };

    const rawOpDiffStats = (p.operationDifficultyStats &&
    typeof p.operationDifficultyStats === 'object' &&
    !Array.isArray(p.operationDifficultyStats)
      ? p.operationDifficultyStats
      : {}) as Record<string, unknown>;

    const sanitizeOpDiffBucket = (
      rawBucket: unknown,
      bucketFallback: Record<Difficulty, DifficultyStats>
    ): Record<Difficulty, DifficultyStats> => {
      const b = (rawBucket && typeof rawBucket === 'object' && !Array.isArray(rawBucket)
        ? rawBucket
        : {}) as Record<string, unknown>;
      return {
        0: sanitizeDiffStats(b[0] ?? b['0'], bucketFallback[0]),
        1: sanitizeDiffStats(b[1] ?? b['1'], bucketFallback[1]),
        2: sanitizeDiffStats(b[2] ?? b['2'], bucketFallback[2]),
      };
    };

    const sanitizedOpDiffStats: Record<
      PlayableOperation,
      Record<Difficulty, DifficultyStats>
    > = {
      multiplication: sanitizeOpDiffBucket(
        rawOpDiffStats.multiplication,
        sanitizedDiffStats
      ),
      addition: sanitizeOpDiffBucket(
        rawOpDiffStats.addition,
        createEmptyDifficultyStatsMap()
      ),
      subtraction: sanitizeOpDiffBucket(
        rawOpDiffStats.subtraction,
        createEmptyDifficultyStatsMap()
      ),
      division: sanitizeOpDiffBucket(
        rawOpDiffStats.division,
        createEmptyDifficultyStatsMap()
      ),
      percentages: sanitizeOpDiffBucket(
        rawOpDiffStats.percentages,
        createEmptyDifficultyStatsMap()
      ),
    };

    const totalAttempted = nonNegInt(p.totalAttempted, fallback.totalAttempted);
    const totalCorrect = Math.min(
      totalAttempted,
      nonNegInt(p.totalCorrect, fallback.totalCorrect)
    );
    const legacyLearnLessonsCompleted = nonNegInt(
      p.learnLessonsCompleted,
      fallback.learnLessonsCompleted
    );

    const sanitizedTopicStats = sanitizeTopicStats(
      p.topicStats,
      totalAttempted,
      totalCorrect,
      sanitizedDiffStats
    );
    const sanitizedTechniqueProgress = sanitizeTechniqueProgress(
      p.techniqueProgress,
      legacyLearnLessonsCompleted,
      totalAttempted,
      totalCorrect,
      sanitizedDiffStats,
      sessions
    );
    const learnLessonsByOperation = sanitizeLearnLessonsByOperation(
      p.learnLessonsByOperation,
      legacyLearnLessonsCompleted,
      sanitizedTopicStats,
      sanitizedOpDiffStats,
      sanitizedTechniqueProgress,
      sessions
    );
    const totalLearnByOp =
      learnLessonsByOperation.multiplication +
      learnLessonsByOperation.addition +
      learnLessonsByOperation.subtraction +
      learnLessonsByOperation.division +
      learnLessonsByOperation.percentages;
    const learnLessonsCompleted = Math.max(legacyLearnLessonsCompleted, totalLearnByOp);

    const sanitizedMistakes = sanitizeMistakes(p.recentMistakes);
    const sanitizedRevisionStats = sanitizeRevisionStats(
      p.revisionStats,
      sanitizedMistakes.length
    );

    const parsedCurrentStreak = nonNegInt(p.currentStreak, fallback.currentStreak);
    const parsedBestStreak = Math.max(
      parsedCurrentStreak,
      nonNegInt(p.bestStreak, fallback.bestStreak)
    );
    const parsedLastDailyDate =
      typeof p.lastDailyDate === 'string' && parseDateKey(p.lastDailyDate)
        ? p.lastDailyDate
        : null;

    const merged: PlayerProfile = {
      displayName,
      avatarId,
      memberSince,
      xp: nonNegInt(p.xp, fallback.xp),
      learnLessonsCompleted,
      learnLessonsByOperation,
      totalAttempted,
      totalCorrect,
      totalSessions: nonNegInt(p.totalSessions, fallback.totalSessions),
      currentStreak: parsedCurrentStreak,
      bestStreak: parsedBestStreak,
      perfectTenRun: nonNegInt(p.perfectTenRun, fallback.perfectTenRun),
      hasTenPerfect: Boolean(p.hasTenPerfect),
      hasBeatRecord: Boolean(p.hasBeatRecord),
      lastDifficulty: sanitizeDifficulty(p.lastDifficulty, fallback.lastDifficulty),
      selectedOperation: sanitizePlayableOperation(
        p.selectedOperation,
        fallback.selectedOperation
      ),
      difficultyStats: sanitizedOpDiffStats.multiplication,
      operationDifficultyStats: sanitizedOpDiffStats,
      topicStats: sanitizedTopicStats,
      techniqueProgress: sanitizedTechniqueProgress,
      sessions,
      dailyActivity,
      recentMistakes: sanitizedMistakes,
      revisionStats: sanitizedRevisionStats,
      goals: sanitizeGoals(p.goals),
      unlockedAchievements,
      weeklyBadges,
      dailyStreak: parsedDailyStreak,
      longestDailyStreak: parsedLongestDailyStreak,
      lastDailyDate: parsedLastDailyDate,
      dailyCompletions,
      dailyFiveCompletions,
      completedChallenges,
      dailyQuestsDate: questsDate,
      dailyQuests:
        !refreshDay || questsDate === today
          ? sanitizeQuests(p.dailyQuests, questsDate)
          : generateDailyQuests(today),
      audio: {
        sfxEnabled:
          typeof rawAudio.sfxEnabled === 'boolean'
            ? rawAudio.sfxEnabled
            : fallback.audio.sfxEnabled,
        sfxVolume: clamp01(rawAudio.sfxVolume, fallback.audio.sfxVolume),
        musicEnabled:
          typeof rawAudio.musicEnabled === 'boolean'
            ? rawAudio.musicEnabled
            : fallback.audio.musicEnabled,
        musicVolume: clamp01(rawAudio.musicVolume, fallback.audio.musicVolume),
        hapticsEnabled:
          typeof rawAudio.hapticsEnabled === 'boolean'
            ? rawAudio.hapticsEnabled
            : fallback.audio.hapticsEnabled,
      },
      cosmetics: {
        theme: VALID_THEMES.includes(rawCosm.theme as ThemeId)
          ? (rawCosm.theme as ThemeId)
          : fallback.cosmetics.theme,
        padStyle: VALID_PADS.includes(rawCosm.padStyle as PadStyleId)
          ? (rawCosm.padStyle as PadStyleId)
          : fallback.cosmetics.padStyle,
        crest: VALID_CRESTS.includes(rawCosm.crest as CrestId)
          ? (rawCosm.crest as CrestId)
          : fallback.cosmetics.crest,
        avatarFrame: isValidAvatarFrameId(rawCosm.avatarFrame)
          ? rawCosm.avatarFrame
          : fallback.cosmetics.avatarFrame,
        reducedMotion:
          typeof rawCosm.reducedMotion === 'boolean'
            ? rawCosm.reducedMotion
            : fallback.cosmetics.reducedMotion,
      },
    };

    // Preserve any valid stored permanent unlocks; for legacy saves missing these
    // fields, silently seed defaults plus anything already earned so migration
    // never drops earned cosmetics or triggers spam notifications.
    const hasStoredPads = Array.isArray(p.unlockedPads);
    const hasStoredThemes = Array.isArray(p.unlockedThemes);

    if (hasStoredPads) {
      const validStoredPads = new Set<PadStyleId>(DEFAULT_UNLOCKED_PADS);
      for (const item of p.unlockedPads as unknown[]) {
        if (typeof item === 'string' && VALID_PADS.includes(item as PadStyleId)) {
          validStoredPads.add(item as PadStyleId);
        }
      }
      merged.unlockedPads = VALID_PADS.filter((id) => validStoredPads.has(id));
    }

    if (hasStoredThemes) {
      const validStoredThemes = new Set<ThemeId>(DEFAULT_UNLOCKED_THEMES);
      for (const item of p.unlockedThemes as unknown[]) {
        if (typeof item === 'string' && VALID_THEMES.includes(item as ThemeId)) {
          validStoredThemes.add(item as ThemeId);
        }
      }
      merged.unlockedThemes = VALID_THEMES.filter((id) => validStoredThemes.has(id));
    }

    if (!hasStoredPads || !hasStoredThemes) {
      const seeded = evaluateCosmeticUnlocks(merged).nextProfile;
      if (!hasStoredPads) merged.unlockedPads = seeded.unlockedPads;
      if (!hasStoredThemes) merged.unlockedThemes = seeded.unlockedThemes;
    }

    // Preserve valid stored permanent human-avatar unlocks; silently seed defaults + earned
    // avatars for legacy saves missing unlockedAvatars so migration never loses unlocks.
    const hasStoredAvatars = Array.isArray(p.unlockedAvatars);
    if (hasStoredAvatars) {
      merged.unlockedAvatars = sanitizeUnlockedAvatars(p.unlockedAvatars);
    } else {
      merged.unlockedAvatars = evaluateHumanAvatarUnlocks(merged).nextProfile.unlockedAvatars;
    }

    const sanitizedMastery = sanitizeAvatarMastery(p.avatarMastery);
    if (Object.keys(sanitizedMastery).length > 0) {
      merged.avatarMastery = sanitizedMastery;
    }

    const sanitizedStats = sanitizeAvatarStats(p.avatarStats);
    if (Object.keys(sanitizedStats).length > 0) {
      merged.avatarStats = sanitizedStats;
    }

    return refreshDay ? refreshProfileForNewDay(merged, referenceDate) : merged;
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProfile(false);
    const parsed = JSON.parse(raw) as unknown;
    return sanitizeProfile(parsed, { refreshDay: true, skipLegacyMigration: false });
  } catch {
    return createDefaultProfile(false);
  }
}

export function saveProfile(profile: PlayerProfile): boolean {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
    return true;
  } catch {
    // Ignore quota / private browsing errors gracefully
    return false;
  }
}

export function resetProfile(): PlayerProfile {
  try {
    localStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem('crosscount-daily5-draft-v1');
    for (const key of LEGACY_KEYS) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore
  }
  const fresh = createDefaultProfile(true);
  saveProfile(fresh);
  return fresh;
}

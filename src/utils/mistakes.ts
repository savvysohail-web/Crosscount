import { getTechniqueById } from '../data/techniques';
import {
  MistakeRecord,
  RevisionStats,
  RevisionStatus,
  TopicId,
} from '../types/game';
import { formatPercentageNumber } from './math';
import { addDaysToKey, getTodayKey } from './progression';
import { explainQuestionForTechnique } from './techniquePractice';

export const MAX_MISTAKES_STORED = 120;
export const MASTERED_CONSECUTIVE_REQUIRED = 3;
export const SPACED_INTERVALS_DAYS = [1, 3, 7, 14, 30] as const;

export function buildMistakeId(
  category: TopicId,
  techniqueId: string | null,
  questionKey: string
): string {
  return `${category}:${techniqueId ?? 'standard'}:${questionKey}`;
}

export interface CaptureMistakeInput {
  questionKey: string;
  questionPrompt: string;
  operands?: [number, number];
  userAnswer: string | null;
  correctAnswer: number;
  category: TopicId;
  techniqueId: string | null;
}

/**
 * Bounded retention that never silently deletes unresolved ('needs_review' or 'learning') mistakes.
 * Only trims the oldest 'mastered' records if total stored mistakes exceed MAX_MISTAKES_STORED.
 */
export function trimMistakesSafely(records: MistakeRecord[]): MistakeRecord[] {
  if (records.length <= MAX_MISTAKES_STORED) return records;

  const unresolved = records.filter((r) => r.status !== 'mastered');
  const mastered = records
    .filter((r) => r.status === 'mastered')
    .sort((a, b) => b.timestamp - a.timestamp);

  const remainingSlots = Math.max(0, MAX_MISTAKES_STORED - unresolved.length);
  return [...unresolved, ...mastered.slice(0, remainingSlots)].sort(
    (a, b) => b.timestamp - a.timestamp
  );
}

export function captureMistakeRecord(
  existingList: MistakeRecord[],
  input: CaptureMistakeInput,
  referenceDate = new Date()
): { nextList: MistakeRecord[]; isNewRecord: boolean; record: MistakeRecord } {
  const todayKey = getTodayKey(referenceDate);
  const now = referenceDate.getTime();
  const id = buildMistakeId(input.category, input.techniqueId, input.questionKey);
  const existingIdx = existingList.findIndex((m) => m.id === id);

  if (existingIdx >= 0) {
    const prev = existingList[existingIdx];
    const updated: MistakeRecord = {
      ...prev,
      questionPrompt: input.questionPrompt,
      operands: input.operands ?? prev.operands,
      a: input.operands ? input.operands[0] : prev.a,
      b: input.operands ? input.operands[1] : prev.b,
      lastUserAnswer: input.userAnswer ?? prev.lastUserAnswer,
      correctAnswer: input.correctAnswer,
      date: todayKey,
      timestamp: now,
      encounterCount: prev.encounterCount + 1,
      consecutiveCorrect: 0,
      status: 'needs_review',
      nextReviewDate: todayKey,
    };
    const nextList = trimMistakesSafely([
      updated,
      ...existingList.filter((_, idx) => idx !== existingIdx),
    ]);
    return { nextList, isNewRecord: false, record: updated };
  }

  const created: MistakeRecord = {
    id,
    questionKey: input.questionKey,
    questionPrompt: input.questionPrompt,
    operands: input.operands,
    a: input.operands ? input.operands[0] : undefined,
    b: input.operands ? input.operands[1] : undefined,
    lastUserAnswer: input.userAnswer,
    correctAnswer: input.correctAnswer,
    category: input.category,
    techniqueId: input.techniqueId,
    firstDate: todayKey,
    firstTimestamp: now,
    date: todayKey,
    timestamp: now,
    encounterCount: 1,
    revisionAttempts: 0,
    revisionCorrect: 0,
    consecutiveCorrect: 0,
    status: 'needs_review',
    nextReviewDate: todayKey,
    lastReviewedDate: null,
    lastXpAwardedDate: null,
  };

  const nextList = trimMistakesSafely([created, ...existingList]);
  return { nextList, isNewRecord: true, record: created };
}

export function isMistakeDue(record: MistakeRecord, todayKey: string): boolean {
  return record.status !== 'mastered' && record.nextReviewDate <= todayKey;
}

export function getIntervalForStep(consecutiveCorrect: number): number {
  if (consecutiveCorrect <= 0) return 0;
  const idx = Math.min(consecutiveCorrect - 1, SPACED_INTERVALS_DAYS.length - 1);
  return SPACED_INTERVALS_DAYS[idx];
}

export interface RevisionOutcomeResult {
  nextList: MistakeRecord[];
  updatedRecord: MistakeRecord | null;
  xpAwarded: number;
  newlyMastered: boolean;
}

/**
 * Applies a spaced-repetition outcome to a saved mistake record:
 * - Correct while due (or in 'needs_review'): advances consecutive streak & schedules next interval
 *   (+1d -> +3d -> +7d [mastered] -> +14d -> +30d).
 * - Correct on a 'learning'/'mastered' item before its scheduled date does NOT fast-forward intervals
 *   or award repeat XP (anti-farming protection).
 * - Incorrect: resets consecutive streak to 0, returns status to 'needs_review', due today.
 */
export function applyRevisionOutcome(
  existingList: MistakeRecord[],
  mistakeId: string,
  correct: boolean,
  submittedAnswer: string | null,
  referenceDate = new Date()
): RevisionOutcomeResult {
  const idx = existingList.findIndex((m) => m.id === mistakeId);
  if (idx < 0) {
    return { nextList: existingList, updatedRecord: null, xpAwarded: 0, newlyMastered: false };
  }

  const prev = existingList[idx];
  const todayKey = getTodayKey(referenceDate);
  const now = referenceDate.getTime();

  if (!correct) {
    const updated: MistakeRecord = {
      ...prev,
      lastUserAnswer: submittedAnswer ?? prev.lastUserAnswer,
      date: todayKey,
      timestamp: now,
      revisionAttempts: prev.revisionAttempts + 1,
      consecutiveCorrect: 0,
      status: 'needs_review',
      nextReviewDate: todayKey,
      lastReviewedDate: todayKey,
    };
    const nextList = existingList.map((m, i) => (i === idx ? updated : m));
    return { nextList, updatedRecord: updated, xpAwarded: 0, newlyMastered: false };
  }

  const isDueOrNeedsReview =
    prev.status === 'needs_review' || prev.nextReviewDate <= todayKey;

  const nextConsecutive = isDueOrNeedsReview
    ? prev.consecutiveCorrect + 1
    : prev.consecutiveCorrect;

  let nextStatus: RevisionStatus = prev.status;
  if (isDueOrNeedsReview) {
    nextStatus =
      nextConsecutive >= MASTERED_CONSECUTIVE_REQUIRED ? 'mastered' : 'learning';
  }

  const newlyMastered = prev.status !== 'mastered' && nextStatus === 'mastered';

  const intervalDays = getIntervalForStep(nextConsecutive);
  const nextReviewDate =
    isDueOrNeedsReview && intervalDays > 0
      ? addDaysToKey(todayKey, intervalDays)
      : prev.nextReviewDate < todayKey
      ? todayKey
      : prev.nextReviewDate;

  // Anti-XP-farming guard: max 1 revision XP payout per mistake per day, and only on due/needs_review wins
  const canAwardXp =
    isDueOrNeedsReview && prev.lastXpAwardedDate !== todayKey;
  const xpAwarded = canAwardXp ? (newlyMastered ? 10 : 6) : 0;

  const updated: MistakeRecord = {
    ...prev,
    revisionAttempts: prev.revisionAttempts + 1,
    revisionCorrect: prev.revisionCorrect + 1,
    consecutiveCorrect: nextConsecutive,
    status: nextStatus,
    nextReviewDate,
    lastReviewedDate: todayKey,
    lastXpAwardedDate: canAwardXp ? todayKey : prev.lastXpAwardedDate,
  };

  const nextList = existingList.map((m, i) => (i === idx ? updated : m));
  return { nextList, updatedRecord: updated, xpAwarded, newlyMastered };
}

export function getMistakeExplanation(record: MistakeRecord): {
  techniqueName: string;
  steps: string[];
} {
  const tech = record.techniqueId ? getTechniqueById(record.techniqueId) : undefined;
  const techniqueName = tech?.name ?? 'Standard Place-Value Method';

  if (record.operands) {
    const techSteps = explainQuestionForTechnique(
      record.techniqueId,
      record.operands
    );
    if (techSteps && techSteps.length > 0) {
      return { techniqueName, steps: techSteps };
    }

    if (record.category === 'multiplication') {
      const [a, b] = record.operands;
      const tens = Math.floor(b / 10) * 10;
      const ones = b % 10;
      if (tens > 0 && ones > 0) {
        return {
          techniqueName: 'Place-Value Multiplication',
          steps: [
            `Break ${b} into tens and ones: ${tens} + ${ones}`,
            `Multiply tens part: ${a} × ${tens} = ${a * tens}`,
            `Multiply ones part: ${a} × ${ones} = ${a * ones}`,
            `Add partial products: ${a * tens} + ${a * ones} = ${record.correctAnswer}`,
          ],
        };
      }
      return {
        techniqueName: 'Standard Multiplication',
        steps: [`${a} × ${b} = ${record.correctAnswer}`],
      };
    }

    if (record.category === 'addition') {
      const steps = explainQuestionForTechnique('add-left-to-right', record.operands);
      if (steps && steps.length > 0) {
        return { techniqueName: 'Left-to-Right Addition', steps };
      }
    }

    if (record.category === 'subtraction') {
      const steps = explainQuestionForTechnique('sub-place-value', record.operands);
      if (steps && steps.length > 0) {
        return { techniqueName: 'Place-Value Decomposition', steps };
      }
    }

    if (record.category === 'division') {
      const steps = explainQuestionForTechnique('short-division', record.operands);
      if (steps && steps.length > 0) {
        return { techniqueName: 'Short Division', steps };
      }
      const [dividend, divisor] = record.operands;
      return {
        techniqueName: 'Short Division',
        steps: [
          `${dividend} ÷ ${divisor} = ${record.correctAnswer}`,
          `Check: ${divisor} × ${record.correctAnswer} = ${divisor * record.correctAnswer}`,
        ],
      };
    }

    if (record.category === 'percentages') {
      const steps = explainQuestionForTechnique('pct-10-5', record.operands);
      if (steps && steps.length > 0) {
        return { techniqueName: '10% & 5% Building Blocks', steps };
      }
      const [pct, amount] = record.operands;
      return {
        techniqueName: '10% & 5% Building Blocks',
        steps: [`${pct}% of ${amount} = ${formatPercentageNumber(record.correctAnswer)}`],
      };
    }
  }

  return {
    techniqueName,
    steps: [`${record.questionPrompt} = ${record.correctAnswer}`],
  };
}

export interface RevisionDashboardSummary {
  totalTracked: number;
  needsReviewCount: number;
  dueTodayCount: number;
  masteredCount: number;
  recentlyIncorrectCount: number;
  revisionAttempts: number;
  revisionCorrect: number;
  revisionAccuracyPct: number | null;
  improvedCount: number;
}

export function computeRevisionDashboardSummary(
  mistakes: MistakeRecord[],
  revisionStats: RevisionStats,
  todayKey = getTodayKey()
): RevisionDashboardSummary {
  let needsReviewCount = 0;
  let dueTodayCount = 0;
  let masteredCount = 0;
  let recentlyIncorrectCount = 0;
  let improvedCount = 0;

  const recentCutoff = addDaysToKey(todayKey, -7);

  for (const m of mistakes) {
    if (m.status === 'mastered') {
      masteredCount += 1;
      improvedCount += 1;
    } else {
      needsReviewCount += 1;
      if (m.nextReviewDate <= todayKey) {
        dueTodayCount += 1;
      }
      if (m.consecutiveCorrect >= 1) {
        improvedCount += 1;
      }
    }
    if (m.date >= recentCutoff && m.status !== 'mastered') {
      recentlyIncorrectCount += 1;
    }
  }

  const revisionAccuracyPct =
    revisionStats.totalRevisionAttempts > 0
      ? Math.round(
          (revisionStats.totalRevisionCorrect /
            revisionStats.totalRevisionAttempts) *
            100
        )
      : null;

  return {
    totalTracked: mistakes.length,
    needsReviewCount,
    dueTodayCount,
    masteredCount,
    recentlyIncorrectCount,
    revisionAttempts: revisionStats.totalRevisionAttempts,
    revisionCorrect: revisionStats.totalRevisionCorrect,
    revisionAccuracyPct,
    improvedCount,
  };
}

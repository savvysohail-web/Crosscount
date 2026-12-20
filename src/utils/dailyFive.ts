import { getTechniquesByCategory } from '../data/techniques';
import { Difficulty, PlayableOperation, PlayerProfile } from '../types/game';
import {
  EASY_MUL_FACTORS,
  MED_MUL_FACTORS,
  canonicalAddKey,
  canonicalMulKey,
  createSeededRng,
  drawMulPair,
  pickSeededQuestions,
} from './math';
import { getDailyChallengeForDate, getLevelInfo, parseDateKey } from './progression';
import { generateTechniqueQuestion } from './techniquePractice';

export const DAILY_FIVE_COUNT = 5;
export const DAILY_FIVE_DRAFT_KEY = 'crosscount-daily5-draft-v1';
export const CURRENT_DAILY_FIVE_VERSION = 3 as const;
export type DailyFiveVersion = 1 | 2 | 3;

export interface DailyFiveQuestion {
  index: number;
  operation: PlayableOperation;
  difficulty: Difficulty;
  a: number;
  b: number;
  answer: number;
  key: string;
  canonicalKey: string;
  prompt: string;
  techniqueId: string;
}

export interface DailyFiveDraft {
  date: string; // YYYY-MM-DD
  difficulty: Difficulty;
  results: Array<boolean | null>; // length === DAILY_FIVE_COUNT
  elapsedSec: number;
  xpEarned?: number;
  version?: DailyFiveVersion;
}

const OP_DISTRIBUTIONS_V1: ReadonlyArray<ReadonlyArray<PlayableOperation>> = [
  ['addition', 'subtraction', 'multiplication', 'addition', 'multiplication'],
  ['addition', 'subtraction', 'multiplication', 'addition', 'subtraction'],
  ['addition', 'subtraction', 'multiplication', 'subtraction', 'multiplication'],
];

// v2: all 4 playable operations appear every single day; the 5th slot rotates fairly across days.
const OP_DISTRIBUTIONS_V2: ReadonlyArray<ReadonlyArray<PlayableOperation>> = [
  ['addition', 'subtraction', 'multiplication', 'division', 'division'],
  ['addition', 'subtraction', 'multiplication', 'division', 'addition'],
  ['addition', 'subtraction', 'multiplication', 'division', 'subtraction'],
  ['addition', 'subtraction', 'multiplication', 'division', 'multiplication'],
];

// v3: all 5 playable operations appear exactly once every single day.
const OP_DISTRIBUTIONS_V3: ReadonlyArray<ReadonlyArray<PlayableOperation>> = [
  ['addition', 'subtraction', 'multiplication', 'division', 'percentages'],
];

const SLOT_DIFFICULTIES: Record<Difficulty, ReadonlyArray<Difficulty>> = {
  0: [0, 0, 0, 0, 0],
  1: [0, 1, 1, 1, 1],
  2: [1, 1, 2, 2, 2],
};

/**
 * Picks a sensible, balanced Daily 5 base difficulty from the player's current
 * progression. Callers lock the selected tier into the in-progress draft or
 * completion record so mid-session level-ups do not reshuffle today's set.
 */
export function getDailyFiveDifficulty(profile: PlayerProfile): Difficulty {
  const level = getLevelInfo(profile.xp).level;
  const accuracy =
    profile.totalAttempted >= 20 ? profile.totalCorrect / profile.totalAttempted : 1;

  if (
    (level >= 6 && profile.totalCorrect >= 120 && accuracy >= 0.72) ||
    (profile.lastDifficulty === 2 && profile.totalCorrect >= 40 && accuracy >= 0.65)
  ) {
    return 2;
  }

  if (
    level >= 3 ||
    profile.totalCorrect >= 25 ||
    (profile.lastDifficulty >= 1 && profile.totalCorrect >= 10)
  ) {
    return 1;
  }

  return 0;
}

function buildOperationSchedule(
  rand: () => number,
  version: DailyFiveVersion
): PlayableOperation[] {
  const pool =
    version === 1
      ? OP_DISTRIBUTIONS_V1
      : version === 2
      ? OP_DISTRIBUTIONS_V2
      : OP_DISTRIBUTIONS_V3;
  const base = [...pool[Math.floor(rand() * pool.length)]];

  // Try deterministic Fisher-Yates shuffles until no two adjacent questions match.
  // With a 2/1/1/1 or 2/2/1 multiset of length 5, an alternating order always exists.
  for (let attempt = 0; attempt < 40; attempt++) {
    const candidate = [...base];
    for (let i = candidate.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      const tmp = candidate[i];
      candidate[i] = candidate[j];
      candidate[j] = tmp;
    }
    let hasAdjacent = false;
    for (let i = 1; i < candidate.length; i++) {
      if (candidate[i] === candidate[i - 1]) {
        hasAdjacent = true;
        break;
      }
    }
    if (!hasAdjacent) return candidate;
  }

  // Deterministic guaranteed-alternating fallback
  return version === 1
    ? ['addition', 'multiplication', 'subtraction', 'addition', 'multiplication']
    : version === 2
    ? ['addition', 'division', 'multiplication', 'subtraction', 'division']
    : ['addition', 'percentages', 'multiplication', 'division', 'subtraction'];
}

function drawUniqueMultiplication(
  level: Difficulty,
  rand: () => number,
  excluded: ReadonlySet<string>
): [number, number] {
  const randRange = (l: number, h: number) =>
    l + Math.floor(rand() * (h - l + 1));

  for (let guard = 0; guard < 120; guard++) {
    const pair = drawMulPair(level, randRange);
    if (!excluded.has(canonicalMulKey(pair[0], pair[1]))) {
      return pair;
    }
  }

  if (level <= 1) {
    const factors = level === 0 ? EASY_MUL_FACTORS : MED_MUL_FACTORS;
    const available: Array<[number, number]> = [];
    for (const x of factors) {
      for (const y of factors) {
        if (!excluded.has(canonicalMulKey(x, y))) {
          available.push([x, y]);
        }
      }
    }
    if (available.length > 0) {
      return available[randRange(0, available.length - 1)];
    }
  }

  return drawMulPair(level, randRange);
}

/**
 * Generates a deterministic 5-question Daily 5 set for (dateKey, baseDifficulty).
 * Version 2 mixes all four playable operations (addition, subtraction,
 * multiplication, division) with no consecutive duplicates and no canonical
 * duplicates within the set. Version 1 preserves the historical 3-operation set
 * for unfinished legacy drafts and earlier completion records.
 */
export function generateDailyFiveSet(
  dateKey: string,
  baseDifficulty: Difficulty,
  version: DailyFiveVersion = CURRENT_DAILY_FIVE_VERSION
): DailyFiveQuestion[] {
  const seedPrefix =
    version === 1 ? 'daily5-v1' : version === 2 ? 'daily5-v2' : 'daily5-v3';
  const scheduleRand = createSeededRng(`${seedPrefix}-sched-${dateKey}-d${baseDifficulty}`);
  const mulRand = createSeededRng(`${seedPrefix}-mul-${dateKey}-d${baseDifficulty}`);
  const addRand = createSeededRng(`${seedPrefix}-add-${dateKey}-d${baseDifficulty}`);
  const subRand = createSeededRng(`${seedPrefix}-sub-${dateKey}-d${baseDifficulty}`);
  const divRand = createSeededRng(`${seedPrefix}-div-${dateKey}-d${baseDifficulty}`);
  const pctRand = createSeededRng(`${seedPrefix}-pct-${dateKey}-d${baseDifficulty}`);

  const schedule = buildOperationSchedule(scheduleRand, version);
  const slotDiffs = SLOT_DIFFICULTIES[baseDifficulty];

  // Exclude today's Daily Challenge multiplication pairs so players doing both
  // sets on the same day do not get repeated sums across the two modes.
  const dailyCfg = getDailyChallengeForDate(dateKey);
  const dailyChallengePairs = pickSeededQuestions(
    `daily-${dateKey}`,
    dailyCfg.difficulty,
    dailyCfg.questionCount
  );
  const seenMulCanonical = new Set<string>(
    dailyChallengePairs.map(([x, y]) => canonicalMulKey(x, y))
  );
  const seenAddKeys = new Set<string>();
  const seenSubKeys = new Set<string>();
  const seenDivKeys = new Set<string>();
  const seenPctKeys = new Set<string>();

  const addTech = getTechniquesByCategory('addition').find(
    (t) => t.status === 'available'
  );
  const subTech = getTechniquesByCategory('subtraction').find(
    (t) => t.status === 'available'
  );
  const divTech = getTechniquesByCategory('division').find(
    (t) => t.status === 'available'
  );
  const pctTech = getTechniquesByCategory('percentages').find(
    (t) => t.status === 'available'
  );

  const questions: DailyFiveQuestion[] = [];

  for (let i = 0; i < DAILY_FIVE_COUNT; i++) {
    const op = schedule[i];
    const diff = slotDiffs[i];

    if (op === 'multiplication') {
      const [a, b] = drawUniqueMultiplication(diff, mulRand, seenMulCanonical);
      const canon = canonicalMulKey(a, b);
      seenMulCanonical.add(canon);
      questions.push({
        index: i,
        operation: 'multiplication',
        difficulty: diff,
        a,
        b,
        answer: a * b,
        key: `${a}x${b}`,
        canonicalKey: `mul:${canon}`,
        prompt: `${a} × ${b}`,
        techniqueId: 'crosswise-2digit',
      });
      continue;
    }

    if (op === 'addition' && addTech) {
      const q = generateTechniqueQuestion(addTech, diff, seenAddKeys, addRand);
      if (q) {
        const [a, b] = q.operands;
        const canon = canonicalAddKey(a, b);
        seenAddKeys.add(q.key);
        seenAddKeys.add(canon);
        questions.push({
          index: i,
          operation: 'addition',
          difficulty: diff,
          a,
          b,
          answer: q.correctAnswer,
          key: q.key,
          canonicalKey: `add:${canon}`,
          prompt: q.prompt,
          techniqueId: addTech.id,
        });
        continue;
      }
    }

    if (op === 'subtraction' && subTech) {
      const q = generateTechniqueQuestion(subTech, diff, seenSubKeys, subRand);
      if (q) {
        const [a, b] = q.operands;
        seenSubKeys.add(q.key);
        questions.push({
          index: i,
          operation: 'subtraction',
          difficulty: diff,
          a,
          b,
          answer: q.correctAnswer,
          key: q.key,
          canonicalKey: `sub:${a}-${b}`,
          prompt: q.prompt,
          techniqueId: subTech.id,
        });
        continue;
      }
    }

    if (op === 'division' && divTech) {
      const q = generateTechniqueQuestion(divTech, diff, seenDivKeys, divRand);
      if (q) {
        const [dividend, divisor] = q.operands;
        seenDivKeys.add(q.key);
        questions.push({
          index: i,
          operation: 'division',
          difficulty: diff,
          a: dividend,
          b: divisor,
          answer: q.correctAnswer,
          key: q.key,
          canonicalKey: `div:${dividend}/${divisor}`,
          prompt: q.prompt,
          techniqueId: divTech.id,
        });
        continue;
      }
    }

    if (op === 'percentages' && pctTech) {
      const q = generateTechniqueQuestion(pctTech, diff, seenPctKeys, pctRand);
      if (q) {
        const [pct, amount] = q.operands;
        seenPctKeys.add(q.key);
        questions.push({
          index: i,
          operation: 'percentages',
          difficulty: diff,
          a: pct,
          b: amount,
          answer: q.correctAnswer,
          key: q.key,
          canonicalKey: `pct:${pct}%of${amount}`,
          prompt: q.prompt,
          techniqueId: pctTech.id,
        });
        continue;
      }
    }

    // Defensive fallback if an operation technique were somehow unavailable
    const [a, b] = drawUniqueMultiplication(diff, mulRand, seenMulCanonical);
    const canon = canonicalMulKey(a, b);
    seenMulCanonical.add(canon);
    questions.push({
      index: i,
      operation: 'multiplication',
      difficulty: diff,
      a,
      b,
      answer: a * b,
      key: `${a}x${b}`,
      canonicalKey: `mul:${canon}`,
      prompt: `${a} × ${b}`,
      techniqueId: 'crosswise-2digit',
    });
  }

  return questions;
}

export function getDailyFiveAnsweredCount(
  results: ReadonlyArray<boolean | null>
): number {
  let count = 0;
  for (const r of results) {
    if (r !== null) count += 1;
  }
  return count;
}

export function clearDailyFiveDraft(): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.removeItem(DAILY_FIVE_DRAFT_KEY);
  } catch {
    // Ignore storage access errors
  }
}

export function saveDailyFiveDraft(draft: DailyFiveDraft): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(DAILY_FIVE_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Ignore quota / private browsing errors
  }
}

/**
 * Loads an active in-progress Daily 5 draft for `todayKey`.
 * Automatically discards drafts from prior days, invalid drafts, empty drafts,
 * or drafts that already have all 5 answers recorded.
 */
export function loadDailyFiveDraft(todayKey: string): DailyFiveDraft | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(DAILY_FIVE_DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      clearDailyFiveDraft();
      return null;
    }
    const obj = parsed as Record<string, unknown>;
    if (
      typeof obj.date !== 'string' ||
      !parseDateKey(obj.date) ||
      obj.date !== todayKey
    ) {
      clearDailyFiveDraft();
      return null;
    }
    if (obj.difficulty !== 0 && obj.difficulty !== 1 && obj.difficulty !== 2) {
      clearDailyFiveDraft();
      return null;
    }
    if (!Array.isArray(obj.results) || obj.results.length !== DAILY_FIVE_COUNT) {
      clearDailyFiveDraft();
      return null;
    }
    const results: Array<boolean | null> = [];
    for (const item of obj.results) {
      if (item === true || item === false || item === null) {
        results.push(item);
      } else {
        clearDailyFiveDraft();
        return null;
      }
    }
    const answered = getDailyFiveAnsweredCount(results);
    if (answered === 0 || answered >= DAILY_FIVE_COUNT) {
      clearDailyFiveDraft();
      return null;
    }
    const elapsedSec =
      typeof obj.elapsedSec === 'number' &&
      Number.isFinite(obj.elapsedSec) &&
      obj.elapsedSec >= 0
        ? Math.round(obj.elapsedSec * 10) / 10
        : 0;
    const xpEarned =
      typeof obj.xpEarned === 'number' &&
      Number.isFinite(obj.xpEarned) &&
      obj.xpEarned >= 0
        ? Math.round(obj.xpEarned)
        : 0;
    const version: DailyFiveVersion =
      obj.version === 3 ? 3 : obj.version === 2 ? 2 : 1;
    return {
      date: obj.date,
      difficulty: obj.difficulty,
      results,
      elapsedSec,
      xpEarned,
      version,
    };
  } catch {
    clearDailyFiveDraft();
    return null;
  }
}

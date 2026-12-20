import { Difficulty } from '../types/game';

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  0: 'Easy',
  1: 'Medium',
  2: 'Hard',
};

export const FIRST_LESSONS: ReadonlyArray<[number, number]> = [
  [21, 13],
  [23, 41],
  [47, 36],
];

export const FIRST_ADD_LESSONS: ReadonlyArray<[number, number]> = [
  [42, 35],
  [264, 58],
  [487, 365],
];

export const FIRST_SUB_LESSONS: ReadonlyArray<[number, number]> = [
  [86, 34],
  [245, 68],
  [742, 368],
];

export const FIRST_DIV_LESSONS: ReadonlyArray<[number, number]> = [
  [48, 6],
  [84, 7],
  [864, 9],
];

export const FIRST_PCT_LESSONS: ReadonlyArray<[number, number]> = [
  [10, 11],
  [30, 150],
  [35, 65],
];

export interface StepParts {
  hi: number[];
  lines: Array<'lR' | 'lX1' | 'lX2' | 'lL'>;
  text: string;
  plainText: string;
  carryShown: number;
  val: number;
  ask: string;
}

const rnd = (l: number, h: number): number =>
  l + Math.floor(Math.random() * (h - l + 1));

export function canonicalMulKey(a: number, b: number): string {
  return a <= b ? `${a}x${b}` : `${b}x${a}`;
}

export function canonicalAddKey(a: number, b: number): string {
  return a <= b ? `${a}+${b}` : `${b}+${a}`;
}

export function canonicalDivKey(dividend: number, divisor: number): string {
  return `${dividend}/${divisor}`;
}

export function canonicalPctKey(pct: number, amount: number): string {
  return `${pct}%of${amount}`;
}

export const EASY_MUL_FACTORS: ReadonlyArray<number> = [11, 12, 13, 21, 22, 23, 31, 32, 33];
export const MED_MUL_FACTORS: ReadonlyArray<number> = [
  11, 12, 13, 14, 15,
  21, 22, 23, 24, 25,
  31, 32, 33, 34, 35,
  41, 42, 43, 44, 45,
  51, 52, 53, 54, 55,
];

export function drawMulPair(
  level: Difficulty,
  randRange: (l: number, h: number) => number
): [number, number] {
  if (level === 0) {
    return [
      EASY_MUL_FACTORS[randRange(0, EASY_MUL_FACTORS.length - 1)],
      EASY_MUL_FACTORS[randRange(0, EASY_MUL_FACTORS.length - 1)],
    ];
  }
  if (level === 1) {
    return [
      MED_MUL_FACTORS[randRange(0, MED_MUL_FACTORS.length - 1)],
      MED_MUL_FACTORS[randRange(0, MED_MUL_FACTORS.length - 1)],
    ];
  }
  return [randRange(12, 99), randRange(12, 99)];
}

function isPairExcluded(
  x: number,
  y: number,
  prevCanonical: string | null,
  excludeKeys?: ReadonlySet<string>
): boolean {
  const canon = canonicalMulKey(x, y);
  if (prevCanonical !== null && canon === prevCanonical) return true;
  if (!excludeKeys || excludeKeys.size === 0) return false;
  return excludeKeys.has(canon) || excludeKeys.has(`${x}x${y}`);
}

/**
 * Exact preservation of CrossCount's difficulty question generator:
 * - Easy (0): tens 1-3, ones 1-3 (11..33)
 * - Medium (1): tens 1-5, ones 1-5 (11..55)
 * - Hard (2): 12-99
 * Uses canonical multiplication keys (a×b === b×a) against prev/excludeKeys
 * and falls back deterministically when the pool is small or exhausted.
 */
export function pickQuestion(
  level: Difficulty,
  prevA?: number,
  prevB?: number,
  excludeKeys?: ReadonlySet<string>
): [number, number] {
  const prevCanonical =
    typeof prevA === 'number' && typeof prevB === 'number' && prevA > 0 && prevB > 0
      ? canonicalMulKey(prevA, prevB)
      : null;

  for (let guard = 0; guard < 80; guard++) {
    const candidate = drawMulPair(level, rnd);
    if (!isPairExcluded(candidate[0], candidate[1], prevCanonical, excludeKeys)) {
      return candidate;
    }
  }

  // Deterministic full-pool scan for compact pools (Easy: 81 ordered, Medium: 625 ordered)
  if (level <= 1) {
    const factors = level === 0 ? EASY_MUL_FACTORS : MED_MUL_FACTORS;
    const available: Array<[number, number]> = [];
    const fallbackNotPrev: Array<[number, number]> = [];
    for (const x of factors) {
      for (const y of factors) {
        if (!isPairExcluded(x, y, prevCanonical, excludeKeys)) {
          available.push([x, y]);
        } else if (prevCanonical === null || canonicalMulKey(x, y) !== prevCanonical) {
          fallbackNotPrev.push([x, y]);
        }
      }
    }
    if (available.length > 0) {
      return available[rnd(0, available.length - 1)];
    }
    if (fallbackNotPrev.length > 0) {
      return fallbackNotPrev[rnd(0, fallbackNotPrev.length - 1)];
    }
  }

  // Relax exclusion set on Hard if nearly every pair was excluded, still avoiding immediate repeat
  for (let guard = 0; guard < 40; guard++) {
    const candidate = drawMulPair(level, rnd);
    if (prevCanonical === null || canonicalMulKey(candidate[0], candidate[1]) !== prevCanonical) {
      return candidate;
    }
  }
  return drawMulPair(level, rnd);
}

/**
 * Deterministic seeded PRNG (Mulberry32) for Daily & Rotating challenges
 * so every player gets the exact same daily multiplication set for a date.
 */
export function hashSeed(str: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seedStr: string): () => number {
  let a = hashSeed(seedStr) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickSeededQuestions(
  seedStr: string,
  level: Difficulty,
  count: number
): Array<[number, number]> {
  const rand = createSeededRng(seedStr);
  const randRange = (l: number, h: number) =>
    l + Math.floor(rand() * (h - l + 1));

  const pairs: Array<[number, number]> = [];
  const seenCanonical = new Set<string>();
  let prevCanonical: string | null = null;

  for (let i = 0; i < count; i++) {
    let chosen: [number, number] | null = null;

    for (let guard = 0; guard < 120; guard++) {
      const candidate = drawMulPair(level, randRange);
      const canon = canonicalMulKey(candidate[0], candidate[1]);
      if (!seenCanonical.has(canon) && canon !== prevCanonical) {
        chosen = candidate;
        break;
      }
    }

    if (!chosen && level <= 1) {
      const factors = level === 0 ? EASY_MUL_FACTORS : MED_MUL_FACTORS;
      const available: Array<[number, number]> = [];
      for (const x of factors) {
        for (const y of factors) {
          const canon = canonicalMulKey(x, y);
          if (!seenCanonical.has(canon) && canon !== prevCanonical) {
            available.push([x, y]);
          }
        }
      }
      if (available.length > 0) {
        chosen = available[randRange(0, available.length - 1)];
      }
    }

    if (!chosen) {
      // Pool exhausted (e.g. requesting more than 45 Easy canonical pairs): reset window except immediate previous
      seenCanonical.clear();
      if (prevCanonical) seenCanonical.add(prevCanonical);
      for (let guard = 0; guard < 60; guard++) {
        const candidate = drawMulPair(level, randRange);
        if (canonicalMulKey(candidate[0], candidate[1]) !== prevCanonical) {
          chosen = candidate;
          break;
        }
      }
      if (!chosen) {
        chosen = drawMulPair(level, randRange);
      }
    }

    pairs.push(chosen);
    const chosenCanon = canonicalMulKey(chosen[0], chosen[1]);
    seenCanonical.add(chosenCanon);
    prevCanonical = chosenCanon;
  }

  return pairs;
}

/**
 * Exact Vedic vertically-and-crosswise (Urdhva Tiryagbhyam) 3-step logic:
 * Step 0: q × s (right vertical)
 * Step 1: p × s + q × r + carry (crosswise)
 * Step 2: p × r + carry (left vertical)
 */
export function getStepParts(
  a: number,
  b: number,
  step: number,
  carry: number
): StepParts {
  const p = Math.floor(a / 10);
  const q = a % 10;
  const r = Math.floor(b / 10);
  const s = b % 10;
  const carrySuffix = carry ? ` + ${carry}` : '';

  const steps: StepParts[] = [
    {
      hi: [1, 3],
      lines: ['lR'],
      text: `${q} × ${s}`,
      plainText: `${q} × ${s}`,
      carryShown: 0,
      val: q * s,
      ask: 'Step 1: multiply the right digits',
    },
    {
      hi: [0, 1, 2, 3],
      lines: ['lX1', 'lX2'],
      text: `${p}×${s} + ${q}×${r}`,
      plainText: `${p}×${s} + ${q}×${r}${carrySuffix}`,
      carryShown: carry,
      val: p * s + q * r + carry,
      ask: 'Step 2: multiply crosswise, then add',
    },
    {
      hi: [0, 2],
      lines: ['lL'],
      text: `${p} × ${r}`,
      plainText: `${p} × ${r}${carrySuffix}`,
      carryShown: carry,
      val: p * r + carry,
      ask: 'Step 3: multiply the left digits',
    },
  ];

  return steps[Math.min(Math.max(step, 0), 2)];
}

export type LinearPlaceLabel = 'hundreds' | 'tens' | 'ones';

export interface LinearStepParts {
  /** Number of active guided steps for this problem (1..3, skipping no-op +0/−0 steps). */
  numPlaces: 1 | 2 | 3;
  /** Number of place-value columns displayed on the stacked board (2 or 3). */
  numCols: 2 | 3;
  hiCol: number;
  placeLabel: LinearPlaceLabel;
  nextPlaceLabel: LinearPlaceLabel | null;
  text: string;
  plainText: string;
  val: number;
  ask: string;
}

export function getLinearStepCount(a: number, b: number): 2 | 3 {
  return Math.max(String(a).length, String(b).length) >= 3 ? 3 : 2;
}

interface RawLinearStep {
  hiCol: number;
  placeLabel: LinearPlaceLabel;
  text: string;
  val: number;
}

function buildLinearSteps(
  operation: 'addition' | 'subtraction',
  a: number,
  b: number
): { numCols: 2 | 3; steps: RawLinearStep[] } {
  const numCols = getLinearStepCount(a, b);
  const places: LinearPlaceLabel[] =
    numCols === 3 ? ['hundreds', 'tens', 'ones'] : ['tens', 'ones'];
  const divisors = numCols === 3 ? [100, 10, 1] : [10, 1];
  const steps: RawLinearStep[] = [];

  if (operation === 'addition') {
    let running = 0;
    for (let i = 0; i < numCols; i++) {
      const d = divisors[i];
      const partA = Math.floor((a % (d * 10)) / d) * d;
      const partB = Math.floor((b % (d * 10)) / d) * d;

      // Skip meaningless initial +0 step (e.g. 264 + 58 -> start running total at 200)
      if (steps.length === 0 && running === 0 && (partA === 0 || partB === 0)) {
        running = partA + partB;
        continue;
      }
      // Skip middle/trailing zero-only columns (e.g. 905 + 107 tens column is 0 + 0)
      if (partA === 0 && partB === 0) {
        continue;
      }

      const val = running + partA + partB;
      let text: string;
      if (running === 0) {
        text = `${partA} + ${partB}`;
      } else if (partA > 0 && partB > 0) {
        text = `${running} + ${partA} + ${partB}`;
      } else {
        text = `${running} + ${partA || partB}`;
      }
      steps.push({ hiCol: i, placeLabel: places[i], text, val });
      running = val;
    }

    if (steps.length === 0) {
      steps.push({
        hiCol: 0,
        placeLabel: places[0],
        text: `${a} + ${b}`,
        val: a + b,
      });
    }
    return { numCols, steps };
  }

  // Subtraction: keep a whole, subtract each nonzero place value of b left to right
  let running = a;
  for (let i = 0; i < numCols; i++) {
    const d = divisors[i];
    const partB = Math.floor((b % (d * 10)) / d) * d;
    if (partB === 0) continue;
    const val = running - partB;
    steps.push({
      hiCol: i,
      placeLabel: places[i],
      text: `${running} − ${partB}`,
      val,
    });
    running = val;
  }

  if (steps.length === 0) {
    steps.push({
      hiCol: numCols - 1,
      placeLabel: places[numCols - 1],
      text: `${a} − ${b}`,
      val: a - b,
    });
  }
  return { numCols, steps };
}

export function getLinearActiveStepCount(
  operation: 'addition' | 'subtraction',
  a: number,
  b: number
): 1 | 2 | 3 {
  return buildLinearSteps(operation, a, b).steps.length as 1 | 2 | 3;
}

/**
 * Maximum digit width across the final answer and all guided intermediate
 * running totals so guided answer slots never resize mid-problem.
 */
export function getLinearMaxSlotCount(
  operation: 'addition' | 'subtraction',
  a: number,
  b: number
): number {
  const answer = operation === 'addition' ? a + b : a - b;
  const { steps } = buildLinearSteps(operation, a, b);
  let maxLen = String(Math.abs(answer)).length;
  for (const s of steps) {
    const len = String(Math.abs(s.val)).length;
    if (len > maxLen) maxLen = len;
  }
  return maxLen;
}

/**
 * Left-to-right running-total steps for Addition (Left-to-Right Addition)
 * and Subtraction (Place-Value Decomposition), omitting meaningless +0/−0 steps.
 */
export function getLinearStepParts(
  operation: 'addition' | 'subtraction',
  a: number,
  b: number,
  step: number
): LinearStepParts {
  const { numCols, steps } = buildLinearSteps(operation, a, b);
  const count = steps.length as 1 | 2 | 3;
  const idx = Math.min(Math.max(step, 0), count - 1);
  const cur = steps[idx];
  const nextPlaceLabel = idx + 1 < count ? steps[idx + 1].placeLabel : null;
  const verb = operation === 'addition' ? 'add' : 'subtract';

  return {
    numPlaces: count,
    numCols,
    hiCol: cur.hiCol,
    placeLabel: cur.placeLabel,
    nextPlaceLabel,
    text: cur.text,
    plainText: cur.text,
    val: cur.val,
    ask: `Step ${idx + 1}: ${verb} the ${cur.placeLabel}`,
  };
}

// =============================================================================
// LEFT-TO-RIGHT SHORT DIVISION — GENERATOR & STRUCTURED GUIDED STEPS
// =============================================================================

export interface DivisionStep {
  workingNumber: number;
  divisor: number;
  digit: number; // 0..9
  productUsed: number; // divisor * digit
  leftoverAfter: number; // workingNumber - productUsed (0..divisor-1)
  bringDownDigit: number | null;
  dividendStartIdx: number;
  dividendEndIdx: number;
  isFirstStep: boolean;
  stepIndex: number;
  totalSteps: number;
}

/**
 * Returns true if the quotient has a genuine interior zero digit (non-zero
 * digits on both sides, e.g. 103, 204, 1008/8=126 is false). Leading or
 * trailing zeros are never counted as inside zeros.
 */
export function hasGenuineInsideZero(n: number): boolean {
  if (!Number.isInteger(n) || n <= 0) return false;
  return /^[1-9][0-9]*0[0-9]*[1-9]$/.test(String(n));
}

function hasNoZeroDigit(n: number): boolean {
  return !String(n).includes('0');
}

// Precomputed exact [dividend, divisor] pools constructed strictly from valid
// divisor × quotient pairs so there are zero remainders, zero decimals, and
// zero rejection-sampling loops.
function buildDivisionPools() {
  const easy: Array<[number, number]> = [];
  for (let d = 2; d <= 5; d++) {
    for (let q = 3; q <= 19; q++) {
      const dividend = d * q;
      if (dividend >= 12 && dividend <= 99 && hasNoZeroDigit(q)) {
        easy.push([dividend, d]);
      }
    }
  }

  const medium: Array<[number, number]> = [];
  for (let d = 3; d <= 9; d++) {
    for (let q = 12; q <= 99; q++) {
      const dividend = d * q;
      if (dividend >= 100 && dividend <= 899 && hasNoZeroDigit(q)) {
        medium.push([dividend, d]);
      }
    }
  }

  const hardHiZero: Array<[number, number]> = [];
  const hardHiClean: Array<[number, number]> = [];
  const hardLoZero: Array<[number, number]> = [];
  const hardLoClean: Array<[number, number]> = [];

  for (let d = 2; d <= 9; d++) {
    for (let q = 10; q <= 249; q++) {
      const dividend = d * q;
      if (dividend < 100 || dividend > 1999) continue;
      const insideZero = hasGenuineInsideZero(q);
      const clean = hasNoZeroDigit(q);
      if (!insideZero && !clean) continue; // exclude trailing-zero quotients
      if (d >= 6) {
        if (insideZero) hardHiZero.push([dividend, d]);
        else hardHiClean.push([dividend, d]);
      } else {
        if (insideZero) hardLoZero.push([dividend, d]);
        else hardLoClean.push([dividend, d]);
      }
    }
  }

  return { easy, medium, hardHiZero, hardHiClean, hardLoZero, hardLoClean };
}

export const DIVISION_POOLS = buildDivisionPools();

function filterAvailablePairs(
  pool: ReadonlyArray<[number, number]>,
  prevKey: string | null,
  excludeKeys?: ReadonlySet<string>
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < pool.length; i++) {
    const pair = pool[i];
    const key = canonicalDivKey(pair[0], pair[1]);
    if (prevKey !== null && key === prevKey) continue;
    if (excludeKeys && excludeKeys.has(key)) continue;
    out.push(pair);
  }
  return out;
}

/**
 * Draws an exact division [dividend, divisor] pair for the requested difficulty:
 * - Easy (0): divisor 2–5, dividend 12–99, quotient 3–19, no zero digit in quotient.
 * - Medium (1): divisor 3–9, dividend 100–899, quotient 12–99, no zero digit in quotient.
 * - Hard (2): divisor 2–9 (~78% use 6–9), dividend 100–1999, quotient 2–3 digits (≤249),
 *   ~25% genuine inside-zero quotient, rest have no zero digits.
 */
export function drawDivPair(
  level: Difficulty,
  rng: () => number = Math.random,
  prevKey: string | null = null,
  excludeKeys?: ReadonlySet<string>
): [number, number] {
  const pickFrom = (arr: ReadonlyArray<[number, number]>): [number, number] =>
    arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];

  if (level === 0 || level === 1) {
    const pool = level === 0 ? DIVISION_POOLS.easy : DIVISION_POOLS.medium;
    const avail = filterAvailablePairs(pool, prevKey, excludeKeys);
    if (avail.length > 0) return pickFrom(avail);
    const notPrev = filterAvailablePairs(pool, prevKey);
    if (notPrev.length > 0) return pickFrom(notPrev);
    return pickFrom(pool);
  }

  // Hard: stratified draw guaranteeing >=70% divisors 6–9 (~78%) and ~25% genuine inside zeros.
  const wantHigh = rng() < 0.78;
  const wantZero = rng() < 0.25;
  const order: ReadonlyArray<ReadonlyArray<[number, number]>> = [
    wantHigh
      ? wantZero
        ? DIVISION_POOLS.hardHiZero
        : DIVISION_POOLS.hardHiClean
      : wantZero
      ? DIVISION_POOLS.hardLoZero
      : DIVISION_POOLS.hardLoClean,
    wantHigh
      ? wantZero
        ? DIVISION_POOLS.hardLoZero
        : DIVISION_POOLS.hardLoClean
      : wantZero
      ? DIVISION_POOLS.hardHiZero
      : DIVISION_POOLS.hardHiClean,
    wantHigh
      ? wantZero
        ? DIVISION_POOLS.hardHiClean
        : DIVISION_POOLS.hardHiZero
      : wantZero
      ? DIVISION_POOLS.hardLoClean
      : DIVISION_POOLS.hardLoZero,
    wantHigh
      ? wantZero
        ? DIVISION_POOLS.hardLoClean
        : DIVISION_POOLS.hardLoZero
      : wantZero
      ? DIVISION_POOLS.hardHiClean
      : DIVISION_POOLS.hardHiZero,
  ];

  for (const pool of order) {
    const avail = filterAvailablePairs(pool, prevKey, excludeKeys);
    if (avail.length > 0) return pickFrom(avail);
  }
  for (const pool of order) {
    const notPrev = filterAvailablePairs(pool, prevKey);
    if (notPrev.length > 0) return pickFrom(notPrev);
  }
  return pickFrom(DIVISION_POOLS.hardHiClean);
}

export function pickDivisionQuestion(
  level: Difficulty,
  prevDividend?: number,
  prevDivisor?: number,
  excludeKeys?: ReadonlySet<string>,
  rng: () => number = Math.random
): [number, number] {
  const prevKey =
    typeof prevDividend === 'number' &&
    typeof prevDivisor === 'number' &&
    prevDividend > 0 &&
    prevDivisor > 0
      ? canonicalDivKey(prevDividend, prevDivisor)
      : null;
  return drawDivPair(level, rng, prevKey, excludeKeys);
}

export function pickSeededDivisionQuestions(
  seedStr: string,
  level: Difficulty,
  count: number
): Array<[number, number]> {
  const rng = createSeededRng(seedStr);
  const out: Array<[number, number]> = [];
  const seen = new Set<string>();
  let prevKey: string | null = null;
  for (let i = 0; i < count; i++) {
    const pair = drawDivPair(level, rng, prevKey, seen);
    const key = canonicalDivKey(pair[0], pair[1]);
    out.push(pair);
    seen.add(key);
    prevKey = key;
  }
  return out;
}

/**
 * Builds the exact left-to-right Short Division steps for an exact integer
 * division problem `dividend ÷ divisor`.
 * - Starts with the smallest left-to-right prefix >= divisor (no leading 0 slot).
 * - Each step yields one quotient digit (0..9), 1×1 product, and leftover < divisor.
 * - Joining all step digits equals String(dividend / divisor).
 */
export function buildDivisionSteps(dividend: number, divisor: number): DivisionStep[] {
  if (
    !Number.isInteger(dividend) ||
    !Number.isInteger(divisor) ||
    dividend <= 0 ||
    divisor < 2 ||
    divisor > 9 ||
    dividend % divisor !== 0
  ) {
    return [];
  }

  const digits = String(dividend).split('').map(Number);
  if (digits.length === 0) return [];

  let endIdx = 0;
  let working = digits[0];
  while (working < divisor && endIdx + 1 < digits.length) {
    endIdx += 1;
    working = working * 10 + digits[endIdx];
  }

  const steps: DivisionStep[] = [];
  let startIdx = 0;
  let idx = endIdx;

  while (idx < digits.length) {
    const digit = Math.floor(working / divisor);
    const productUsed = divisor * digit;
    const leftoverAfter = working - productUsed;
    const bringDownDigit = idx + 1 < digits.length ? digits[idx + 1] : null;

    steps.push({
      workingNumber: working,
      divisor,
      digit,
      productUsed,
      leftoverAfter,
      bringDownDigit,
      dividendStartIdx: startIdx,
      dividendEndIdx: idx,
      isFirstStep: steps.length === 0,
      stepIndex: steps.length,
      totalSteps: 0,
    });

    if (bringDownDigit === null) break;
    working = leftoverAfter * 10 + bringDownDigit;
    startIdx = idx + 1;
    idx += 1;
  }

  const total = steps.length;
  for (let i = 0; i < total; i++) {
    steps[i].totalSteps = total;
  }
  return steps;
}

export function getDivisionStepParts(
  dividend: number,
  divisor: number,
  stepIdx: number
): DivisionStep | null {
  const steps = buildDivisionSteps(dividend, divisor);
  if (steps.length === 0) return null;
  return steps[Math.min(Math.max(stepIdx, 0), steps.length - 1)];
}

export function validateDivisionStepDigit(
  dividend: number,
  divisor: number,
  stepIdx: number,
  rawDigit: string
): boolean {
  if (!/^[0-9]$/.test(rawDigit)) return false;
  const steps = buildDivisionSteps(dividend, divisor);
  const step = steps[stepIdx];
  if (!step) return false;
  return Number(rawDigit) === step.digit;
}

export function validateDivisionAnswer(
  dividend: number,
  divisor: number,
  rawInput: string
): boolean {
  if (typeof rawInput !== 'string') return false;
  const trimmed = rawInput.trim();
  if (!/^[1-9][0-9]*$/.test(trimmed)) return false;
  if (
    !Number.isSafeInteger(dividend) ||
    !Number.isSafeInteger(divisor) ||
    dividend <= 0 ||
    divisor < 2 ||
    divisor > 9 ||
    dividend % divisor !== 0
  ) {
    return false;
  }
  const submitted = Number(trimmed);
  if (!Number.isSafeInteger(submitted) || submitted <= 0) return false;
  return submitted === dividend / divisor;
}

// =============================================================================
// PERCENTAGES (BUILD FROM 10% AND 5%) — EXACT INTEGER HUNDREDTHS ENGINE
// =============================================================================

export type PercentageStepKind = 'ten_pct' | 'tens_part' | 'five_pct' | 'total';

export interface PercentageStep {
  label: string;
  expression: string;
  value: number;
  valueHundredths: number;
  formattedValue: string;
  kind: PercentageStepKind;
  stepIndex: number;
  totalSteps: number;
  tenPct: number;
  tenPctHundredths: number;
  fivePct: number;
  fivePctHundredths: number;
  runningTotalBefore: number;
  runningTotalBeforeHundredths: number;
  runningTotalAfter: number;
  runningTotalAfterHundredths: number;
}

/**
 * Formats an exact non-negative integer hundredths value with no unnecessary trailing zeros:
 * 650 -> "6.5", 6000 -> "60", 55 -> "0.55", 2275 -> "22.75", 0 -> "0".
 */
export function formatHundredths(hundredths: number): string {
  if (!Number.isSafeInteger(hundredths)) return '0';
  const sign = hundredths < 0 ? '-' : '';
  const abs = Math.abs(hundredths);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  if (frac === 0) return `${sign}${whole}`;
  if (frac % 10 === 0) return `${sign}${whole}.${frac / 10}`;
  return `${sign}${whole}.${String(frac).padStart(2, '0')}`;
}

export function hundredthsToNumber(hundredths: number): number {
  return Number(formatHundredths(hundredths));
}

/**
 * Formats a percentage answer/number cleanly (up to 2 decimals, no trailing zeros)
 * using integer hundredths where safe.
 */
export function formatPercentageNumber(value: number): string {
  if (!Number.isFinite(value)) return '0';
  return formatHundredths(Math.round(value * 100));
}

/**
 * Strictly parses a non-negative whole number or decimal with at most 2 decimal places
 * into exact integer hundredths. Treats "6.50" and "6.5" identically (650).
 * Rejects empty, negative, leading zeros like "05", >2 decimal places, trailing ".",
 * leading ".", letters, symbols, or multiple dots.
 */
export function parseExactHundredths(rawInput: string): number | null {
  if (typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!/^(?:0|[1-9][0-9]*)(?:\.[0-9]{1,2})?$/.test(trimmed)) return null;
  const dotIdx = trimmed.indexOf('.');
  if (dotIdx === -1) {
    const whole = Number(trimmed);
    if (!Number.isSafeInteger(whole)) return null;
    const result = whole * 100;
    return Number.isSafeInteger(result) ? result : null;
  }
  const wholeStr = trimmed.slice(0, dotIdx);
  const fracStr = trimmed.slice(dotIdx + 1);
  const whole = Number(wholeStr);
  const frac = fracStr.length === 1 ? Number(fracStr) * 10 : Number(fracStr);
  if (!Number.isSafeInteger(whole) || !Number.isSafeInteger(frac)) return null;
  const result = whole * 100 + frac;
  return Number.isSafeInteger(result) ? result : null;
}

/**
 * Exact decimal keypad entry helper (Percentages only).
 * Enforces: single decimal point, at most 2 digits after ".",
 * "." on empty produces "0.", no leading zeros like "05", and delete pops 1 char.
 * Returns null if the keypress should be ignored.
 */
export function applyDecimalInput(
  current: string,
  key: string,
  maxLength = 8
): string | null {
  if (key === 'del') {
    return current.length > 0 ? current.slice(0, -1) : null;
  }
  if (key === '.') {
    if (current.includes('.')) return null;
    if (current.length === 0) return '0.';
    if (current.length + 1 > maxLength) return null;
    return `${current}.`;
  }
  if (!/^[0-9]$/.test(key)) return null;
  const dotIdx = current.indexOf('.');
  if (dotIdx !== -1) {
    const fracLen = current.length - dotIdx - 1;
    if (fracLen >= 2) return null;
    if (current.length + 1 > maxLength) return null;
    return `${current}${key}`;
  }
  if (current === '0') {
    return key === '0' ? null : key;
  }
  if (current.length + 1 > maxLength) return null;
  return `${current}${key}`;
}

export function isValidPercentagePair(pct: number, amount: number): boolean {
  return (
    Number.isSafeInteger(pct) &&
    Number.isSafeInteger(amount) &&
    pct >= 5 &&
    pct <= 95 &&
    pct % 5 === 0 &&
    amount > 0
  );
}

/**
 * Exact final answer in integer hundredths for (pct% of amount).
 * Since pct and amount are integers, (pct * amount) / 100 is always exactly
 * `pct * amount` hundredths.
 */
export function pctAmountHundredths(pct: number, amount: number): number {
  return pct * amount;
}

export function pctAmountToNumber(pct: number, amount: number): number {
  return hundredthsToNumber(pct * amount);
}

// Precomputed exact [pct, amount] pools constructed directly from the full ranges:
// - Easy:   pct ∈ {10, 20, 30, 40, 50}, amount ∈ 10..200  (5 × 191 = 955)
// - Medium: pct ∈ {5, 10, ..., 95},     amount ∈ 20..400  (19 × 381 = 7,239)
// - Hard:   pct ∈ {5, 10, ..., 95},     amount ∈ 100..1000 (19 × 901 = 17,119)
//           split into hardFive (10 × 901 = 9,010) and hardTen (9 × 901 = 8,109).
function buildPercentagePools() {
  const easy: Array<[number, number]> = [];
  for (const pct of [10, 20, 30, 40, 50]) {
    for (let amount = 10; amount <= 200; amount += 1) {
      easy.push([pct, amount]);
    }
  }

  const medium: Array<[number, number]> = [];
  for (let pct = 5; pct <= 95; pct += 5) {
    for (let amount = 20; amount <= 400; amount += 1) {
      medium.push([pct, amount]);
    }
  }

  const hardFive: Array<[number, number]> = [];
  const hardTen: Array<[number, number]> = [];
  for (let pct = 5; pct <= 95; pct += 5) {
    for (let amount = 100; amount <= 1000; amount += 1) {
      if (pct % 10 === 5) hardFive.push([pct, amount]);
      else hardTen.push([pct, amount]);
    }
  }

  return { easy, medium, hardFive, hardTen };
}

export const PERCENTAGE_POOLS = buildPercentagePools();

function filterAvailablePctPairs(
  pool: ReadonlyArray<[number, number]>,
  prevKey: string | null,
  excludeKeys?: ReadonlySet<string>
): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (let i = 0; i < pool.length; i++) {
    const pair = pool[i];
    const key = canonicalPctKey(pair[0], pair[1]);
    if (prevKey !== null && key === prevKey) continue;
    if (excludeKeys && excludeKeys.has(key)) continue;
    out.push(pair);
  }
  return out;
}

/**
 * Draws an exact percentage [pct, amount] pair for the requested difficulty:
 * - Easy (0):   uniform from {10,20,30,40,50} × (10..200) [955 pairs].
 * - Medium (1): uniform from {5,10,...,95} × (20..400) [7,239 pairs].
 * - Hard (2):   two-stage draw from {5,10,...,95} × (100..1000) [17,119 pairs]:
 *               60% chance "ends in 5" group, 40% chance "ends in 0" group,
 *               then uniform within that group.
 */
export function drawPctPair(
  level: Difficulty,
  rng: () => number = Math.random,
  prevKey: string | null = null,
  excludeKeys?: ReadonlySet<string>
): [number, number] {
  const pickFrom = (arr: ReadonlyArray<[number, number]>): [number, number] =>
    arr[Math.min(arr.length - 1, Math.floor(rng() * arr.length))];

  if (level === 0 || level === 1) {
    const pool = level === 0 ? PERCENTAGE_POOLS.easy : PERCENTAGE_POOLS.medium;
    const avail = filterAvailablePctPairs(pool, prevKey, excludeKeys);
    if (avail.length > 0) return pickFrom(avail);
    const notPrev = filterAvailablePctPairs(pool, prevKey);
    if (notPrev.length > 0) return pickFrom(notPrev);
    return pickFrom(pool);
  }

  // Hard: two-stage 60% ends-in-5 / 40% ends-in-0 weighting.
  const wantFive = rng() < 0.6;
  const order: ReadonlyArray<ReadonlyArray<[number, number]>> = wantFive
    ? [PERCENTAGE_POOLS.hardFive, PERCENTAGE_POOLS.hardTen]
    : [PERCENTAGE_POOLS.hardTen, PERCENTAGE_POOLS.hardFive];

  for (const pool of order) {
    const avail = filterAvailablePctPairs(pool, prevKey, excludeKeys);
    if (avail.length > 0) return pickFrom(avail);
  }
  for (const pool of order) {
    const notPrev = filterAvailablePctPairs(pool, prevKey);
    if (notPrev.length > 0) return pickFrom(notPrev);
  }
  return pickFrom(PERCENTAGE_POOLS.hardFive);
}

export function pickPercentageQuestion(
  level: Difficulty,
  prevPct?: number,
  prevAmount?: number,
  excludeKeys?: ReadonlySet<string>,
  rng: () => number = Math.random
): [number, number] {
  const prevKey =
    typeof prevPct === 'number' &&
    typeof prevAmount === 'number' &&
    prevPct > 0 &&
    prevAmount > 0
      ? canonicalPctKey(prevPct, prevAmount)
      : null;
  return drawPctPair(level, rng, prevKey, excludeKeys);
}

export function pickSeededPercentageQuestions(
  seedStr: string,
  level: Difficulty,
  count: number
): Array<[number, number]> {
  const rng = createSeededRng(seedStr);
  const out: Array<[number, number]> = [];
  const seen = new Set<string>();
  let prevKey: string | null = null;
  for (let i = 0; i < count; i++) {
    const pair = drawPctPair(level, rng, prevKey, seen);
    const key = canonicalPctKey(pair[0], pair[1]);
    out.push(pair);
    seen.add(key);
    prevKey = key;
  }
  return out;
}

/**
 * Builds the exact structured steps for the single Percentages method:
 * Build from 10% and 5%, computed strictly in integer hundredths.
 * - Step 1: 10% of N = N × 10 hundredths
 * - If tens digit >= 1 (and not pure 10%): tens × (10%) -> running total
 * - If pct ends in 5: 5% = half of 10% = N × 5 hundredths,
 *   then (if tens >= 1) add tensPart + 5%
 * The final step's valueHundredths always equals pct * amount exactly.
 */
export function buildPercentageSteps(pct: number, amount: number): PercentageStep[] {
  if (!isValidPercentagePair(pct, amount)) return [];

  const tenPctHundredths = amount * 10;
  const tens = Math.floor(pct / 10);
  const hasFive = pct % 10 === 5;
  const fivePctHundredths = hasFive ? amount * 5 : 0;

  const tenPctStr = formatHundredths(tenPctHundredths);
  const tenPctNum = hundredthsToNumber(tenPctHundredths);
  const fivePctNum = hundredthsToNumber(fivePctHundredths);

  const raw: Array<Omit<PercentageStep, 'stepIndex' | 'totalSteps'>> = [];

  // Step 1: Always find 10% first (divide by 10)
  const onlyTen = tens === 1 && !hasFive;
  raw.push({
    label: 'Step 1',
    expression: `10% of ${amount}`,
    value: tenPctNum,
    valueHundredths: tenPctHundredths,
    formattedValue: tenPctStr,
    kind: 'ten_pct',
    tenPct: tenPctNum,
    tenPctHundredths,
    fivePct: fivePctNum,
    fivePctHundredths,
    runningTotalBefore: 0,
    runningTotalBeforeHundredths: 0,
    runningTotalAfter: onlyTen ? tenPctNum : 0,
    runningTotalAfterHundredths: onlyTen ? tenPctHundredths : 0,
  });

  if (onlyTen) {
    // 10% of N is already complete after finding 10%
  } else if (tens === 0 && hasFive) {
    // e.g. 5% of 11: skip tens part, take half of 10%
    const fiveStr = formatHundredths(fivePctHundredths);
    raw.push({
      label: `Step ${raw.length + 1}`,
      expression: `5%: half of ${tenPctStr}`,
      value: fivePctNum,
      valueHundredths: fivePctHundredths,
      formattedValue: fiveStr,
      kind: 'five_pct',
      tenPct: tenPctNum,
      tenPctHundredths,
      fivePct: fivePctNum,
      fivePctHundredths,
      runningTotalBefore: 0,
      runningTotalBeforeHundredths: 0,
      runningTotalAfter: fivePctNum,
      runningTotalAfterHundredths: fivePctHundredths,
    });
  } else {
    const tensPartHundredths = tens * tenPctHundredths;
    const tensPartNum = hundredthsToNumber(tensPartHundredths);
    const tensPartStr = formatHundredths(tensPartHundredths);
    raw.push({
      label: `Step ${raw.length + 1}`,
      expression: `${tens} × ${tenPctStr}`,
      value: tensPartNum,
      valueHundredths: tensPartHundredths,
      formattedValue: tensPartStr,
      kind: 'tens_part',
      tenPct: tenPctNum,
      tenPctHundredths,
      fivePct: fivePctNum,
      fivePctHundredths,
      runningTotalBefore: 0,
      runningTotalBeforeHundredths: 0,
      runningTotalAfter: tensPartNum,
      runningTotalAfterHundredths: tensPartHundredths,
    });

    if (hasFive) {
      const fiveStr = formatHundredths(fivePctHundredths);
      const totalHundredths = tensPartHundredths + fivePctHundredths;
      const totalNum = hundredthsToNumber(totalHundredths);
      const totalStr = formatHundredths(totalHundredths);
      raw.push({
        label: `Step ${raw.length + 1}`,
        expression: `add 5%: half of ${tenPctStr}`,
        value: fivePctNum,
        valueHundredths: fivePctHundredths,
        formattedValue: fiveStr,
        kind: 'five_pct',
        tenPct: tenPctNum,
        tenPctHundredths,
        fivePct: fivePctNum,
        fivePctHundredths,
        runningTotalBefore: tensPartNum,
        runningTotalBeforeHundredths: tensPartHundredths,
        runningTotalAfter: tensPartNum,
        runningTotalAfterHundredths: tensPartHundredths,
      });
      raw.push({
        label: `Step ${raw.length + 1}`,
        expression: `${tensPartStr} + ${fiveStr}`,
        value: totalNum,
        valueHundredths: totalHundredths,
        formattedValue: totalStr,
        kind: 'total',
        tenPct: tenPctNum,
        tenPctHundredths,
        fivePct: fivePctNum,
        fivePctHundredths,
        runningTotalBefore: tensPartNum,
        runningTotalBeforeHundredths: tensPartHundredths,
        runningTotalAfter: totalNum,
        runningTotalAfterHundredths: totalHundredths,
      });
    }
  }

  const totalSteps = raw.length;
  return raw.map((item, idx) => ({
    ...item,
    stepIndex: idx,
    totalSteps,
  }));
}

export function getPercentageStepParts(
  pct: number,
  amount: number,
  stepIdx: number
): PercentageStep | null {
  const steps = buildPercentageSteps(pct, amount);
  if (steps.length === 0) return null;
  return steps[Math.min(Math.max(stepIdx, 0), steps.length - 1)];
}

export function validatePercentageStepValue(
  pct: number,
  amount: number,
  stepIdx: number,
  rawInput: string
): boolean {
  const submittedHundredths = parseExactHundredths(rawInput);
  if (submittedHundredths === null || submittedHundredths <= 0) return false;
  const steps = buildPercentageSteps(pct, amount);
  const step = steps[stepIdx];
  if (!step) return false;
  return submittedHundredths === step.valueHundredths;
}

export function validatePercentageAnswer(
  pct: number,
  amount: number,
  rawInput: string
): boolean {
  const submittedHundredths = parseExactHundredths(rawInput);
  if (submittedHundredths === null || submittedHundredths <= 0) return false;
  if (!isValidPercentagePair(pct, amount)) return false;
  const expectedHundredths = pctAmountHundredths(pct, amount);
  if (!Number.isSafeInteger(expectedHundredths) || expectedHundredths <= 0) return false;
  return submittedHundredths === expectedHundredths;
}

import {
  LEARNING_CATEGORIES,
  TechniqueDef,
  TECHNIQUES,
  getTechniquesByCategory,
} from '../data/techniques';
import {
  Difficulty,
  TechniqueMasteryStatus,
  TechniqueProgress,
  TopicId,
} from '../types/game';
import {
  buildDivisionSteps,
  buildPercentageSteps,
  canonicalAddKey,
  canonicalDivKey,
  canonicalMulKey,
  canonicalPctKey,
  getStepParts,
  isValidPercentagePair,
  parseExactHundredths,
  pctAmountToNumber,
  pickDivisionQuestion,
  pickPercentageQuestion,
  pickQuestion,
} from './math';

export interface TechniqueQuestion {
  id: string;
  key: string;
  prompt: string;
  operands: [number, number];
  correctAnswer: number;
  explanationSteps: string[];
}

const randInt = (min: number, max: number): number =>
  min + Math.floor(Math.random() * (max - min + 1));

function explainCrosswise(a: number, b: number): string[] {
  const s1 = getStepParts(a, b, 0, 0);
  const c1 = Math.floor(s1.val / 10);
  const d1 = s1.val % 10;

  const s2 = getStepParts(a, b, 1, c1);
  const c2 = Math.floor(s2.val / 10);
  const d2 = s2.val % 10;

  const s3 = getStepParts(a, b, 2, c2);

  return [
    `Right digits: ${s1.plainText} = ${s1.val} → write ${d1}${
      c1 > 0 ? `, carry ${c1}` : ''
    }`,
    `Crosswise: ${s2.plainText} = ${s2.val} → write ${d2}${
      c2 > 0 ? `, carry ${c2}` : ''
    }`,
    `Left digits: ${s3.plainText} = ${s3.val} → final ${a * b}`,
  ];
}

function explainMul11(n: number): string[] {
  if (n < 100) {
    const a = Math.floor(n / 10);
    const b = n % 10;
    const mid = a + b;
    if (mid < 10) {
      return [
        `Split digits of ${n}: ${a} _ ${b}`,
        `Add middle digits: ${a} + ${b} = ${mid}`,
        `Place ${mid} between ${a} and ${b} → ${n * 11}`,
      ];
    }
    const midUnit = mid % 10;
    const carry = Math.floor(mid / 10);
    return [
      `Split digits of ${n}: ${a} _ ${b}`,
      `Sum digits: ${a} + ${b} = ${mid} → write ${midUnit}, carry ${carry}`,
      `Add carry to left digit: ${a} + ${carry} = ${a + carry} → ${n * 11}`,
    ];
  }

  // 3-digit n × 11 moving right-to-left
  const a = Math.floor(n / 100);
  const b = Math.floor((n % 100) / 10);
  const c = n % 10;
  const s1 = b + c;
  const d1 = s1 % 10;
  const carry1 = Math.floor(s1 / 10);
  const s2 = a + b + carry1;
  const d2 = s2 % 10;
  const carry2 = Math.floor(s2 / 10);

  return [
    `Keep ones digit ${c}; add right pair ${b} + ${c} = ${s1} → write ${d1}${
      carry1 > 0 ? `, carry ${carry1}` : ''
    }`,
    `Add left pair ${a} + ${b}${carry1 > 0 ? ` + ${carry1}` : ''} = ${s2} → write ${d2}${
      carry2 > 0 ? `, carry ${carry2}` : ''
    }`,
    `Leading digit: ${a}${carry2 > 0 ? ` + ${carry2} = ${a + carry2}` : ''} → final ${
      n * 11
    }`,
  ];
}

function explainMul5(n: number): string[] {
  if (n % 2 === 0) {
    const half = n / 2;
    return [
      `${n} is even, so halve it: ${n} ÷ 2 = ${half}`,
      `Multiply by 10 (append 0): ${half} × 10 = ${n * 5}`,
    ];
  }
  const evenPart = n - 1;
  const half = evenPart / 2;
  return [
    `${n} is odd: step down 1 to ${evenPart} and halve (${evenPart} ÷ 2 = ${half})`,
    `Append 5 for the remaining 1 × 5: ${half} × 10 + 5 = ${n * 5}`,
  ];
}

function explainMul25(n: number): string[] {
  const q = Math.floor(n / 4);
  const r = n % 4;
  const remPart = r * 25;
  return [
    `Divide ${n} by 4: ${n} ÷ 4 = ${q} with remainder ${r}`,
    `Scale quotient by 100: ${q} × 100 = ${q * 100}`,
    r === 0
      ? `Remainder is 0 → final ${n * 25}`
      : `Add remainder × 25 (${r} × 25 = ${remPart}): ${q * 100} + ${remPart} = ${
          n * 25
        }`,
  ];
}

function explainAddLtr(a: number, b: number): string[] {
  const numCols = Math.max(String(a).length, String(b).length) >= 3 ? 3 : 2;
  const places = numCols === 3 ? ['hundreds', 'tens', 'ones'] : ['tens', 'ones'];
  const divisors = numCols === 3 ? [100, 10, 1] : [10, 1];
  const steps: string[] = [];
  let running = 0;

  for (let i = 0; i < numCols; i++) {
    const d = divisors[i];
    const place = places[i];
    const partA = Math.floor((a % (d * 10)) / d) * d;
    const partB = Math.floor((b % (d * 10)) / d) * d;

    if (steps.length === 0 && running === 0 && (partA === 0 || partB === 0)) {
      running = partA + partB;
      continue;
    }
    if (partA === 0 && partB === 0) {
      continue;
    }

    const next = running + partA + partB;
    const prefix =
      steps.length === 0 && running > 0
        ? `Add ${place} (starting from ${running})`
        : `Add ${place}`;
    if (running === 0) {
      steps.push(`${prefix}: ${partA} + ${partB} = ${next}`);
    } else if (partA > 0 && partB > 0) {
      steps.push(`${prefix}: ${running} + ${partA} + ${partB} = ${next}`);
    } else {
      steps.push(`${prefix}: ${running} + ${partA || partB} = ${next}`);
    }
    running = next;
  }

  if (steps.length === 0) {
    steps.push(`Add directly: ${a} + ${b} = ${a + b}`);
  }
  if (steps.length === 1) {
    steps.push(`Remaining digits are 0 → final ${a + b}`);
  }
  return steps;
}

function explainSubPlaceValue(a: number, b: number): string[] {
  const numCols = Math.max(String(a).length, String(b).length) >= 3 ? 3 : 2;
  const places = numCols === 3 ? ['hundreds', 'tens', 'ones'] : ['tens', 'ones'];
  const divisors = numCols === 3 ? [100, 10, 1] : [10, 1];
  const steps: string[] = [];
  let running = a;

  for (let i = 0; i < numCols; i++) {
    const d = divisors[i];
    const place = places[i];
    const partB = Math.floor((b % (d * 10)) / d) * d;
    if (partB === 0) continue;
    const next = running - partB;
    steps.push(`Subtract ${place}: ${running} − ${partB} = ${next}`);
    running = next;
  }

  if (steps.length === 0) {
    steps.push(`Subtract directly: ${a} − ${b} = ${a - b}`);
  }
  if (steps.length === 1) {
    steps.push(`No remaining digits to subtract → final ${a - b}`);
  }
  return steps;
}

interface RoundTarget {
  rounded: number;
  absDelta: number;
  direction: 'up' | 'down';
  isHundred: boolean;
}

function findRoundAddTarget(n: number): RoundTarget | null {
  if (n % 10 === 0) return null;
  if (n >= 100) {
    const rem100 = n % 100;
    if (rem100 >= 1 && rem100 <= 4) {
      return {
        rounded: n - rem100,
        absDelta: rem100,
        direction: 'down',
        isHundred: true,
      };
    }
    if (rem100 >= 96) {
      const diff = 100 - rem100;
      return {
        rounded: n + diff,
        absDelta: diff,
        direction: 'up',
        isHundred: true,
      };
    }
  }
  const rem10 = n % 10;
  if (rem10 >= 1 && rem10 <= 4) {
    return {
      rounded: n - rem10,
      absDelta: rem10,
      direction: 'down',
      isHundred: false,
    };
  }
  if (rem10 >= 6 && rem10 <= 9) {
    const diff = 10 - rem10;
    return {
      rounded: n + diff,
      absDelta: diff,
      direction: 'up',
      isHundred: false,
    };
  }
  return null;
}

function explainAddRound(a: number, b: number): string[] {
  const tA = findRoundAddTarget(a);
  const tB = findRoundAddTarget(b);

  let pivot = a;
  let partner = b;
  let target = tA;

  if (!tA && tB) {
    pivot = b;
    partner = a;
    target = tB;
  } else if (tA && tB) {
    const preferB =
      (!tA.isHundred && tB.isHundred) ||
      (tA.isHundred === tB.isHundred && tB.absDelta < tA.absDelta);
    if (preferB) {
      pivot = b;
      partner = a;
      target = tB;
    }
  }

  if (!target) {
    return explainAddLtr(a, b);
  }

  const { rounded, absDelta, direction } = target;
  const roundSum = rounded + partner;
  const total = a + b;

  if (direction === 'up') {
    return [
      `Round ${pivot} up to ${rounded}: ${pivot} + ${absDelta} = ${rounded}`,
      `Add the round number: ${rounded} + ${partner} = ${roundSum}`,
      `Subtract the extra ${absDelta}: ${roundSum} − ${absDelta} = ${total}`,
    ];
  }

  return [
    `Round ${pivot} down to ${rounded}: ${pivot} − ${absDelta} = ${rounded}`,
    `Add the round number: ${rounded} + ${partner} = ${roundSum}`,
    `Add back the ${absDelta} held back: ${roundSum} + ${absDelta} = ${total}`,
  ];
}

function findRoundUpSubTarget(b: number): { rounded: number; k: number } | null {
  if (b <= 0) return null;
  if (b >= 100) {
    const rem100 = b % 100;
    if (rem100 >= 96) {
      const k = 100 - rem100;
      return { rounded: b + k, k };
    }
  }
  const rem10 = b % 10;
  if (rem10 >= 6 && rem10 <= 9) {
    const k = 10 - rem10;
    return { rounded: b + k, k };
  }
  return null;
}

function explainSubRoundUp(a: number, b: number): string[] {
  const target = findRoundUpSubTarget(b);
  if (!target) {
    return [`Subtract directly: ${a} − ${b} = ${a - b}`];
  }
  const { rounded, k } = target;
  const afterRound = a - rounded;
  const finalAns = a - b;
  return [
    `Round ${b} up to ${rounded}: ${b} + ${k} = ${rounded}`,
    `Subtract the round number: ${a} − ${rounded} = ${afterRound}`,
    `Add back the ${k} overshoot: ${afterRound} + ${k} = ${finalAns}`,
  ];
}

function explainSubComplement(n: number, x: number): string[] {
  const width = String(n).length - 1;
  const padded = String(x).padStart(width, '0');
  let lastNonZeroIdx = -1;
  for (let i = padded.length - 1; i >= 0; i--) {
    if (padded[i] !== '0') {
      lastNonZeroIdx = i;
      break;
    }
  }

  const steps: string[] = [];
  if (String(x).length < width) {
    steps.push(`Pad ${x} with leading zeros to ${width} digits: ${padded}`);
  } else {
    steps.push(`Read ${width} digits of ${x}: ${padded.split('').join(' | ')}`);
  }

  for (let i = 0; i <= lastNonZeroIdx; i++) {
    const d = Number(padded[i]);
    if (i < lastNonZeroIdx) {
      steps.push(`Digit ${i + 1} (${d}) from 9: 9 − ${d} = ${9 - d}`);
    } else {
      steps.push(`Last non-zero digit (${d}) from 10: 10 − ${d} = ${10 - d}`);
    }
  }

  const trailingZeroCount = width - 1 - lastNonZeroIdx;
  if (trailingZeroCount > 0) {
    steps.push(
      trailingZeroCount === 1
        ? 'Trailing zero stays 0'
        : `Trailing ${trailingZeroCount} zeros stay 0`
    );
  }

  steps.push(`Combine digits: ${n} − ${x} = ${n - x}`);
  return steps;
}

export function explainShortDivision(dividend: number, divisor: number): string[] {
  const steps = buildDivisionSteps(dividend, divisor);
  if (steps.length === 0) return [`${dividend} ÷ ${divisor}`];
  const quotient = dividend / divisor;
  const lines = steps.map((s, idx) => {
    const base =
      s.isFirstStep && s.dividendEndIdx > s.dividendStartIdx
        ? `Start with ${s.workingNumber} (first digit < ${divisor}): ${s.workingNumber} ÷ ${divisor} = ${s.digit} (${divisor} × ${s.digit} = ${s.productUsed}), left over ${s.leftoverAfter}`
        : s.workingNumber < divisor
        ? `Step ${idx + 1}: ${s.workingNumber} < ${divisor}, write 0 and keep ${s.leftoverAfter} left over`
        : `Step ${idx + 1}: ${s.workingNumber} ÷ ${divisor} = ${s.digit} (${divisor} × ${s.digit} = ${s.productUsed}), left over ${s.leftoverAfter}`;
    return s.bringDownDigit !== null
      ? `${base}. Join ${s.bringDownDigit} → ${s.leftoverAfter * 10 + s.bringDownDigit}`
      : base;
  });
  lines.push(`Check by multiplying: ${divisor} × ${quotient} = ${dividend}`);
  return lines;
}

export function explainPct10And5(pct: number, amount: number): string[] {
  const steps = buildPercentageSteps(pct, amount);
  if (steps.length === 0) return [`${pct}% of ${amount}`];
  return steps.map((s) => `${s.label}: ${s.expression} = ${s.formattedValue}`);
}

export function explainQuestionForTechnique(
  techniqueId: string | null | undefined,
  operands: [number, number]
): string[] | null {
  const [a, b] = operands;
  if (techniqueId === 'crosswise-2digit') {
    if (a >= 10 && a <= 99 && b >= 10 && b <= 99) {
      return explainCrosswise(a, b);
    }
    return null;
  }
  if (techniqueId === 'mul-by-11') {
    return b === 11 ? explainMul11(a) : a === 11 ? explainMul11(b) : null;
  }
  if (techniqueId === 'mul-by-5') {
    return b === 5 ? explainMul5(a) : a === 5 ? explainMul5(b) : null;
  }
  if (techniqueId === 'mul-by-25') {
    return b === 25 ? explainMul25(a) : a === 25 ? explainMul25(b) : null;
  }
  if (techniqueId === 'add-left-to-right') {
    return a > 0 && b > 0 ? explainAddLtr(a, b) : null;
  }
  if (techniqueId === 'add-round-compensate') {
    return a > 0 && b > 0 ? explainAddRound(a, b) : null;
  }
  if (techniqueId === 'sub-place-value') {
    return a >= b && a > 0 && b > 0 ? explainSubPlaceValue(a, b) : null;
  }
  if (techniqueId === 'sub-round-up-fix') {
    return a > b && b > 0 ? explainSubRoundUp(a, b) : null;
  }
  if (techniqueId === 'sub-complement') {
    return (a === 100 || a === 1000 || a === 10000) && b >= 1 && b < a
      ? explainSubComplement(a, b)
      : null;
  }
  if (techniqueId === 'short-division') {
    return b >= 2 && b <= 9 && a > 0 && a % b === 0
      ? explainShortDivision(a, b)
      : null;
  }
  if (techniqueId === 'pct-10-5') {
    return isValidPercentagePair(a, b) ? explainPct10And5(a, b) : null;
  }
  return null;
}

function buildDigitPairs(
  aMin: number,
  aMax: number,
  bMin: number,
  bMax: number,
  predicate: (a: number, b: number) => boolean
): ReadonlyArray<readonly [number, number]> {
  const out: Array<readonly [number, number]> = [];
  for (let a = aMin; a <= aMax; a++) {
    for (let b = bMin; b <= bMax; b++) {
      if (predicate(a, b)) out.push([a, b]);
    }
  }
  return out;
}

function pickFrom<T>(arr: ReadonlyArray<T>): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// Precomputed uniform digit-pair pools (eliminates dependent-bound sampling bias)
const ADD_NO_CARRY_PAIRS = buildDigitPairs(1, 8, 1, 8, (a, b) => a + b <= 9); // 36 pairs
const ADD_CARRY_PAIRS = buildDigitPairs(1, 9, 1, 9, (a, b) => a + b >= 10); // 45 pairs
const SUB_STRICT_GT_PAIRS = buildDigitPairs(2, 9, 1, 8, (a, b) => a > b); // 36 pairs
const SUB_GE_POS_PAIRS = buildDigitPairs(1, 9, 1, 9, (a, b) => a >= b); // 45 pairs
const SUB_STRICT_LT_NONZERO_PAIRS = buildDigitPairs(1, 8, 2, 9, (a, b) => a < b); // 36 pairs
const SUB_STRICT_LT_ANY_PAIRS = buildDigitPairs(0, 8, 1, 9, (a, b) => a < b); // 45 pairs
const SUB_MIDDLE_ZERO_PAIRS = buildDigitPairs(0, 0, 1, 9, (a, b) => a < b); // 9 pairs
const MUL11_EASY_PAIRS = buildDigitPairs(1, 8, 1, 8, (a, b) => a + b <= 9); // 36 pairs
const MUL11_MED_PAIRS = buildDigitPairs(2, 9, 1, 9, (a, b) => a + b >= 10); // 44 pairs

export const CROSSWISE_LESSON_CANONICAL_KEYS: ReadonlySet<string> = new Set([
  canonicalMulKey(21, 13),
  canonicalMulKey(23, 41),
  canonicalMulKey(47, 36),
]);

const LESSON_EXAMPLE_KEYS: Record<string, Set<string>> = {
  crosswise: new Set([
    '21x13',
    '13x21',
    '23x41',
    '41x23',
    '47x36',
    '36x47',
  ]),
  add_ltr: new Set([
    '42+35',
    '35+42',
    '264+58',
    '58+264',
    '487+365',
    '365+487',
    '376+248',
    '248+376',
  ]),
  add_round: new Set([
    '68+47',
    '47+68',
    '346+52',
    '52+346',
    '398+457',
    '457+398',
    '297+164',
    '164+297',
  ]),
  sub_place_value: new Set(['86-34', '245-68', '742-368', '705-268', '623-257']),
  sub_roundup: new Set(['83-47', '215-78', '742-398']),
  sub_complement: new Set([
    '100-36',
    '1000-357',
    '1000-350',
    '1000-57',
    '10000-4200',
  ]),
  short_division: new Set(['48/6', '84/7', '864/9', '618/6']),
  pct_10_5: new Set([
    '10%of11',
    '30%of150',
    '35%of65',
    '40%of150',
    '5%of11',
    '15%of73',
    '45%of127',
    '75%of83',
  ]),
};

function isExcludedKey(
  gen: string,
  key: string,
  recentKeys: Set<string>,
  canonicalKey?: string
): boolean {
  if (recentKeys.has(key)) return true;
  if (canonicalKey && recentKeys.has(canonicalKey)) return true;
  if (recentKeys.size === 0) {
    const examples = LESSON_EXAMPLE_KEYS[gen];
    if (examples && (examples.has(key) || (canonicalKey && examples.has(canonicalKey)))) {
      return true;
    }
  }
  return false;
}

export function generateTechniqueQuestion(
  technique: TechniqueDef,
  difficulty: Difficulty,
  recentKeys: Set<string>,
  rng?: () => number
): TechniqueQuestion | null {
  const gen = technique.generatorKey;
  if (!gen) return null;
  const random = rng ?? Math.random;
  const rInt = (min: number, max: number): number =>
    min + Math.floor(random() * (max - min + 1));
  const rPick = <T,>(arr: ReadonlyArray<T>): T =>
    arr[Math.floor(random() * arr.length)];
  const makeId = (key: string): string =>
    rng ? `${gen}-${key}-${Math.floor(random() * 1e9)}` : `${Date.now()}-${Math.random()}`;

  if (gen === 'crosswise') {
    const exclude = new Set<string>();
    for (const k of recentKeys) {
      exclude.add(k);
      const parts = k.split('x');
      if (parts.length === 2) {
        const x = Number(parts[0]);
        const y = Number(parts[1]);
        if (Number.isInteger(x) && Number.isInteger(y) && x > 0 && y > 0) {
          exclude.add(canonicalMulKey(x, y));
        }
      }
    }
    if (recentKeys.size === 0) {
      for (const ck of CROSSWISE_LESSON_CANONICAL_KEYS) {
        exclude.add(ck);
      }
    }
    const [a, b] = pickQuestion(difficulty, undefined, undefined, exclude);
    return {
      id: `${Date.now()}-${Math.random()}`,
      key: `${a}x${b}`,
      prompt: `${a} × ${b}`,
      operands: [a, b],
      correctAnswer: a * b,
      explanationSteps: explainCrosswise(a, b),
    };
  }

  if (gen === 'mul_11') {
    let n = 24;
    for (let guard = 0; guard < 24; guard++) {
      if (difficulty === 0) {
        const [a, b] = pickFrom(MUL11_EASY_PAIRS);
        n = a * 10 + b;
      } else if (difficulty === 1) {
        const [a, b] = pickFrom(MUL11_MED_PAIRS);
        n = a * 10 + b;
      } else {
        const candidate = randInt(123, 897);
        n = candidate % 10 === 0 ? candidate + 3 : candidate;
      }
      if (!recentKeys.has(`${n}x11`)) break;
    }
    return {
      id: `${Date.now()}-${Math.random()}`,
      key: `${n}x11`,
      prompt: `${n} × 11`,
      operands: [n, 11],
      correctAnswer: n * 11,
      explanationSteps: explainMul11(n),
    };
  }

  if (gen === 'mul_5') {
    let n = 24;
    for (let guard = 0; guard < 24; guard++) {
      if (difficulty === 0) {
        n = randInt(6, 49) * 2; // even 12..98
      } else if (difficulty === 1) {
        n = randInt(6, 49) * 2 + 1; // odd 13..99
      } else {
        n = randInt(112, 498);
        if (n % 10 === 0) n += 3;
      }
      if (!recentKeys.has(`${n}x5`)) break;
    }
    return {
      id: `${Date.now()}-${Math.random()}`,
      key: `${n}x5`,
      prompt: `${n} × 5`,
      operands: [n, 5],
      correctAnswer: n * 5,
      explanationSteps: explainMul5(n),
    };
  }

  if (gen === 'mul_25') {
    let n = 24;
    for (let guard = 0; guard < 28; guard++) {
      if (difficulty === 0) {
        n = randInt(4, 24) * 4; // multiples of 4: 16..96
      } else if (difficulty === 1) {
        const q = randInt(3, 24);
        const r = Math.random() < 0.5 ? 1 : 2;
        n = q * 4 + r;
      } else {
        const q = randInt(4, 62);
        const r = randInt(1, 3);
        n = q * 4 + r;
      }
      if (!recentKeys.has(`${n}x25`)) break;
    }
    return {
      id: `${Date.now()}-${Math.random()}`,
      key: `${n}x25`,
      prompt: `${n} × 25`,
      operands: [n, 25],
      correctAnswer: n * 25,
      explanationSteps: explainMul25(n),
    };
  }

  if (gen === 'add_ltr') {
    let a = 24;
    let b = 35;
    for (let guard = 0; guard < 60; guard++) {
      if (difficulty === 0) {
        // Easy: 2-digit + 2-digit (no carries), uniform over all 36 × 36 valid pairs
        const [a1, b1] = rPick(ADD_NO_CARRY_PAIRS);
        const [a0, b0] = rPick(ADD_NO_CARRY_PAIRS);
        a = a1 * 10 + a0;
        b = b1 * 10 + b0;
      } else if (difficulty === 1) {
        // Medium: 3-digit + 2-digit (at least 1 carry), exact uniform via rejection sampling
        let found = false;
        for (let draw = 0; draw < 200; draw++) {
          const a2 = rInt(1, 9);
          const a1 = rInt(0, 9);
          const a0 = rInt(1, 9);
          const b1 = rInt(1, 9);
          const b0 = rInt(1, 9);
          const onesCarry = a0 + b0 >= 10;
          const tensCarry = a1 + b1 + (onesCarry ? 1 : 0) >= 10;
          if (onesCarry || tensCarry) {
            a = a2 * 100 + a1 * 10 + a0;
            b = b1 * 10 + b0;
            found = true;
            break;
          }
        }
        if (!found) {
          const a2 = rInt(1, 9);
          const a1 = rInt(0, 9);
          const b1 = rInt(1, 9);
          const [a0, b0] = rPick(ADD_CARRY_PAIRS);
          a = a2 * 100 + a1 * 10 + a0;
          b = b1 * 10 + b0;
        }
      } else {
        // Hard: 3-digit + 3-digit (carries in ones and tens), uniform over all 81 × 45 × 45 valid pairs
        const a2 = rInt(1, 9);
        const b2 = rInt(1, 9);
        const [a1, b1] = rPick(ADD_CARRY_PAIRS);
        const [a0, b0] = rPick(ADD_CARRY_PAIRS);
        a = a2 * 100 + a1 * 10 + a0;
        b = b2 * 100 + b1 * 10 + b0;
      }
      const key = `${a}+${b}`;
      const revKey = `${b}+${a}`;
      if (
        !recentKeys.has(revKey) &&
        !isExcludedKey(gen, key, recentKeys, canonicalAddKey(a, b))
      ) {
        break;
      }
    }
    return {
      id: makeId(`${a}+${b}`),
      key: `${a}+${b}`,
      prompt: `${a} + ${b}`,
      operands: [a, b],
      correctAnswer: a + b,
      explanationSteps: explainAddLtr(a, b),
    };
  }

  if (gen === 'sub_place_value') {
    let a = 76;
    let b = 24;
    for (let guard = 0; guard < 60; guard++) {
      if (difficulty === 0) {
        // Easy: 2-digit − 2-digit (no borrowing, positive result), uniform over all 36 × 45 valid pairs
        const [a1, b1] = rPick(SUB_STRICT_GT_PAIRS);
        const [a0, b0] = rPick(SUB_GE_POS_PAIRS);
        a = a1 * 10 + a0;
        b = b1 * 10 + b0;
      } else if (difficulty === 1) {
        // Medium: 3-digit − 2-digit (with borrowing, positive result), exact uniform via rejection sampling
        let found = false;
        for (let draw = 0; draw < 200; draw++) {
          const a2 = rInt(1, 9);
          const a1 = rInt(0, 9);
          const a0 = rInt(0, 9);
          const b1 = rInt(1, 9);
          const b0 = rInt(1, 9);
          if (a0 < b0 || a1 < b1) {
            a = a2 * 100 + a1 * 10 + a0;
            b = b1 * 10 + b0;
            found = true;
            break;
          }
        }
        if (!found) {
          const a2 = rInt(1, 9);
          const a1 = rInt(0, 9);
          const b1 = rInt(1, 9);
          const [a0, b0] = rPick(SUB_STRICT_LT_ANY_PAIRS);
          a = a2 * 100 + a1 * 10 + a0;
          b = b1 * 10 + b0;
        }
      } else {
        // Hard: 3-digit − 3-digit multi-place borrows (30% middle-zero stratum, uniform within every stratum)
        const [a2, b2] = rPick(SUB_STRICT_GT_PAIRS);
        const forceMiddleZero = random() < 0.3;
        const [a1, b1] = forceMiddleZero
          ? rPick(SUB_MIDDLE_ZERO_PAIRS)
          : rPick(SUB_STRICT_LT_NONZERO_PAIRS);
        const [a0, b0] = rPick(SUB_STRICT_LT_ANY_PAIRS);
        a = a2 * 100 + a1 * 10 + a0;
        b = b2 * 100 + b1 * 10 + b0;
      }
      const key = `${a}-${b}`;
      if (!isExcludedKey(gen, key, recentKeys)) break;
    }
    return {
      id: makeId(`${a}-${b}`),
      key: `${a}-${b}`,
      prompt: `${a} − ${b}`,
      operands: [a, b],
      correctAnswer: a - b,
      explanationSteps: explainSubPlaceValue(a, b),
    };
  }

  if (gen === 'add_round') {
    let a = 68;
    let b = 47;
    for (let guard = 0; guard < 40; guard++) {
      let pivot = 68;
      let partner = 47;
      if (difficulty === 0) {
        const base10 = randInt(2, 8) * 10;
        const k = randInt(1, 4);
        pivot = Math.random() < 0.5 ? base10 - k : base10 + k;
        do {
          partner = randInt(11, 98);
        } while (partner % 10 === 0);
      } else if (difficulty === 1) {
        const base10 = randInt(2, 8) * 10;
        const k = randInt(1, 4);
        pivot = Math.random() < 0.5 ? base10 - k : base10 + k;
        do {
          partner = randInt(112, 888);
        } while (
          partner % 10 === 0 ||
          partner % 100 <= 4 ||
          partner % 100 >= 96
        );
      } else {
        const base100 = randInt(2, 8) * 100;
        const k = randInt(1, 4);
        pivot = Math.random() < 0.5 ? base100 - k : base100 + k;
        do {
          partner = randInt(121, 879);
        } while (
          partner % 10 === 0 ||
          partner % 100 <= 4 ||
          partner % 100 >= 96
        );
      }
      if (Math.random() < 0.5) {
        a = pivot;
        b = partner;
      } else {
        a = partner;
        b = pivot;
      }
      const key = `${a}+${b}`;
      if (!isExcludedKey(gen, key, recentKeys)) break;
    }
    return {
      id: `${Date.now()}-${Math.random()}`,
      key: `${a}+${b}`,
      prompt: `${a} + ${b}`,
      operands: [a, b],
      correctAnswer: a + b,
      explanationSteps: explainAddRound(a, b),
    };
  }

  if (gen === 'sub_roundup') {
    let a = 83;
    let b = 47;
    for (let guard = 0; guard < 40; guard++) {
      if (difficulty === 0) {
        // Uniform over valid (rounded, k, a) with rounded in {20..90}, a in (rounded, 99], a % 10 != 0
        for (let draw = 0; draw < 200; draw++) {
          const rounded = randInt(2, 9) * 10;
          const k = randInt(1, 4);
          const candA = randInt(21, 99);
          if (candA > rounded && candA % 10 !== 0) {
            b = rounded - k;
            a = candA;
            break;
          }
        }
      } else if (difficulty === 1) {
        const rounded = randInt(2, 9) * 10;
        const k = randInt(1, 4);
        b = rounded - k;
        do {
          a = randInt(101, 999);
        } while (a % 10 === 0);
      } else {
        for (let draw = 0; draw < 200; draw++) {
          const rounded = randInt(2, 8) * 100;
          const k = randInt(1, 4);
          const candA = randInt(201, 999);
          if (candA > rounded && candA % 10 !== 0) {
            b = rounded - k;
            a = candA;
            break;
          }
        }
      }
      const key = `${a}-${b}`;
      if (!isExcludedKey(gen, key, recentKeys)) break;
    }
    return {
      id: `${Date.now()}-${Math.random()}`,
      key: `${a}-${b}`,
      prompt: `${a} − ${b}`,
      operands: [a, b],
      correctAnswer: a - b,
      explanationSteps: explainSubRoundUp(a, b),
    };
  }

  if (gen === 'sub_complement') {
    const base = difficulty === 0 ? 100 : difficulty === 1 ? 1000 : 10000;
    let x = difficulty === 0 ? 36 : difficulty === 1 ? 357 : 4200;
    for (let guard = 0; guard < 40; guard++) {
      const roll = Math.random();
      if (difficulty === 0) {
        if (roll < 0.25) {
          x = randInt(1, 9) * 10;
        } else if (roll < 0.45) {
          x = randInt(1, 9);
        } else {
          do {
            x = randInt(11, 99);
          } while (x % 10 === 0);
        }
      } else if (difficulty === 1) {
        if (roll < 0.25) {
          x = Math.random() < 0.35 ? randInt(1, 9) * 100 : randInt(11, 99) * 10;
        } else if (roll < 0.45) {
          x = randInt(1, 99);
        } else if (roll < 0.6) {
          x = randInt(1, 9) * 100 + randInt(1, 9);
        } else {
          do {
            x = randInt(101, 999);
          } while (x % 10 === 0);
        }
      } else {
        if (roll < 0.25) {
          x =
            Math.random() < 0.4
              ? randInt(11, 99) * 100
              : randInt(101, 999) * 10;
        } else if (roll < 0.45) {
          x = randInt(1, 999);
        } else if (roll < 0.6) {
          x = randInt(1, 9) * 1000 + randInt(1, 99);
        } else {
          do {
            x = randInt(1001, 9999);
          } while (x % 10 === 0);
        }
      }
      const key = `${base}-${x}`;
      if (!isExcludedKey(gen, key, recentKeys)) break;
    }
    return {
      id: `${Date.now()}-${Math.random()}`,
      key: `${base}-${x}`,
      prompt: `${base} − ${x}`,
      operands: [base, x],
      correctAnswer: base - x,
      explanationSteps: explainSubComplement(base, x),
    };
  }

  if (gen === 'short_division') {
    const exclude = new Set<string>();
    for (const k of recentKeys) {
      exclude.add(k);
    }
    if (recentKeys.size === 0) {
      for (const ek of LESSON_EXAMPLE_KEYS.short_division) {
        exclude.add(ek);
      }
    }
    const [dividend, divisor] = pickDivisionQuestion(
      difficulty,
      undefined,
      undefined,
      exclude,
      random
    );
    const key = canonicalDivKey(dividend, divisor);
    return {
      id: makeId(key),
      key,
      prompt: `${dividend} ÷ ${divisor}`,
      operands: [dividend, divisor],
      correctAnswer: dividend / divisor,
      explanationSteps: explainShortDivision(dividend, divisor),
    };
  }

  if (gen === 'pct_10_5') {
    const exclude = new Set<string>();
    for (const k of recentKeys) {
      exclude.add(k);
    }
    if (recentKeys.size === 0) {
      for (const ek of LESSON_EXAMPLE_KEYS.pct_10_5) {
        exclude.add(ek);
      }
    }
    const [pct, amount] = pickPercentageQuestion(
      difficulty,
      undefined,
      undefined,
      exclude,
      random
    );
    const key = canonicalPctKey(pct, amount);
    return {
      id: makeId(key),
      key,
      prompt: `${pct}% of ${amount}`,
      operands: [pct, amount],
      correctAnswer: pctAmountToNumber(pct, amount),
      explanationSteps: explainPct10And5(pct, amount),
    };
  }

  return null;
}

export function validateTechniqueAnswer(
  question: TechniqueQuestion,
  rawInput: string
): boolean {
  if (question.key.includes('%of')) {
    const expectedHundredths = Math.round(question.correctAnswer * 100);
    const submittedHundredths = parseExactHundredths(rawInput);
    return (
      submittedHundredths !== null &&
      submittedHundredths > 0 &&
      submittedHundredths === expectedHundredths
    );
  }
  const trimmed = rawInput.trim();
  if (!/^\d+$/.test(trimmed)) return false;
  return Number(trimmed) === question.correctAnswer;
}

export interface ComputedTechniqueStatus {
  status: TechniqueMasteryStatus;
  label: string;
  accuracyPct: number | null;
  attempted: number;
  correct: number;
  lessonsCompleted: number;
}

export function computeTechniqueMastery(
  progress: TechniqueProgress | undefined,
  def: TechniqueDef
): ComputedTechniqueStatus {
  if (!progress || (!progress.started && progress.attempted === 0)) {
    return {
      status: 'not_started',
      label: 'Not started',
      accuracyPct: null,
      attempted: 0,
      correct: 0,
      lessonsCompleted: 0,
    };
  }

  const accuracyPct =
    progress.attempted > 0
      ? Math.round((progress.correct / progress.attempted) * 100)
      : null;

  const { masteryMinAttempts, masteryMinAccuracyPct } = def.completionCriteria;

  if (
    progress.lessonsCompleted >= 1 &&
    progress.attempted >= masteryMinAttempts &&
    accuracyPct !== null &&
    accuracyPct >= masteryMinAccuracyPct
  ) {
    return {
      status: 'mastered',
      label: 'Mastered',
      accuracyPct,
      attempted: progress.attempted,
      correct: progress.correct,
      lessonsCompleted: progress.lessonsCompleted,
    };
  }

  if (progress.lessonsCompleted >= 1 || progress.attempted >= 5) {
    return {
      status: 'practised',
      label: progress.lessonsCompleted >= 1 ? 'Completed' : 'Practising',
      accuracyPct,
      attempted: progress.attempted,
      correct: progress.correct,
      lessonsCompleted: progress.lessonsCompleted,
    };
  }

  return {
    status: 'in_progress',
    label: 'In progress',
    accuracyPct,
    attempted: progress.attempted,
    correct: progress.correct,
    lessonsCompleted: progress.lessonsCompleted,
  };
}

export interface CategorySummary {
  categoryId: TopicId;
  totalCount: number;
  availableCount: number;
  completedCount: number;
  masteredCount: number;
  progressPct: number | null;
  nextTechnique: TechniqueDef | null;
}

export function computeCategorySummary(
  categoryId: TopicId,
  progressMap: Record<string, TechniqueProgress>
): CategorySummary {
  const list = getTechniquesByCategory(categoryId);
  const available = list.filter((t) => t.status === 'available');
  let completedCount = 0;
  let masteredCount = 0;

  for (const t of available) {
    const m = computeTechniqueMastery(progressMap[t.id], t);
    if (m.lessonsCompleted >= 1) completedCount += 1;
    if (m.status === 'mastered') masteredCount += 1;
  }

  // Recommend first uncompleted available technique, or lowest-accuracy available technique
  let nextTechnique: TechniqueDef | null = null;
  if (available.length > 0) {
    nextTechnique =
      available.find((t) => (progressMap[t.id]?.lessonsCompleted ?? 0) === 0) ??
      available.find(
        (t) => computeTechniqueMastery(progressMap[t.id], t).status !== 'mastered'
      ) ??
      available[0];
  }

  const progressPct =
    available.length > 0
      ? Math.round((completedCount / available.length) * 100)
      : null;

  return {
    categoryId,
    totalCount: list.length,
    availableCount: available.length,
    completedCount,
    masteredCount,
    progressPct,
    nextTechnique,
  };
}

export interface LearningRecommendation {
  id: string;
  technique: TechniqueDef;
  reasonTag: string;
  title: string;
  detail: string;
  ctaLabel: string;
}

export function getLearningRecommendations(
  progressMap: Record<string, TechniqueProgress>
): LearningRecommendation[] {
  const available = TECHNIQUES.filter((t) => t.status === 'available' && !t.hidden);
  const recs: LearningRecommendation[] = [];
  const usedIds = new Set<string>();

  // 1. Unfinished started lesson (started === true, lessonsCompleted === 0)
  for (const t of available) {
    const p = progressMap[t.id];
    if (p && p.started && p.lessonsCompleted === 0) {
      recs.push({
        id: `continue-${t.id}`,
        technique: t,
        reasonTag: 'Continue lesson',
        title: `Finish ${t.name}`,
        detail:
          p.attempted > 0
            ? `${p.attempted} practice ${
                p.attempted === 1 ? 'problem' : 'problems'
              } attempted so far — complete a full practice set.`
            : 'You opened this lesson earlier. Complete the independent practice set to mark it complete.',
        ctaLabel: 'Continue',
      });
      usedIds.add(t.id);
      break;
    }
  }

  // 2. Low-accuracy technique (< 75% with >= 5 real attempts)
  let weakest: { def: TechniqueDef; acc: number; attempted: number } | null = null;
  for (const t of available) {
    if (usedIds.has(t.id)) continue;
    const p = progressMap[t.id];
    if (!p || p.attempted < 5) continue;
    const acc = Math.round((p.correct / p.attempted) * 100);
    if (acc < 75 && (!weakest || acc < weakest.acc)) {
      weakest = { def: t, acc, attempted: p.attempted };
    }
  }
  if (weakest) {
    recs.push({
      id: `improve-${weakest.def.id}`,
      technique: weakest.def,
      reasonTag: 'Accuracy focus',
      title: `Strengthen ${weakest.def.name}`,
      detail: `Currently ${weakest.acc}% accuracy across ${weakest.attempted} problems. Revisit the worked steps and run an Easy set.`,
      ctaLabel: 'Review',
    });
    usedIds.add(weakest.def.id);
  }

  // 3. Recently completed technique not yet mastered
  for (const t of available) {
    if (usedIds.has(t.id) || recs.length >= 3) continue;
    const p = progressMap[t.id];
    const m = computeTechniqueMastery(p, t);
    if (m.lessonsCompleted >= 1 && m.status !== 'mastered') {
      const remaining = Math.max(0, t.completionCriteria.masteryMinAttempts - m.attempted);
      recs.push({
        id: `master-${t.id}`,
        technique: t,
        reasonTag: 'Build mastery',
        title: `Master ${t.name}`,
        detail:
          remaining > 0
            ? `${remaining} more problems at ${t.completionCriteria.masteryMinAccuracyPct}%+ accuracy to reach Mastered.`
            : `Currently at ${m.accuracyPct ?? 0}% accuracy — aim for ${t.completionCriteria.masteryMinAccuracyPct}%+ to master.`,
        ctaLabel: 'Practise',
      });
      usedIds.add(t.id);
    }
  }

  // 4. Ready to learn a new available technique
  for (const t of available) {
    if (usedIds.has(t.id) || recs.length >= 3) continue;
    const p = progressMap[t.id];
    if (!p || !p.started) {
      recs.push({
        id: `new-${t.id}`,
        technique: t,
        reasonTag: 'Recommended next',
        title: `Learn ${t.name}`,
        detail: t.shortDescription,
        ctaLabel: 'Start Lesson',
      });
      usedIds.add(t.id);
    }
  }

  // Fallback if all available techniques are mastered: suggest refreshing the oldest-practiced one
  if (recs.length === 0 && available.length > 0) {
    const catName =
      LEARNING_CATEGORIES.find((c) => c.id === available[0].category)?.name ??
      'Multiplication';
    recs.push({
      id: `refresh-${available[0].id}`,
      technique: available[0],
      reasonTag: `${catName} mastery`,
      title: `Sharpen speed on ${available[0].name}`,
      detail: 'All available lessons are mastered. Try a Hard practice round for speed.',
      ctaLabel: 'Practise',
    });
  }

  return recs.slice(0, 3);
}

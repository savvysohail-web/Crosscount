import { TopicId } from '../types/game';

export type TechniqueDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export type TechniqueGeneratorKey =
  | 'crosswise'
  | 'mul_11'
  | 'mul_5'
  | 'mul_25'
  | 'add_ltr'
  | 'add_round'
  | 'sub_place_value'
  | 'sub_roundup'
  | 'sub_complement'
  | 'short_division'
  | 'pct_10_5';

export interface CategoryMeta {
  id: TopicId;
  name: string;
  symbol: string;
  tagline: string;
  description: string;
  accentColor: string;
  accentSoft: string;
}

export interface ExplanationStep {
  title: string;
  highlight: string;
  formula: string;
  why: string;
  runningResult: string;
}

export interface InteractiveStepPrompt {
  prompt: string;
  hint: string;
  expectedAnswer: number;
  explanation: string;
}

export interface TechniqueCompletionCriteria {
  practiceQuestionCount: number;
  minAccuracyPct: number;
  masteryMinAttempts: number;
  masteryMinAccuracyPct: number;
}

export interface ProgressiveExample {
  level: 'Easy' | 'Medium' | 'Hard';
  expression: string;
  answer: number;
  walkThrough: string;
}

export interface TechniqueDef {
  id: string;
  name: string;
  category: TopicId;
  status: 'available' | 'coming_soon';
  hidden?: boolean;
  shortDescription: string;
  difficulty: TechniqueDifficulty;
  prerequisites: string[];
  supportedRange: string;
  whatItDoes: string;
  whenUseful: string;
  whenNotToUse: string;
  exactRule?: string;
  methodSteps?: string[];
  progressiveExamples?: ProgressiveExample[];
  commonMistake?: string;
  supportsClassicArena?: boolean;
  generatorKey?: TechniqueGeneratorKey;
  completionCriteria: TechniqueCompletionCriteria;
  workedExample?: {
    expression: string;
    answer: number;
    summary: string;
    steps: ExplanationStep[];
  };
  interactiveExample?: {
    expression: string;
    answer: number;
    intro: string;
    steps: InteractiveStepPrompt[];
  };
}

export const LEARNING_CATEGORIES: CategoryMeta[] = [
  {
    id: 'multiplication',
    name: 'Multiplication',
    symbol: '×',
    tagline: 'Crosswise 2-digit method',
    description:
      'Multiply any two 2-digit numbers vertically and crosswise in three structured place-value moves.',
    accentColor: 'var(--accent)',
    accentSoft: 'var(--accent-soft)',
  },
  {
    id: 'addition',
    name: 'Addition',
    symbol: '+',
    tagline: 'Left-to-right addition',
    description:
      'Add from the largest place value down, building a clean running total without backwards carries.',
    accentColor: 'var(--ok)',
    accentSoft: 'var(--ok-soft)',
  },
  {
    id: 'subtraction',
    name: 'Subtraction',
    symbol: '−',
    tagline: 'Place-value decomposition',
    description:
      'Break the subtracted number into hundreds, tens, and ones and step down from left to right.',
    accentColor: 'var(--carry)',
    accentSoft: 'var(--carry-soft)',
  },
  {
    id: 'division',
    name: 'Division',
    symbol: '÷',
    tagline: 'Left-to-right short division',
    description:
      'Work left to right one digit at a time, track the leftover, and check every answer by multiplying.',
    accentColor: 'var(--gold)',
    accentSoft: 'var(--carry-soft)',
  },
  {
    id: 'percentages',
    name: 'Percentages',
    symbol: '%',
    tagline: '10%, 5%, and 1% anchors & swaps',
    description:
      'Build any percentage from 10%, 5%, and 1% chunks, or swap x% of y with y% of x when simpler.',
    accentColor: 'var(--ink)',
    accentSoft: 'var(--surface-alt)',
  },
];

export const DEFAULT_COMPLETION_CRITERIA: TechniqueCompletionCriteria = {
  practiceQuestionCount: 5,
  minAccuracyPct: 60,
  masteryMinAttempts: 12,
  masteryMinAccuracyPct: 80,
};

export const TECHNIQUES: TechniqueDef[] = [
  // ===========================================================================
  // MULTIPLICATION — AVAILABLE TECHNIQUES
  // ===========================================================================
  {
    id: 'crosswise-2digit',
    name: 'Crosswise Multiplication',
    category: 'multiplication',
    status: 'available',
    shortDescription:
      'Multiply any two 2-digit numbers in 3 structured place-value moves from right to left.',
    difficulty: 'Intermediate',
    prerequisites: ['Single-digit multiplication tables (1–9)', 'Mental addition with carries'],
    supportedRange: '11 × 11 through 99 × 99',
    whatItDoes:
      'Computes any 2-digit product without writing long intermediate rows by producing the ones, tens, and hundreds+ parts in three clean steps.',
    whenUseful:
      'Ideal when both 2-digit factors are arbitrary (like 47 × 36) and neither is close to a round base or simple factor like 5, 11, or 25.',
    whenNotToUse:
      'Skip the 3-step overhead when one number ends in 0 (shift a zero instead) or equals 5, 11, or 25 where a single-pattern shortcut is faster.',
    supportsClassicArena: true,
    generatorKey: 'crosswise',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
    workedExample: {
      expression: '47 × 36',
      answer: 1692,
      summary:
        'Algebraically, (40 + 7)(30 + 6) = 1200 + (24 + 21)×10 + 42. Crosswise collects the ones, tens, and hundreds in order.',
      steps: [
        {
          title: 'Step 1 · Multiply the right digits',
          highlight: '4[7] × 3[6]',
          formula: '7 × 6 = 42',
          why: 'The units digits only contribute to the ones place (plus a carry into the tens column).',
          runningResult: 'Write 2 · carry +4',
        },
        {
          title: 'Step 2 · Multiply crosswise & add carry',
          highlight: '[4][7] × [3][6]  (4×6 and 7×3)',
          formula: '(4 × 6) + (7 × 3) + 4 = 24 + 21 + 4 = 49',
          why: 'Tens × ones produces tens (40×6 = 240 and 7×30 = 210), so both cross-products live in the tens place.',
          runningResult: 'Write 9 · carry +4 → _ _ 9 2',
        },
        {
          title: 'Step 3 · Multiply the left digits & add carry',
          highlight: '[4]7 × [3]6',
          formula: '(4 × 3) + 4 = 12 + 4 = 16',
          why: 'Tens × tens produces hundreds (40×30 = 1200), plus the 4 hundreds carried from Step 2.',
          runningResult: 'Write 16 → 1692',
        },
      ],
    },
    interactiveExample: {
      expression: '23 × 41',
      answer: 943,
      intro:
        'Try the 3 crosswise moves step by step on 23 × 41. Notice how carries flow cleanly from right to left.',
      steps: [
        {
          prompt: 'Step 1 (right digits): Compute 3 × 1',
          hint: 'Multiply the ones digits of 23 and 41.',
          expectedAnswer: 3,
          explanation: '3 × 1 = 3. Write 3 in the ones place with 0 carry.',
        },
        {
          prompt: 'Step 2 (crosswise): Compute (2 × 1) + (3 × 4)',
          hint: 'Multiply outer/inner pairs: 2×1 = 2 and 3×4 = 12, then add them.',
          expectedAnswer: 14,
          explanation: '2 + 12 = 14. Write 4 in the tens place and carry 1 to the hundreds.',
        },
        {
          prompt: 'Step 3 (left digits + carry 1): Compute (2 × 4) + 1',
          hint: 'Multiply the tens digits (2 × 4 = 8) and add the carry 1.',
          expectedAnswer: 9,
          explanation: '8 + 1 = 9. Combining 9, 4, and 3 gives 943.',
        },
      ],
    },
  },
  {
    id: 'mul-by-11',
    name: 'Multiplying by 11',
    category: 'multiplication',
    status: 'available',
    hidden: true,
    shortDescription:
      'Split the digits and place their sum in the middle—carrying 1 left whenever the sum is 10 or more.',
    difficulty: 'Beginner',
    prerequisites: ['Single-digit addition (e.g. 6 + 7 = 13)'],
    supportedRange: '2-digit & 3-digit numbers × 11',
    whatItDoes:
      'Multiplies any 2-digit or 3-digit number by 11 using adjacent digit sums instead of standard column multiplication.',
    whenUseful:
      'Use whenever one factor is 11 (or a clean multiple like 22 = 2 × 11). Fast enough to do entirely in your head.',
    whenNotToUse:
      'Do not forget carries when an adjacent digit sum is 10 or more—and do not confuse 2-digit rules with 3-digit numbers, where you must sum each adjacent pair right-to-left.',
    generatorKey: 'mul_11',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
    workedExample: {
      expression: '67 × 11',
      answer: 737,
      summary:
        'Because 11(10a + b) = 100a + 10(a + b) + b, the middle digit is simply a + b, carrying 1 into hundreds if a + b ≥ 10.',
      steps: [
        {
          title: 'Step 1 · Anchor the outer digits',
          highlight: '[6][7] × 11 → 6 _ 7',
          formula: '6 hundreds + (tens?) + 7 ones',
          why: '67 × 10 + 67 × 1 keeps 7 in the ones place and starts with 6 in the hundreds place.',
          runningResult: '6 _ 7',
        },
        {
          title: 'Step 2 · Sum the two digits',
          highlight: '6 + 7 = 13',
          formula: '6 + 7 = 13 (write 3, carry +1)',
          why: '10 × 6 + 1 × 7 overlaps in the tens column as (6 + 7) tens = 13 tens = 1 hundred + 3 tens.',
          runningResult: 'Middle digit 3 · carry +1',
        },
        {
          title: 'Step 3 · Apply the carry to the leading digit',
          highlight: '(6 + 1) | 3 | 7',
          formula: '6 + 1 = 7 → 737',
          why: 'Adding the carried hundred to 6 hundreds yields 7 hundreds.',
          runningResult: '737',
        },
      ],
    },
    interactiveExample: {
      expression: '58 × 11',
      answer: 638,
      intro:
        'Walk through 58 × 11. Because 5 + 8 ≥ 10, watch how the carry shifts the leading digit.',
      steps: [
        {
          prompt: 'Step 1: What is the ones digit of 58 × 11?',
          hint: 'The units digit stays unchanged when multiplying by 11.',
          expectedAnswer: 8,
          explanation: 'The ones digit is 8.',
        },
        {
          prompt: 'Step 2: Add the two digits (5 + 8)',
          hint: 'Sum the tens and ones digits of 58.',
          expectedAnswer: 13,
          explanation: '5 + 8 = 13. The tens digit is 3 and we carry 1 into the hundreds.',
        },
        {
          prompt: 'Step 3: Add the carry 1 to the leading digit 5',
          hint: 'Compute 5 + 1 to find the hundreds digit.',
          expectedAnswer: 6,
          explanation: '5 + 1 = 6. Putting 6, 3, and 8 together gives 638.',
        },
      ],
    },
  },
  {
    id: 'mul-by-5',
    name: 'Multiplying by 5',
    category: 'multiplication',
    status: 'available',
    hidden: true,
    shortDescription:
      'Halve the number and scale by 10—ending in 0 for even numbers and 5 for odd numbers.',
    difficulty: 'Beginner',
    prerequisites: ['Dividing 2-digit numbers by 2'],
    supportedRange: '2-digit & 3-digit numbers × 5',
    whatItDoes:
      'Replaces multiplication by 5 with halving, because 5 = 10 ÷ 2.',
    whenUseful:
      'Instant for any 2-digit or 3-digit number multiplied by 5 (and extends naturally to × 50 by scaling by 100 instead of 10).',
    whenNotToUse:
      'For single-digit facts like 7 × 5, direct recall is faster. Never drop the remainder when halving an odd number—an odd × 5 always ends in 5.',
    generatorKey: 'mul_5',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
    workedExample: {
      expression: '47 × 5',
      answer: 235,
      summary:
        'Since 5 = 10 ÷ 2, write odd numbers as (n − 1) + 1: halve (n − 1), shift left by one place, and place 5 in the ones digit.',
      steps: [
        {
          title: 'Step 1 · Spot even vs. odd',
          highlight: '47 is odd → 46 + 1',
          formula: '47 × 5 = (46 × 5) + 5',
          why: 'Every odd number is 1 more than an even number, and 1 × 5 gives the final 5.',
          runningResult: 'Ends in 5',
        },
        {
          title: 'Step 2 · Halve the even part',
          highlight: '46 ÷ 2 = 23',
          formula: '46 ÷ 2 = 23',
          why: '46 × 5 = (46 ÷ 2) × 10 = 23 × 10.',
          runningResult: '23 tens',
        },
        {
          title: 'Step 3 · Append 5',
          highlight: '23 | 5 → 235',
          formula: '230 + 5 = 235',
          why: 'Combining 23 tens with 5 ones produces 235 immediately.',
          runningResult: '235',
        },
      ],
    },
    interactiveExample: {
      expression: '37 × 5',
      answer: 185,
      intro:
        'Practise the Half & Shift rule on an odd number: 37 × 5.',
      steps: [
        {
          prompt: 'Step 1: Subtract 1 to get 36, then halve it (36 ÷ 2)',
          hint: 'Half of 30 is 15 and half of 6 is 3.',
          expectedAnswer: 18,
          explanation: '36 ÷ 2 = 18, which represents 18 tens (180).',
        },
        {
          prompt: 'Step 2: Since 37 is odd, what is the ones digit?',
          hint: 'An odd number times 5 always ends in 5 (even ends in 0).',
          expectedAnswer: 5,
          explanation: 'The remaining 1 × 5 adds 5 to the ones place.',
        },
        {
          prompt: 'Step 3: Combine 180 + 5 for the final answer',
          hint: 'Attach 5 after 18.',
          expectedAnswer: 185,
          explanation: '18 × 10 + 5 = 185.',
        },
      ],
    },
  },
  {
    id: 'mul-by-25',
    name: 'Multiplying by 25',
    category: 'multiplication',
    status: 'available',
    hidden: true,
    shortDescription:
      'Divide by 4 to find hundreds, then add 00, 25, 50, or 75 based on the remainder.',
    difficulty: 'Intermediate',
    prerequisites: ['Division by 4 with remainders', 'Multiples of 25 (25, 50, 75)'],
    supportedRange: '12–249 × 25',
    whatItDoes:
      'Turns × 25 into dividing by 4 and scaling by 100, since 4 × 25 = 100.',
    whenUseful:
      'Powerful for prices, quarters, percentages, and any factor paired with 25 (or 2.5 / 250 with decimal shifts).',
    whenNotToUse:
      'Take care with the remainder when dividing by 4: remainders 1, 2, and 3 add 25, 50, and 75—not 1, 2, or 3.',
    generatorKey: 'mul_25',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
    workedExample: {
      expression: '38 × 25',
      answer: 950,
      summary:
        'Write 38 = 4 × 9 + 2. Multiplying through by 25 gives 9 × 100 + 2 × 25 = 950.',
      steps: [
        {
          title: 'Step 1 · Divide by 4 with remainder',
          highlight: '38 ÷ 4 = 9 R 2',
          formula: '38 = (4 × 9) + 2',
          why: 'Every group of 4 copies of 25 makes exactly 100.',
          runningResult: 'Quotient 9 · Rem 2',
        },
        {
          title: 'Step 2 · Convert quotient to hundreds',
          highlight: '9 × 100 = 900',
          formula: '9 × (4 × 25) = 900',
          why: '9 full groups of 4 give 9 full hundreds.',
          runningResult: '900 + remainder part',
        },
        {
          title: 'Step 3 · Multiply remainder by 25',
          highlight: 'Rem 2 → 2 × 25 = 50',
          formula: '900 + 50 = 950',
          why: 'Remainders 0, 1, 2, 3 always end in 00, 25, 50, or 75.',
          runningResult: '950',
        },
      ],
    },
    interactiveExample: {
      expression: '29 × 25',
      answer: 725,
      intro:
        'Test the Quarter & Hundred method on 29 × 25.',
      steps: [
        {
          prompt: 'Step 1: How many whole times does 4 divide into 29?',
          hint: 'Find the largest multiple of 4 that is ≤ 29 (4 × 7 = 28).',
          expectedAnswer: 7,
          explanation: '4 × 7 = 28, so the quotient is 7 (700).',
        },
        {
          prompt: 'Step 2: What is the remainder (29 − 28)?',
          hint: 'Subtract 28 from 29.',
          expectedAnswer: 1,
          explanation: 'Remainder 1 adds 1 × 25 = 25.',
        },
        {
          prompt: 'Step 3: Combine 700 + 25',
          hint: 'Put the 7 hundreds and 25 together.',
          expectedAnswer: 725,
          explanation: '7 × 100 + 25 = 725.',
        },
      ],
    },
  },

  // ===========================================================================
  // MULTIPLICATION — PLANNED (COMING SOON)
  // ===========================================================================
  {
    id: 'mul-by-9',
    name: 'Multiplying by 9',
    category: 'multiplication',
    status: 'coming_soon',
    hidden: true,
    shortDescription: 'Compute 10n − n by shifting one place left and subtracting the original number.',
    difficulty: 'Beginner',
    prerequisites: ['Mental subtraction'],
    supportedRange: '2-digit & 3-digit numbers × 9',
    whatItDoes: 'Uses 9n = 10n − n to avoid times-table carry chains.',
    whenUseful: 'Any product involving 9 or multiples like 19 and 29.',
    whenNotToUse: 'Skip if subtracting n requires three borrows in a row—near-base methods may be cleaner.',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
  },
  {
    id: 'mul-by-99',
    name: 'Multiplying by 99',
    category: 'multiplication',
    status: 'coming_soon',
    hidden: true,
    shortDescription: 'Subtract 1 for the front digits and take the 100-complement for the last two digits.',
    difficulty: 'Intermediate',
    prerequisites: ['100-complements'],
    supportedRange: '11–99 × 99',
    whatItDoes: 'Uses 99n = 100n − n = 100(n − 1) + (100 − n).',
    whenUseful: 'Fast mental shortcut for pricing and × 99 calculations.',
    whenNotToUse: 'Only valid as written when n ≤ 100; larger n carries extra hundreds.',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
  },
  {
    id: 'mul-near-100',
    name: 'Numbers Close to 100',
    category: 'multiplication',
    status: 'coming_soon',
    hidden: true,
    shortDescription: 'Use deficits/surpluses from 100 to compute products like 96 × 94 or 104 × 107 in seconds.',
    difficulty: 'Intermediate',
    prerequisites: ['Signed arithmetic'],
    supportedRange: '85–115 × 85–115',
    whatItDoes: 'Uses (100 + a)(100 + b) = 100(100 + a + b) + ab.',
    whenUseful: 'When both factors are within ~15 of 100.',
    whenNotToUse: 'Loses speed when factors are far from 100—use Crosswise instead.',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
  },
  {
    id: 'mul-distributive-split',
    name: 'Splitting Numbers into Parts',
    category: 'multiplication',
    status: 'coming_soon',
    hidden: true,
    shortDescription: 'Break awkward numbers into friendly multiples (e.g. 48 × 15 = 48×10 + 48×5).',
    difficulty: 'Intermediate',
    prerequisites: ['Doubling and halving'],
    supportedRange: '2-digit & 3-digit numbers',
    whatItDoes: 'Applies a(b + c) = ab + ac around round benchmarks.',
    whenUseful: 'When one factor sits just off a round multiple or splits cleanly.',
    whenNotToUse: 'Avoid splitting into more than two parts in mental math.',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
  },

  // ===========================================================================
  // ADDITION — AVAILABLE TECHNIQUES
  // ===========================================================================
  {
    id: 'add-left-to-right',
    name: 'Left-to-Right Addition',
    category: 'addition',
    status: 'available',
    shortDescription:
      'Add the biggest place values first, the way you say a number aloud.',
    difficulty: 'Beginner',
    prerequisites: ['Place value (hundreds, tens, ones)'],
    supportedRange: '2-digit + 2-digit, 3-digit + 2-digit, and 3-digit + 3-digit sums',
    whatItDoes:
      'Builds the running total from hundreds down to ones so you never juggle backwards carries across columns.',
    whenUseful:
      'Use for any 2-digit or 3-digit mental addition, working from largest place value to smallest.',
    whenNotToUse:
      'For single-digit sums or adding a clean multiple of 10 or 100 (like 420 + 200), compute directly in one step.',
    methodSteps: [
      'Add the hundreds (leftmost parts) and say the running total.',
      'Add the tens to the total.',
      'Add the ones to the total.',
    ],
    progressiveExamples: [
      {
        level: 'Easy',
        expression: '42 + 35',
        answer: 77,
        walkThrough: '40 + 30 = 70, then 70 + 2 + 5 = 77.',
      },
      {
        level: 'Medium',
        expression: '264 + 58',
        answer: 322,
        walkThrough: 'Start at 200, add tens: 200 + 60 + 50 = 310, add ones: 310 + 4 + 8 = 322.',
      },
      {
        level: 'Hard',
        expression: '487 + 365',
        answer: 852,
        walkThrough: '400 + 300 = 700, 700 + 80 + 60 = 840, 840 + 7 + 5 = 852.',
      },
    ],
    commonMistake:
      'Adding digits instead of place values (for example adding 8 + 6 = 14 instead of 80 + 60 = 140), or dropping part of the running total before adding the ones.',
    supportsClassicArena: true,
    generatorKey: 'add_ltr',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
    workedExample: {
      expression: '487 + 365',
      answer: 852,
      summary:
        'Work from left to right: combine hundreds first, fold in the tens, then finish with the ones.',
      steps: [
        {
          title: 'Step 1 · Add the hundreds first',
          highlight: '[4]87 + [3]65',
          formula: '400 + 300 = 700',
          why: 'Saying 700 aloud locks in the size of your answer right away.',
          runningResult: 'Total so far: 700',
        },
        {
          title: 'Step 2 · Add the tens to the total',
          highlight: '700 + 80 + 60',
          formula: '700 + 80 + 60 = 840',
          why: '8 tens + 6 tens = 14 tens (140), raising the running total from 700 to 840.',
          runningResult: 'Total so far: 840',
        },
        {
          title: 'Step 3 · Add the ones to finish',
          highlight: '840 + 7 + 5',
          formula: '840 + 7 + 5 = 852',
          why: '7 + 5 = 12, and 840 + 12 = 852.',
          runningResult: 'Final: 852',
        },
      ],
    },
    interactiveExample: {
      expression: '376 + 248',
      answer: 624,
      intro:
        'Practise updating your running total from left to right on 376 + 248.',
      steps: [
        {
          prompt: 'Step 1 (hundreds): Compute 300 + 200',
          hint: 'Add the hundreds parts of 376 and 248.',
          expectedAnswer: 500,
          explanation: '300 + 200 = 500. Hold 500 as your starting total.',
        },
        {
          prompt: 'Step 2 (add tens): Compute 500 + 70 + 40',
          hint: '70 + 40 = 110. Add 110 to 500.',
          expectedAnswer: 610,
          explanation: '500 + 110 = 610.',
        },
        {
          prompt: 'Step 3 (add ones): Compute 610 + 6 + 8',
          hint: '6 + 8 = 14. Add 14 to 610.',
          expectedAnswer: 624,
          explanation: '610 + 14 = 624.',
        },
      ],
    },
  },
  {
    id: 'add-round-compensate',
    name: 'Round & Compensate',
    category: 'addition',
    status: 'available',
    hidden: true,
    shortDescription:
      'Round one number to a convenient multiple of 10 or 100, add, then undo the rounding.',
    difficulty: 'Beginner',
    prerequisites: ['Distance to the nearest 10 or 100'],
    supportedRange: 'Addends 1–4 away from a multiple of 10 or 100',
    whatItDoes:
      'Replaces an awkward addend with a clean round number, then adjusts by the tiny difference at the end.',
    whenUseful:
      'Use whenever either number sits 1 to 4 away from a multiple of 10 (like 68 or 52) or 100 (like 398 or 203).',
    whenNotToUse:
      'Skip when both numbers end in 5 (halfway between tens) or sit 5 away from a hundred—Left-to-Right Addition is simpler then.',
    methodSteps: [
      'Spot an addend that is 1 to 4 away from a round multiple of 10 or 100.',
      'Add using the round number instead.',
      'Undo the shift: if you rounded up, subtract the extra; if you rounded down, add the missing amount back.',
    ],
    progressiveExamples: [
      {
        level: 'Easy',
        expression: '68 + 47',
        answer: 115,
        walkThrough: 'Round 68 up to 70 (+2 extra): 70 + 47 = 117, then subtract 2 → 115.',
      },
      {
        level: 'Medium',
        expression: '346 + 52',
        answer: 398,
        walkThrough: 'Round 52 down to 50 (held back 2): 346 + 50 = 396, then add 2 back → 398.',
      },
      {
        level: 'Hard',
        expression: '398 + 457',
        answer: 855,
        walkThrough: 'Round 398 up to 400 (+2 extra): 400 + 457 = 857, then subtract 2 → 855.',
      },
    ],
    commonMistake:
      'Compensating in the wrong direction: rounding UP added extra, so you must SUBTRACT that extra; rounding DOWN held some back, so you must ADD it back.',
    generatorKey: 'add_round',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
    workedExample: {
      expression: '68 + 47',
      answer: 115,
      summary:
        'Rounding 68 up to 70 adds 2 extra, so subtract 2 at the end. (If you round down instead—such as 52 → 50—add the missing 2 back.)',
      steps: [
        {
          title: 'Step 1 · Round 68 up to 70',
          highlight: '68 → 70 (+2 extra)',
          formula: '68 + 2 = 70',
          why: '70 is effortless to add mentally, and you remember that you added 2 extra.',
          runningResult: 'Shift: +2 extra',
        },
        {
          title: 'Step 2 · Add with the round number',
          highlight: '70 + 47',
          formula: '70 + 47 = 117',
          why: 'Adding 70 only changes the tens place, giving 117 immediately.',
          runningResult: '117 (2 too high)',
        },
        {
          title: 'Step 3 · Undo the rounding (subtract 2)',
          highlight: '117 − 2',
          formula: '117 − 2 = 115',
          why: 'Because rounding up added 2 extra, taking back 2 restores the exact sum. (Opposite case: for 52 + 47, round 52 down to 50 → 97, then add 2 back → 99.)',
          runningResult: 'Final: 115',
        },
      ],
    },
    interactiveExample: {
      expression: '297 + 164',
      answer: 461,
      intro:
        '297 is 3 below 300. Use Round & Compensate step by step on 297 + 164.',
      steps: [
        {
          prompt: 'Step 1: Round 297 up to 300, then add 300 + 164',
          hint: 'Adding 300 increases the hundreds digit by 3.',
          expectedAnswer: 464,
          explanation: '300 + 164 = 464. Since 300 is 3 higher than 297, 464 is 3 too high.',
        },
        {
          prompt: 'Step 2: Subtract the extra 3 from 464',
          hint: 'Compute 464 − 3.',
          expectedAnswer: 461,
          explanation: '464 − 3 = 461.',
        },
      ],
    },
  },

  // ===========================================================================
  // SUBTRACTION — AVAILABLE & ARCHIVED TECHNIQUES
  // ===========================================================================
  {
    id: 'sub-place-value',
    name: 'Place-Value Decomposition',
    category: 'subtraction',
    status: 'available',
    shortDescription:
      'Subtract the hundreds, then the tens, then the ones from a running total.',
    difficulty: 'Beginner',
    prerequisites: ['Place value (hundreds, tens, ones)', 'Counting back by tens'],
    supportedRange: '2-digit − 2-digit, 3-digit − 2-digit, and 3-digit − 3-digit differences',
    whatItDoes:
      'Keeps the first number whole and breaks the second number into hundreds, tens, and ones so you subtract one clean piece at a time from left to right.',
    whenUseful:
      'Works reliably for every whole-number subtraction, including multi-place borrows and zeros in the middle digit like 705 − 268.',
    whenNotToUse:
      'When subtracting a round number like 300 or a tiny difference like 402 − 399, compute directly in a single step.',
    methodSteps: [
      'Keep the first number whole as your starting total.',
      'Subtract the hundreds of the second number (if any) and say the new total.',
      'Subtract the tens of the second number from the running total.',
      'Subtract the ones to finish.',
    ],
    progressiveExamples: [
      {
        level: 'Easy',
        expression: '86 − 34',
        answer: 52,
        walkThrough: '86 − 30 = 56, then 56 − 4 = 52.',
      },
      {
        level: 'Medium',
        expression: '245 − 68',
        answer: 177,
        walkThrough: '245 − 60 = 185, then 185 − 8 = 177.',
      },
      {
        level: 'Hard',
        expression: '705 − 268',
        answer: 437,
        walkThrough: '705 − 200 = 505, then 505 − 60 = 445, then 445 − 8 = 437.',
      },
    ],
    commonMistake:
      'Flipping digits inside a column (writing 8 − 2 = 6 instead of subtracting 8 from the running total), or forgetting to update the running total after each place value.',
    supportsClassicArena: true,
    generatorKey: 'sub_place_value',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
    workedExample: {
      expression: '742 − 368',
      answer: 374,
      summary:
        'Split 368 into 300 + 60 + 8 and subtract each part from 742 in order from left to right.',
      steps: [
        {
          title: 'Step 1 · Subtract the hundreds',
          highlight: '742 − [3]68',
          formula: '742 − 300 = 442',
          why: 'Taking away 3 hundreds drops 742 straight to 442 while leaving 68 left to subtract.',
          runningResult: 'Total so far: 442',
        },
        {
          title: 'Step 2 · Subtract the tens',
          highlight: '442 − 60',
          formula: '442 − 60 = 382',
          why: 'Step back 6 tens from 442: 442 − 40 = 402, and 20 more gives 382.',
          runningResult: 'Total so far: 382',
        },
        {
          title: 'Step 3 · Subtract the ones',
          highlight: '382 − 8',
          formula: '382 − 8 = 374',
          why: 'Taking away the final 8 ones from 382 lands on 374.',
          runningResult: 'Final: 374',
        },
      ],
    },
    interactiveExample: {
      expression: '623 − 257',
      answer: 366,
      intro:
        'Practise updating your running total from left to right on 623 − 257 by subtracting 200, then 50, then 7.',
      steps: [
        {
          prompt: 'Step 1 (hundreds): Compute 623 − 200',
          hint: 'Subtract 2 hundreds from 623.',
          expectedAnswer: 423,
          explanation: '623 − 200 = 423. Hold 423 as your running total.',
        },
        {
          prompt: 'Step 2 (tens): Compute 423 − 50',
          hint: 'Count back 5 tens from 423 (423 − 20 = 403, then minus 30).',
          expectedAnswer: 373,
          explanation: '423 − 50 = 373.',
        },
        {
          prompt: 'Step 3 (ones): Compute 373 − 7',
          hint: 'Subtract the final 7 ones from 373.',
          expectedAnswer: 366,
          explanation: '373 − 7 = 366.',
        },
      ],
    },
  },
  {
    id: 'sub-round-up-fix',
    name: 'Round Up and Fix',
    category: 'subtraction',
    status: 'available',
    hidden: true,
    shortDescription:
      'Make the number you subtract a round number, subtract it, then correct.',
    difficulty: 'Beginner',
    prerequisites: ['Distance up to the next 10 or 100'],
    supportedRange: 'Subtracted number is 1–4 below a round 10 or 100',
    whatItDoes:
      'Avoids borrowing by subtracting a slightly larger round number first, then adding back the overshoot.',
    whenUseful:
      'Use whenever the number being subtracted ends in 6, 7, 8, or 9 (or sits 1 to 4 below a multiple of 100, such as 398).',
    whenNotToUse:
      'If subtracting from 100, 1,000, or 10,000, Complement Subtraction is even faster. And if no digits require borrowing (like 89 − 23), just subtract directly.',
    methodSteps: [
      'Round the number you subtract UP to the next round 10 or 100.',
      'Subtract that clean round number.',
      'Add back the small amount you rounded up by, because subtracting the round number removed too much.',
    ],
    progressiveExamples: [
      {
        level: 'Easy',
        expression: '83 − 47',
        answer: 36,
        walkThrough: '47 is 3 below 50. 83 − 50 = 33, then add 3 back → 36.',
      },
      {
        level: 'Medium',
        expression: '215 − 78',
        answer: 137,
        walkThrough: '78 is 2 below 80. 215 − 80 = 135, then add 2 back → 137.',
      },
      {
        level: 'Hard',
        expression: '742 − 398',
        answer: 344,
        walkThrough: '398 is 2 below 400. 742 − 400 = 342, then add 2 back → 344.',
      },
    ],
    commonMistake:
      'Subtracting the adjustment twice instead of adding it back—remember, subtracting 50 instead of 47 took away 3 too many, so 3 must go back.',
    generatorKey: 'sub_roundup',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
    workedExample: {
      expression: '83 − 47',
      answer: 36,
      summary:
        'Subtracting 50 instead of 47 removes 3 too many, so adding 3 back gives the exact difference with zero borrowing.',
      steps: [
        {
          title: 'Step 1 · Round 47 up to 50',
          highlight: '47 is 3 below 50',
          formula: '47 + 3 = 50',
          why: 'Subtracting 50 needs no borrowing at all, and we note the overshoot of 3.',
          runningResult: 'Overshoot: 3',
        },
        {
          title: 'Step 2 · Subtract the round number',
          highlight: '83 − 50',
          formula: '83 − 50 = 33',
          why: '8 tens minus 5 tens leaves 3 tens and 3 ones.',
          runningResult: '33 (3 too low)',
        },
        {
          title: 'Step 3 · Add the 3 back',
          highlight: '33 + 3',
          formula: '33 + 3 = 36',
          why: 'Because subtracting 50 removed 3 too many, 3 goes back to give 36.',
          runningResult: 'Final: 36',
        },
      ],
    },
    interactiveExample: {
      expression: '215 − 78',
      answer: 137,
      intro:
        'Practise Round Up and Fix on 215 − 78 without borrowing.',
      steps: [
        {
          prompt: 'Step 1: Round 78 up to 80 and subtract (215 − 80)',
          hint: 'Count back 8 tens from 215.',
          expectedAnswer: 135,
          explanation: '215 − 80 = 135.',
        },
        {
          prompt: 'Step 2: 80 took away 2 too many. Compute 135 + 2',
          hint: 'Add back the difference between 80 and 78.',
          expectedAnswer: 137,
          explanation: '135 + 2 = 137.',
        },
      ],
    },
  },
  {
    id: 'sub-constant-difference',
    name: 'Constant Difference Shifting',
    category: 'subtraction',
    status: 'coming_soon',
    hidden: true,
    shortDescription: 'Shift both numbers by the same amount to eliminate borrowing completely.',
    difficulty: 'Beginner',
    prerequisites: ['Mental addition'],
    supportedRange: '2-digit & 3-digit differences',
    whatItDoes: 'Uses a − b = (a + k) − (b + k) to turn the subtrahend into a round number.',
    whenUseful: 'Turns 83 − 48 into 85 − 50 = 35 with zero borrowing.',
    whenNotToUse: 'Unnecessary when digits already subtract without borrowing (e.g. 87 − 32).',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
  },
  {
    id: 'sub-complement',
    name: 'Complement Subtraction',
    category: 'subtraction',
    status: 'available',
    hidden: true,
    shortDescription:
      'Subtracting from 100, 1,000, or 10,000 needs no borrowing.',
    difficulty: 'Intermediate',
    prerequisites: ['Pairs summing to 9 and 10'],
    supportedRange: '100 − x, 1,000 − x, and 10,000 − x',
    whatItDoes:
      'Reads off each digit of N − x directly from left to right without cascading borrows across zeros.',
    whenUseful:
      'Ideal for making change and any subtraction from 100, 1,000, or 10,000.',
    whenNotToUse:
      'Only applies when subtracting from a power of 10 (100, 1,000, 10,000). For general subtractions, use Round Up and Fix.',
    exactRule:
      'Pad x with leading zeros so it has one digit fewer than N. Subtract each digit from 9, except the LAST NON-ZERO digit, which is subtracted from 10. Any zeros after that digit stay zero.',
    methodSteps: [
      'Pad x with leading zeros so it has one digit fewer than N (e.g. 57 becomes 057 when subtracting from 1000).',
      'Subtract each leading digit from 9.',
      'Subtract the LAST NON-ZERO digit from 10.',
      'Any zeros after that last non-zero digit stay 0.',
    ],
    progressiveExamples: [
      {
        level: 'Easy',
        expression: '100 − 36',
        answer: 64,
        walkThrough: 'Digits 3 and 6: 9 − 3 = 6, 10 − 6 = 4 → 64.',
      },
      {
        level: 'Medium',
        expression: '1000 − 57',
        answer: 943,
        walkThrough: 'Pad to 057: 9 − 0 = 9, 9 − 5 = 4, 10 − 7 = 3 → 943. (Trailing zero example: 1000 − 350 → 9 − 3 = 6, 10 − 5 = 5, 0 stays 0 → 650.)',
      },
      {
        level: 'Hard',
        expression: '10000 − 4200',
        answer: 5800,
        walkThrough: '4 digits: 9 − 4 = 5, last non-zero is 2 so 10 − 2 = 8, last two zeros stay 0 → 5800.',
      },
    ],
    commonMistake:
      'Forgetting to pad short numbers with leading zeros (turning 1000 − 57 into 43 instead of 943), or subtracting trailing zeros from 9/10 instead of keeping them as 0.',
    generatorKey: 'sub_complement',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
    workedExample: {
      expression: '1000 − 357',
      answer: 643,
      summary:
        'Subtract each digit from 9, except the last non-zero digit (taken from 10), and keep trailing zeros as 0. Examples: 1000 − 350 = 650, 1000 − 57 = 943 (057), 10000 − 4200 = 5800.',
      steps: [
        {
          title: 'Step 1 · Pad 357 to 3 digits',
          highlight: '3 digits (one fewer than 1000)',
          formula: '3 | 5 | 7',
          why: '1000 has 4 digits, so x needs 3 digits. Notice 57 would pad to 057, and 4200 already has 4 digits for 10000.',
          runningResult: '_ _ _',
        },
        {
          title: 'Step 2 · Hundreds digit from 9',
          highlight: '[3]57 → 9 − 3',
          formula: '9 − 3 = 6',
          why: 'Every digit before the last non-zero digit pairs to 9 (900 + 90 + 10 = 1000).',
          runningResult: '6 _ _',
        },
        {
          title: 'Step 3 · Tens digit from 9',
          highlight: '3[5]7 → 9 − 5',
          formula: '9 − 5 = 4',
          why: '5 is not the last non-zero digit here, so subtract from 9. (In 1000 − 350, 5 IS the last non-zero digit, so 10 − 5 = 5 and the final 0 stays 0 → 650.)',
          runningResult: '6 4 _',
        },
        {
          title: 'Step 4 · Last non-zero digit (7) from 10',
          highlight: '35[7] → 10 − 7',
          formula: '10 − 7 = 3',
          why: 'The last non-zero digit is subtracted from 10, completing 643.',
          runningResult: 'Final: 643',
        },
      ],
    },
    interactiveExample: {
      expression: '1000 − 350',
      answer: 650,
      intro:
        'Watch how trailing zeros work on 1000 − 350: subtract from 9 until the LAST non-zero digit (5), take 5 from 10, and keep the trailing 0.',
      steps: [
        {
          prompt: 'Step 1 (hundreds digit 3): Compute 9 − 3',
          hint: 'Subtract the first digit from 9.',
          expectedAnswer: 6,
          explanation: '9 − 3 = 6.',
        },
        {
          prompt: 'Step 2 (last non-zero digit 5): Compute 10 − 5',
          hint: 'Because the final digit is 0, 5 is the LAST NON-ZERO digit—subtract 5 from 10.',
          expectedAnswer: 5,
          explanation: '10 − 5 = 5.',
        },
        {
          prompt: 'Step 3 (trailing 0 stays 0): Enter the full answer 6 | 5 | 0',
          hint: 'Any zeros after the last non-zero digit stay 0.',
          expectedAnswer: 650,
          explanation: 'Putting 6, 5, and 0 together gives 650.',
        },
      ],
    },
  },

  // ===========================================================================
  // DIVISION — ONE METHOD: LEFT-TO-RIGHT SHORT DIVISION
  // ===========================================================================
  {
    id: 'short-division',
    name: 'Short Division',
    category: 'division',
    status: 'available',
    shortDescription:
      'Divide left to right one digit at a time, carry the leftover, and check by multiplying.',
    difficulty: 'Beginner',
    prerequisites: ['Multiplication facts up to 9 × 9'],
    supportedRange: 'Exact division by 2–9 (dividends up to 1,999)',
    whatItDoes:
      'Splits any exact division into quick one-digit questions using multiplication facts from left to right.',
    whenUseful:
      'Use whenever dividing whole numbers by a single digit (2–9) with no remainder.',
    whenNotToUse:
      'Not for two-digit divisors, decimals, or problems that leave a remainder at the end.',
    exactRule:
      'Work left to right. Take the working number (leftover joined to the next digit), ask how many times the divisor fits, write one answer digit, and pass the leftover to the next digit. Always check: divisor × answer = dividend.',
    methodSteps: [
      'Start at the left. If the first digit is smaller than the divisor, join the first two digits together (so 864 ÷ 9 starts with 86, never 0).',
      'Ask how many times the divisor fits into the working number without going over, using your multiplication facts.',
      'Write that single digit (0–9) in the answer slot and note the leftover amount.',
      'Join the leftover to the next dividend digit to form the next working number. If the divisor fits 0 times, write 0 and keep the whole digit as the leftover.',
      'Finish with the check: divisor × answer must equal the dividend.',
    ],
    progressiveExamples: [
      {
        level: 'Easy',
        expression: '48 ÷ 6',
        answer: 8,
        walkThrough:
          'Division undoes multiplication: 4 < 6, so take 48. Ask 6 × ? = 48 → 8, left over 0. Check: 6 × 8 = 48.',
      },
      {
        level: 'Medium',
        expression: '84 ÷ 7',
        answer: 12,
        walkThrough:
          'One step at a time: 8 ÷ 7 = 1 (7 × 1 = 7), left over 1. Join 4 → 14. 14 ÷ 7 = 2, left over 0. Check: 7 × 12 = 84.',
      },
      {
        level: 'Hard',
        expression: '864 ÷ 9',
        answer: 96,
        walkThrough:
          '8 < 9 so start with two digits: 86 ÷ 9 = 9 (9 × 9 = 81), left over 5. Join 4 → 54. 54 ÷ 9 = 6, left over 0. Check: 9 × 96 = 864.',
      },
      {
        level: 'Hard',
        expression: '618 ÷ 6',
        answer: 103,
        walkThrough:
          '6 ÷ 6 = 1 (left over 0). Next digit 1: 1 ÷ 6 = 0 (left over 1) — write the inside zero! Join 8 → 18. 18 ÷ 6 = 3. Check: 6 × 103 = 618.',
      },
    ],
    commonMistake:
      'Skipping an inside zero (writing 13 instead of 103 for 618 ÷ 6) or writing a leading zero (096 instead of 96 for 864 ÷ 9). Multiply back to catch it immediately.',
    supportsClassicArena: true,
    generatorKey: 'short_division',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
    workedExample: {
      expression: '864 ÷ 9',
      answer: 96,
      summary:
        'Because 8 is smaller than 9, start with two digits (86), pass the leftover 5 into 54, and verify with 9 × 96 = 864.',
      steps: [
        {
          title: 'Start with two digits',
          highlight: '86',
          formula: '86 ÷ 9 = 9 (9 × 9 = 81)',
          why: '8 < 9, so combine the first two digits into 86 — never write a leading 0.',
          runningResult: '9 (left over 5)',
        },
        {
          title: 'Join the leftover to the next digit',
          highlight: '54',
          formula: '54 ÷ 9 = 6 (9 × 6 = 54)',
          why: 'Leftover 5 joined to 4 gives 54. 9 fits exactly 6 times with 0 left over.',
          runningResult: '96 (left over 0)',
        },
        {
          title: 'Check by multiplying',
          highlight: '9 × 96',
          formula: '9 × 96 = 864',
          why: 'Multiplying divisor × answer confirms every digit and leftover.',
          runningResult: '96 ✓',
        },
      ],
    },
    interactiveExample: {
      expression: '618 ÷ 6',
      answer: 103,
      intro:
        'Try a division with a zero inside the answer — write 0 whenever the divisor does not fit into a working digit.',
      steps: [
        {
          prompt: 'Step 1: How many times does 6 fit into 6?',
          hint: '6 × ? = 6',
          expectedAnswer: 1,
          explanation: '6 × 1 = 6, so the first digit is 1 with 0 left over.',
        },
        {
          prompt: 'Step 2: Bring down 1. How many times does 6 fit into 1?',
          hint: '1 is smaller than 6, so write 0 and keep 1 left over.',
          expectedAnswer: 0,
          explanation: '6 × 0 = 0, so write the inside 0 and carry 1 left over.',
        },
        {
          prompt: 'Step 3: Join leftover 1 to 8 → 18. How many times does 6 fit into 18?',
          hint: '6 × ? = 18',
          expectedAnswer: 3,
          explanation: '6 × 3 = 18 with 0 left over. Answer: 103. Check: 6 × 103 = 618.',
        },
      ],
    },
  },
  // Legacy planned entries hidden so the Division library shows exactly one method.
  {
    id: 'div-by-5',
    name: 'Dividing by 5 (Double & Shift)',
    category: 'division',
    status: 'coming_soon',
    hidden: true,
    shortDescription: 'Double the dividend and divide by 10 instead of dividing by 5.',
    difficulty: 'Beginner',
    prerequisites: ['Doubling 2-digit & 3-digit numbers'],
    supportedRange: 'Multiples of 5 & decimals',
    whatItDoes: 'Uses n ÷ 5 = (2n) ÷ 10.',
    whenUseful: 'Converts awkward ÷ 5 into instant doubling.',
    whenNotToUse: 'Watch decimal placement when the result is not a whole number.',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
  },
  {
    id: 'div-scaling',
    name: 'Halving Both Sides',
    category: 'division',
    status: 'coming_soon',
    hidden: true,
    shortDescription: 'Simplify even division problems like 144 ÷ 16 down to 72 ÷ 8 = 9.',
    difficulty: 'Intermediate',
    prerequisites: ['Even halving'],
    supportedRange: 'Even dividends & divisors',
    whatItDoes: 'Divides dividend and divisor by common powers of 2.',
    whenUseful: 'Whenever both numbers are even or share factors like 4 or 6.',
    whenNotToUse: 'Do not scale only one side; both must be divided by the same factor.',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
  },

  // ===========================================================================
  // PERCENTAGES — ONE METHOD: BUILD FROM 10% AND 5%
  // ===========================================================================
  {
    id: 'pct-10-5',
    name: '10% & 5% Building Blocks',
    category: 'percentages',
    status: 'available',
    shortDescription:
      'Find 10% by dividing by 10, scale by the tens digit, and add 5% (half of 10%) when needed.',
    difficulty: 'Beginner',
    prerequisites: ['Dividing by 10', 'Halving numbers (including decimals)'],
    supportedRange: 'Multiples of 5% (5%–95%) of any whole-number amount (exact up to 2 decimals)',
    whatItDoes:
      'Turns any "Find X% of N" question (for multiples of 5% and any whole-number amount) into simple 10% and 5% building blocks. 10% of an amount is not always a whole number (for example, 10% of 11 = 1.1) — that is completely normal, decimal answers are valid, and the exact same method still works.',
    whenUseful:
      'Whenever finding a multiple-of-5 percentage (5%, 10%, 35%, 75%, etc.) mentally — whether the result is a whole number or an exact decimal.',
    whenNotToUse:
      'Not for 1% steps, non-multiples of 5%, discounts, percentage change, reverse percentages, or fractions.',
    exactRule:
      'Step 1: Find 10% by dividing the amount by 10 (decimal answers like 1.1 or 6.5 are normal and valid). Step 2: Multiply by the tens digit of the percentage (skip if the percentage is 5%). Step 3: If the percentage ends in 5, find 5% (half of 10%) and add it to the running total.',
    methodSteps: [
      'Find 10% of the amount by dividing by 10 — move the decimal point one place left. It is not always a whole number (even on Easy: 10% of 11 = 1.1), and that is completely normal.',
      'If the percentage is 10% or more, multiply that 10% value by the tens digit (e.g., for 35% multiply by 3; for 75% multiply by 7).',
      'If the percentage ends in 5, find 5% by halving the 10% value (at most 2 decimal places).',
      'Add the 5% piece to your running total to get the exact answer. Leave off extra trailing zeros (6.5 not 6.50, 60 not 60.00).',
    ],
    progressiveExamples: [
      {
        level: 'Easy',
        expression: '10% of 11',
        answer: 1.1,
        walkThrough:
          'Divide by 10: 11 ÷ 10 = 1.1. Even Easy questions can have a decimal — 10% of an amount is not always a whole number, and the exact same method works.',
      },
      {
        level: 'Easy',
        expression: '30% of 150',
        answer: 45,
        walkThrough:
          'Find 10%: 150 ÷ 10 = 15. Multiply by the tens digit (3): 3 × 15 = 45. No 5% step needed.',
      },
      {
        level: 'Medium',
        expression: '40% of 150',
        answer: 60,
        walkThrough:
          'Find 10%: 150 ÷ 10 = 15. Multiply by 4: 4 × 15 = 60. No 5% step needed.',
      },
      {
        level: 'Medium',
        expression: '5% of 11',
        answer: 0.55,
        walkThrough:
          'Find 10%: 11 ÷ 10 = 1.1. No tens part (0 tens). Take half of 1.1: 1.1 ÷ 2 = 0.55.',
      },
      {
        level: 'Hard',
        expression: '15% of 73',
        answer: 10.95,
        walkThrough:
          '10% of 73 = 7.3. 1 × 7.3 = 7.3. 5% = half of 7.3 = 3.65. Add: 7.3 + 3.65 = 10.95.',
      },
      {
        level: 'Hard',
        expression: '45% of 127',
        answer: 57.15,
        walkThrough:
          '10% of 127 = 12.7. Multiply by 4: 4 × 12.7 = 50.8. 5% = half of 12.7 = 6.35. Add: 50.8 + 6.35 = 57.15.',
      },
      {
        level: 'Hard',
        expression: '75% of 83',
        answer: 62.25,
        walkThrough:
          '10% of 83 = 8.3. Multiply by 7: 7 × 8.3 = 58.1. 5% = half of 8.3 = 4.15. Add: 58.1 + 4.15 = 62.25.',
      },
    ],
    commonMistake:
      'Forgetting to halve the 10% value for the 5% piece (adding 10% instead of 5%), halving the original amount instead of 10%, or rounding a valid decimal like 6.5 or 22.75.',
    supportsClassicArena: true,
    generatorKey: 'pct_10_5',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
    workedExample: {
      expression: '35% of 65',
      answer: 22.75,
      summary:
        '10% of 65 is 6.5 (decimals are normal!). Multiply by 3 for 19.5, find 5% (half of 6.5 = 3.25), and add for 22.75.',
      steps: [
        {
          title: 'Find 10% of the amount',
          highlight: '65 ÷ 10',
          formula: '10% of 65 = 6.5',
          why: 'Dividing by 10 gives the base building block. A decimal here is normal and valid.',
          runningResult: '10% = 6.5',
        },
        {
          title: 'Multiply by the tens digit',
          highlight: '3 × 6.5',
          formula: '3 × 6.5 = 19.5',
          why: '35% has 3 tens, so three 10% pieces make 30%.',
          runningResult: '19.5',
        },
        {
          title: 'Find 5% (half of 10%)',
          highlight: '6.5 ÷ 2',
          formula: '5% = 3.25',
          why: 'Because 35% ends in 5, take half of 6.5 (at most 2 decimal places).',
          runningResult: '19.5 + 3.25',
        },
        {
          title: 'Add 5% to the running total',
          highlight: '19.5 + 3.25',
          formula: '19.5 + 3.25 = 22.75',
          why: 'Combining 30% and 5% gives the exact decimal answer.',
          runningResult: '22.75 ✓',
        },
      ],
    },
    interactiveExample: {
      expression: '35% of 65',
      answer: 22.75,
      intro:
        '10% of an amount is not always a whole number — that is normal and decimal answers are valid. Build 35% of 65 with the exact same 10% and 5% steps.',
      steps: [
        {
          prompt: 'Step 1: What is 10% of 65?',
          hint: 'Divide 65 by 10 (move the decimal point one place left).',
          expectedAnswer: 6.5,
          explanation: '65 ÷ 10 = 6.5. Decimal building blocks are completely valid.',
        },
        {
          prompt: 'Step 2: What is 3 × 6.5 (for 30%)?',
          hint: '3 × 6 = 18 and 3 × 0.5 = 1.5.',
          expectedAnswer: 19.5,
          explanation: '3 × 6.5 = 19.5.',
        },
        {
          prompt: 'Step 3: What is 5% (half of 6.5)?',
          hint: 'Half of 6 is 3 and half of 0.5 is 0.25.',
          expectedAnswer: 3.25,
          explanation: '6.5 ÷ 2 = 3.25.',
        },
        {
          prompt: 'Step 4: Add 19.5 + 3.25 to finish.',
          hint: '19.5 + 3 = 22.5, then add 0.25.',
          expectedAnswer: 22.75,
          explanation: '19.5 + 3.25 = 22.75, so 35% of 65 = 22.75.',
        },
      ],
    },
  },
  // Legacy planned entries hidden so the Percentages library shows strictly one method.
  {
    id: 'pct-10-1-chunks',
    name: '10%, 5% & 1% Building Blocks',
    category: 'percentages',
    status: 'coming_soon',
    hidden: true,
    shortDescription: 'Assemble percentages like 15%, 12%, or 22% by combining 10%, half of 10%, and 1%.',
    difficulty: 'Beginner',
    prerequisites: ['Dividing by 10 and 100'],
    supportedRange: 'Any percentage & amount',
    whatItDoes: 'Builds exact percentages from decimal-shifted base pieces.',
    whenUseful: 'Tips, discounts, tax estimates, and quick comparisons.',
    whenNotToUse: 'When a clean fraction like 25% (÷4) or 33.3% (÷3) is quicker.',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
  },
  {
    id: 'pct-symmetry',
    name: 'Percentage Symmetry (x% of y = y% of x)',
    category: 'percentages',
    status: 'coming_soon',
    hidden: true,
    shortDescription: 'Flip hard percentages like 16% of 25 into 25% of 16 = 4.',
    difficulty: 'Beginner',
    prerequisites: ['Basic fraction equivalents'],
    supportedRange: 'Symmetric percentage pairs',
    whatItDoes: 'Exploits (x / 100)·y = (y / 100)·x whenever the second number makes an easier percentage.',
    whenUseful: 'When the base number is 25, 50, 20, or 10.',
    whenNotToUse: 'If neither number gives a friendly percentage, build from 10% and 1%.',
    completionCriteria: DEFAULT_COMPLETION_CRITERIA,
  },
];

export function getTechniqueById(id: string): TechniqueDef | undefined {
  return TECHNIQUES.find((t) => t.id === id);
}

export function getTechniquesByCategory(category: TopicId): TechniqueDef[] {
  return TECHNIQUES.filter((t) => t.category === category && !t.hidden);
}

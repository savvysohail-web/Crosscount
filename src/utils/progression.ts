import {
  AchievementDef,
  AvatarFrameId,
  CrestId,
  DailyActivitySummary,
  DailyQuest,
  Difficulty,
  PadStyleId,
  PlayerProfile,
  RotatingChallengeDef,
  RotatingChallengeKind,
  ThemeId,
} from '../types/game';
import { TECHNIQUES } from '../data/techniques';
import { createSeededRng } from './math';
import { computeTechniqueMastery } from './techniquePractice';

export const MAX_LEVEL = 50;

export interface LevelInfo {
  level: number;
  title: string;
  currentXp: number;
  xpIntoLevel: number;
  xpNeededForLevel: number;
  progress: number; // 0..1
  isMaxLevel: boolean;
}

const RANK_TITLES = [
  'Apprentice',
  'Digit Learner',
  'Carry Finder',
  'Crosswise Adept',
  'Mental Tactician',
  'Rapid Solver',
  'Precision Master',
  'Velocity Ace',
  'Vedic Scholar',
  'Grand Calculator',
];

export function xpRequiredForLevel(lvl: number): number {
  if (lvl <= 1) return 0;
  // Cumulative XP needed to reach `lvl` (step cost for i -> i+1 is 80 + i * 40)
  // Lv2: 120, Lv3: 280, Lv4: 480, Lv5: 720, etc.
  let total = 0;
  for (let i = 1; i < lvl; i++) {
    total += 80 + i * 40;
  }
  return total;
}

export function getLevelInfo(xp: number): LevelInfo {
  const safeXp = Number.isFinite(xp) && xp > 0 ? Math.floor(xp) : 0;
  let level = 1;
  while (level < MAX_LEVEL && safeXp >= xpRequiredForLevel(level + 1)) {
    level++;
  }
  const isMaxLevel = level >= MAX_LEVEL;
  const floorXp = xpRequiredForLevel(level);
  const title = RANK_TITLES[Math.min(level - 1, RANK_TITLES.length - 1)];

  if (isMaxLevel) {
    return {
      level: MAX_LEVEL,
      title,
      currentXp: safeXp,
      xpIntoLevel: 0,
      xpNeededForLevel: 0,
      progress: 1,
      isMaxLevel: true,
    };
  }

  const ceilXp = xpRequiredForLevel(level + 1);
  const xpIntoLevel = safeXp - floorXp;
  const xpNeededForLevel = Math.max(1, ceilXp - floorXp);

  return {
    level,
    title,
    currentXp: safeXp,
    xpIntoLevel,
    xpNeededForLevel,
    progress: Math.min(1, Math.max(0, xpIntoLevel / xpNeededForLevel)),
    isMaxLevel: false,
  };
}

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(dateKey: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const y = Number(match[1]);
  const m = Number(match[2]);
  const d = Number(match[3]);
  const dt = new Date(y, m - 1, d);
  if (
    dt.getFullYear() !== y ||
    dt.getMonth() !== m - 1 ||
    dt.getDate() !== d
  ) {
    return null;
  }
  return dt;
}

export function addDaysToKey(dateKey: string, deltaDays: number): string {
  const dt = parseDateKey(dateKey) ?? new Date();
  const shifted = new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + deltaDays);
  return getTodayKey(shifted);
}

export function getYesterdayKey(date = new Date()): string {
  const prev = new Date(date.getFullYear(), date.getMonth(), date.getDate() - 1);
  return getTodayKey(prev);
}

/**
 * Returns the 7 local YYYY-MM-DD keys for the Monday..Sunday week containing `date`.
 */
export function getWeekDateKeys(date = new Date()): Array<{
  dateKey: string;
  shortDay: string;
  dayNumber: number;
}> {
  const mondayOffset = (date.getDay() + 6) % 7; // Mon=0 .. Sun=6
  const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  const result: Array<{ dateKey: string; shortDay: string; dayNumber: number }> = [];
  for (let i = 0; i < 7; i++) {
    const dt = new Date(
      date.getFullYear(),
      date.getMonth(),
      date.getDate() - mondayOffset + i
    );
    result.push({
      dateKey: getTodayKey(dt),
      shortDay: labels[i],
      dayNumber: dt.getDate(),
    });
  }
  return result;
}

export interface MonthCalendarDay {
  dateKey: string;
  day: number;
}

/**
 * Builds Monday-aligned calendar cells for a given local year and 0-based monthIndex.
 */
export function getMonthCalendarGrid(
  year: number,
  monthIndex: number
): {
  monthLabel: string;
  leadingEmpty: number;
  days: MonthCalendarDay[];
} {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const resolvedYear = firstOfMonth.getFullYear();
  const resolvedMonth = firstOfMonth.getMonth();
  const daysInMonth = new Date(resolvedYear, resolvedMonth + 1, 0).getDate();
  const leadingEmpty = (firstOfMonth.getDay() + 6) % 7; // Monday = 0 .. Sunday = 6

  const monthNames = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ];

  const days: MonthCalendarDay[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(resolvedYear, resolvedMonth, d);
    days.push({
      dateKey: getTodayKey(dt),
      day: d,
    });
  }

  return {
    monthLabel: `${monthNames[resolvedMonth]} ${resolvedYear}`,
    leadingEmpty,
    days,
  };
}

export function formatFriendlyDate(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  if (!dt) return dateKey;
  return dt.toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatDurationShort(totalSeconds: number): string {
  const rounded = Math.max(0, Math.round(totalSeconds));
  if (rounded < 60) return `${rounded}s`;
  const mins = Math.floor(rounded / 60);
  const secs = rounded % 60;
  if (mins < 60) return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`;
}

/**
 * A calendar day counts toward the daily streak once meaningful practice occurs:
 * at least 3 attempted questions with at least 1 correct answer, or a completed Daily Challenge.
 */
export function isMeaningfulPracticeDay(
  summary: DailyActivitySummary | undefined,
  hasDailyCompletion = false
): boolean {
  if (hasDailyCompletion) return true;
  if (!summary) return false;
  return summary.attempted >= 3 && summary.correct >= 1;
}

export function mergeDailyActivity(
  existingMap: Record<string, DailyActivitySummary>,
  dateKey: string,
  delta: {
    attempted?: number;
    correct?: number;
    sessions?: number;
    durationSec?: number;
    xpEarned?: number;
  }
): Record<string, DailyActivitySummary> {
  const prev = existingMap[dateKey] ?? {
    date: dateKey,
    attempted: 0,
    correct: 0,
    sessions: 0,
    durationSec: 0,
    xpEarned: 0,
  };
  return {
    ...existingMap,
    [dateKey]: {
      date: dateKey,
      attempted: prev.attempted + (delta.attempted ?? 0),
      correct: prev.correct + (delta.correct ?? 0),
      sessions: prev.sessions + (delta.sessions ?? 0),
      durationSec: Number((prev.durationSec + (delta.durationSec ?? 0)).toFixed(2)),
      xpEarned: prev.xpEarned + (delta.xpEarned ?? 0),
    },
  };
}

export function applyDailyStreakProgress(
  profile: Pick<
    PlayerProfile,
    'dailyStreak' | 'longestDailyStreak' | 'lastDailyDate' | 'dailyActivity' | 'dailyCompletions'
  >,
  dateKey: string
): {
  dailyStreak: number;
  longestDailyStreak: number;
  lastDailyDate: string | null;
} {
  const summary = profile.dailyActivity[dateKey];
  const hasDaily = Boolean(profile.dailyCompletions[dateKey]);
  const longestBase = Math.max(profile.longestDailyStreak, profile.dailyStreak);

  if (!isMeaningfulPracticeDay(summary, hasDaily)) {
    return {
      dailyStreak: profile.dailyStreak,
      longestDailyStreak: longestBase,
      lastDailyDate: profile.lastDailyDate,
    };
  }

  // Already counted today (or clock skewed behind lastDailyDate): never double-increment
  if (profile.lastDailyDate && profile.lastDailyDate >= dateKey) {
    return {
      dailyStreak: profile.dailyStreak,
      longestDailyStreak: longestBase,
      lastDailyDate: profile.lastDailyDate,
    };
  }

  const prevDayKey = addDaysToKey(dateKey, -1);
  const nextDailyStreak =
    profile.lastDailyDate === prevDayKey ? profile.dailyStreak + 1 : 1;

  return {
    dailyStreak: nextDailyStreak,
    longestDailyStreak: Math.max(longestBase, nextDailyStreak),
    lastDailyDate: dateKey,
  };
}

export function getTimeUntilNextDay(): { hours: number; minutes: number; seconds: number } {
  const now = new Date();
  const tomorrow = new Date(now);
  tomorrow.setHours(24, 0, 0, 0);
  const diff = Math.max(0, tomorrow.getTime() - now.getTime());
  const totalSec = Math.floor(diff / 1000);
  const hours = Math.floor(totalSec / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;
  return { hours, minutes, seconds };
}

export interface DailyChallengeConfig {
  date: string;
  difficulty: Difficulty;
  questionCount: number;
  title: string;
  subtitle: string;
  xpReward: number;
}

export function getDailyChallengeForDate(dateKey: string): DailyChallengeConfig {
  const rng = createSeededRng(`daily-config-${dateKey}`);
  const roll = rng();
  const difficulty: Difficulty = roll < 0.25 ? 0 : roll < 0.72 ? 1 : 2;
  const questionCount = difficulty === 2 ? 5 : 6;
  const titles: Record<Difficulty, string> = {
    0: 'Daily Warmup',
    1: 'Daily Crosswise',
    2: 'Daily Mastery',
  };
  const xpReward = difficulty === 0 ? 90 : difficulty === 1 ? 130 : 170;

  return {
    date: dateKey,
    difficulty,
    questionCount,
    title: titles[difficulty],
    subtitle: `${questionCount} curated 2-digit problems · Bonus for 100% accuracy`,
    xpReward,
  };
}

export const ROTATING_CHALLENGES: RotatingChallengeDef[] = [
  {
    id: 'accuracy',
    title: 'Precision Run',
    subtitle: 'Solve 8 problems at 88%+ accuracy',
    difficulty: 1,
    questionCount: 8,
    targetAccuracy: 88,
    xpReward: 110,
  },
  {
    id: 'speed',
    title: 'Speed Sprint',
    subtitle: 'Solve 6 Medium problems under 35s',
    difficulty: 1,
    questionCount: 6,
    targetSeconds: 35,
    xpReward: 120,
  },
  {
    id: 'no_mistake',
    title: 'Clean Slate',
    subtitle: 'Solve 5 Hard problems with 0 mistakes',
    difficulty: 2,
    questionCount: 5,
    maxErrors: 0,
    xpReward: 160,
  },
  {
    id: 'streak_surge',
    title: 'Streak Surge',
    subtitle: 'Solve 7 consecutive Easy problems cleanly',
    difficulty: 0,
    questionCount: 7,
    maxErrors: 0,
    xpReward: 95,
  },
];

export function getFeaturedRotatingChallenge(dateKey: string): RotatingChallengeDef {
  const rng = createSeededRng(`featured-challenge-${dateKey}`);
  const idx = Math.floor(rng() * ROTATING_CHALLENGES.length);
  return ROTATING_CHALLENGES[idx];
}

export function getAlternateRotatingChallenge(dateKey: string): RotatingChallengeDef {
  const featured = getFeaturedRotatingChallenge(dateKey);
  const idx = (ROTATING_CHALLENGES.findIndex((c) => c.id === featured.id) + 1) % ROTATING_CHALLENGES.length;
  return ROTATING_CHALLENGES[idx];
}

export function generateDailyQuests(dateKey: string): DailyQuest[] {
  const rng = createSeededRng(`quests-${dateKey}`);
  const pool: Array<Omit<DailyQuest, 'progress' | 'claimed'>> = [
    {
      id: 'q-solve-10',
      title: 'Daily Reps',
      description: 'Solve 10 questions in any mode',
      kind: 'solve_count',
      target: 10,
      xpReward: 60,
    },
    {
      id: 'q-race-1',
      title: 'Clock Runner',
      description: 'Complete a 60-second Race',
      kind: 'finish_race',
      target: 1,
      xpReward: 55,
    },
    {
      id: 'q-streak-5',
      title: 'Steady Hand',
      description: 'Reach a 5-answer streak',
      kind: 'reach_streak',
      target: 5,
      xpReward: 65,
    },
    {
      id: 'q-learn-2',
      title: 'Method Refresh',
      description: 'Complete 2 guided Learn sums',
      kind: 'learn_solve',
      target: 2,
      xpReward: 50,
    },
    {
      id: 'q-fast-3',
      title: 'Quick Reflex',
      description: 'Solve 3 questions under 4.0s each',
      kind: 'fast_solve',
      target: 3,
      xpReward: 75,
    },
  ];

  // Shuffle deterministically using Fisher-Yates
  const copy = [...pool];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }

  return copy.slice(0, 3).map((q) => ({
    ...q,
    progress: 0,
    claimed: false,
  }));
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first-steps',
    title: 'First Steps',
    description: 'Complete all 3 guided Learn lessons in any operation',
    category: 'learning',
    xpReward: 50,
    target: 3,
  },
  {
    id: 'tenfold',
    title: 'Tenfold',
    description: 'Solve 10 questions correctly',
    category: 'learning',
    xpReward: 40,
    target: 10,
  },
  {
    id: 'half-century',
    title: 'Half-Century',
    description: 'Solve 50 questions correctly',
    category: 'learning',
    xpReward: 80,
    target: 50,
  },
  {
    id: 'centurion',
    title: 'Centurion',
    description: 'Solve 100 questions correctly',
    category: 'learning',
    xpReward: 140,
    target: 100,
  },
  {
    id: 'precision-10',
    title: 'Clean Ten',
    description: 'Answer 10 questions in a row with 100% accuracy',
    category: 'accuracy',
    xpReward: 90,
    target: 10,
  },
  {
    id: 'streak-5',
    title: 'Streak Spark',
    description: 'Reach a 5-answer streak',
    category: 'streak',
    xpReward: 45,
    target: 5,
  },
  {
    id: 'streak-15',
    title: 'Unbroken Chain',
    description: 'Reach a 15-answer streak',
    category: 'streak',
    xpReward: 100,
    target: 15,
  },
  {
    id: 'streak-30',
    title: 'Relentless Focus',
    description: 'Reach a 30-answer streak',
    category: 'streak',
    xpReward: 180,
    target: 30,
  },
  {
    id: 'speed-25',
    title: 'Sharp Reflex',
    description: 'Solve a Medium or Hard problem under 2.5s',
    category: 'speed',
    xpReward: 95,
    target: 1,
  },
  {
    id: 'speed-18',
    title: 'Sub-Two Club',
    description: 'Solve any mental problem under 1.8s',
    category: 'speed',
    xpReward: 130,
    target: 1,
  },
  {
    id: 'race-12',
    title: 'Race Sprinter',
    description: 'Score 12 or more in a 60s Race',
    category: 'race',
    xpReward: 85,
    target: 12,
  },
  {
    id: 'race-20',
    title: 'Race Champion',
    description: 'Score 20 or more in a 60s Race',
    category: 'race',
    xpReward: 160,
    target: 20,
  },
  {
    id: 'daily-1',
    title: 'Daily Regular',
    description: 'Complete your first Daily Challenge',
    category: 'daily',
    xpReward: 60,
    target: 1,
  },
  {
    id: 'daily-7',
    title: 'Seven-Day Habit',
    description: 'Complete 7 Daily Challenges',
    category: 'daily',
    xpReward: 200,
    target: 7,
  },
  {
    id: 'add-explorer',
    title: 'Left-to-Right Thinker',
    description: 'Complete Left-to-Right Addition in the Learning Library',
    category: 'learning',
    xpReward: 90,
    target: 1,
  },
  {
    id: 'sub-explorer',
    title: 'Place-Value Solver',
    description: 'Complete Place-Value Decomposition in the Learning Library',
    category: 'learning',
    xpReward: 90,
    target: 1,
  },
  {
    id: 'library-trio',
    title: 'Method Collector',
    description: 'Master all 3 techniques in the Learning Library',
    category: 'learning',
    xpReward: 150,
    target: 3,
  },
];

export function getAchievementProgress(
  def: AchievementDef,
  profile: PlayerProfile
): number {
  const opBuckets = profile.operationDifficultyStats
    ? [
        profile.operationDifficultyStats.multiplication,
        profile.operationDifficultyStats.addition,
        profile.operationDifficultyStats.subtraction,
        profile.operationDifficultyStats.division,
        profile.operationDifficultyStats.percentages,
      ]
    : [profile.difficultyStats];

  let bestRaceOverall = 0;
  let fastestMedHard = 999;
  let fastestAny = 999;

  for (const bucket of opBuckets) {
    for (const d of [0, 1, 2] as Difficulty[]) {
      const ds = bucket[d];
      const raceScore = ds?.bestRace?.bestScore ?? 0;
      if (raceScore > bestRaceOverall) bestRaceOverall = raceScore;
      const fast = ds?.fastestTimeSec;
      if (typeof fast === 'number' && fast > 0) {
        if (fast < fastestAny) fastestAny = fast;
        if (d >= 1 && fast < fastestMedHard) fastestMedHard = fast;
      }
    }
  }
  const totalDaily = Object.keys(profile.dailyCompletions).length;

  switch (def.id) {
    case 'first-steps': {
      const byOp = profile.learnLessonsByOperation;
      const maxOp = byOp
        ? Math.max(
            byOp.multiplication,
            byOp.addition,
            byOp.subtraction,
            byOp.division ?? 0,
            byOp.percentages ?? 0
          )
        : 0;
      return Math.min(3, maxOp);
    }
    case 'tenfold':
    case 'half-century':
    case 'centurion':
      return Math.min(def.target, profile.totalCorrect);
    case 'precision-10':
      return profile.hasTenPerfect ? 10 : Math.min(10, profile.perfectTenRun);
    case 'streak-5':
    case 'streak-15':
    case 'streak-30':
      return Math.min(def.target, profile.bestStreak);
    case 'speed-25':
      return fastestMedHard <= 2.5 ? 1 : 0;
    case 'speed-18':
      return fastestAny <= 1.8 ? 1 : 0;
    case 'race-12':
    case 'race-20':
      return Math.min(def.target, bestRaceOverall);
    case 'daily-1':
    case 'daily-7':
      return Math.min(def.target, totalDaily);
    case 'add-explorer': {
      return (profile.techniqueProgress['add-left-to-right']?.lessonsCompleted ?? 0) >= 1
        ? 1
        : 0;
    }
    case 'sub-explorer': {
      return (profile.techniqueProgress['sub-place-value']?.lessonsCompleted ?? 0) >= 1
        ? 1
        : 0;
    }
    case 'library-trio': {
      const masteredCount = TECHNIQUES.filter(
        (t) =>
          t.status === 'available' &&
          !t.hidden &&
          computeTechniqueMastery(profile.techniqueProgress[t.id], t).status ===
            'mastered'
      ).length;
      return Math.min(3, masteredCount);
    }
    default:
      return 0;
  }
}

export interface UnlockableTheme {
  id: ThemeId;
  name: string;
  description: string;
  unlockRequirement: string;
  swatchBg: string;
  swatchAccent: string;
  swatchSurface: string;
  swatchInk: string;
  swatchMute: string;
  isUnlocked: (profile: PlayerProfile) => boolean;
  getProgress: (profile: PlayerProfile) => {
    current: number;
    target: number;
    label: string;
  } | null;
}

export const DEFAULT_UNLOCKED_THEMES: ThemeId[] = [
  'studio',
  'midnight',
  'high-contrast',
];

export const DEFAULT_UNLOCKED_PADS: PadStyleId[] = ['classic'];

export const THEMES: UnlockableTheme[] = [
  {
    id: 'studio',
    name: 'Studio Light',
    description: 'Mineral neutral paper with focused vermilion',
    unlockRequirement: 'Unlocked by default',
    swatchBg: '#f4f4f5',
    swatchAccent: '#cf3b28',
    swatchSurface: '#ffffff',
    swatchInk: '#111215',
    swatchMute: '#585a63',
    isUnlocked: () => true,
    getProgress: () => null,
  },
  {
    id: 'midnight',
    name: 'Midnight Carbon',
    description: 'Low-glare neutral carbon with coral highlights',
    unlockRequirement: 'Unlocked by default',
    swatchBg: '#101113',
    swatchAccent: '#f0654a',
    swatchSurface: '#181a1e',
    swatchInk: '#f4f5f7',
    swatchMute: '#a3a8b5',
    isUnlocked: () => true,
    getProgress: () => null,
  },
  {
    id: 'high-contrast',
    name: 'High Contrast',
    description: 'Maximum ink contrast with crimson focus',
    unlockRequirement: 'Unlocked by default',
    swatchBg: '#ffffff',
    swatchAccent: '#b91c1c',
    swatchSurface: '#efefef',
    swatchInk: '#000000',
    swatchMute: '#2b2b30',
    isUnlocked: () => true,
    getProgress: () => null,
  },
  {
    id: 'emerald-paper',
    name: 'Emerald Paper',
    description: 'Calm botanical neutral with forest green accent',
    unlockRequirement: 'Reach Level 2',
    swatchBg: '#f3f6f4',
    swatchAccent: '#0f7653',
    swatchSurface: '#ffffff',
    swatchInk: '#13201b',
    swatchMute: '#50615a',
    isUnlocked: (p) =>
      (p.unlockedThemes?.includes('emerald-paper') ?? false) ||
      getLevelInfo(p.xp).level >= 2,
    getProgress: (p) => {
      const lv = getLevelInfo(p.xp).level;
      return {
        current: Math.min(lv, 2),
        target: 2,
        label: `Level ${Math.min(lv, 2)} of 2`,
      };
    },
  },
  {
    id: 'obsidian-gold',
    name: 'Obsidian Gold',
    description: 'Warm charcoal arena with amber gold highlights',
    unlockRequirement: 'Reach Level 4',
    swatchBg: '#111114',
    swatchAccent: '#e5a93c',
    swatchSurface: '#1b1a1f',
    swatchInk: '#f8f5ec',
    swatchMute: '#a8a293',
    isUnlocked: (p) =>
      (p.unlockedThemes?.includes('obsidian-gold') ?? false) ||
      getLevelInfo(p.xp).level >= 4,
    getProgress: (p) => {
      const lv = getLevelInfo(p.xp).level;
      return {
        current: Math.min(lv, 4),
        target: 4,
        label: `Level ${Math.min(lv, 4)} of 4`,
      };
    },
  },
  {
    id: 'sunset',
    name: 'Sunset',
    description: 'Deep dusk plum warmed with coral dusk highlights',
    unlockRequirement: 'Reach a 14-day longest daily streak',
    swatchBg: '#17101a',
    swatchAccent: '#ff7a59',
    swatchSurface: '#221826',
    swatchInk: '#fdf3ef',
    swatchMute: '#cbb2c0',
    isUnlocked: (p) =>
      (p.unlockedThemes?.includes('sunset') ?? false) ||
      p.longestDailyStreak >= 14,
    getProgress: (p) => ({
      current: Math.min(p.longestDailyStreak, 14),
      target: 14,
      label: `${Math.min(p.longestDailyStreak, 14)} of 14 days`,
    }),
  },
  {
    id: 'aurora',
    name: 'Aurora',
    description: 'Polar midnight slate with luminous teal accents',
    unlockRequirement: 'Reach Level 12',
    swatchBg: '#0b1517',
    swatchAccent: '#5eead4',
    swatchSurface: '#112024',
    swatchInk: '#eefaf8',
    swatchMute: '#9fc2c6',
    isUnlocked: (p) =>
      (p.unlockedThemes?.includes('aurora') ?? false) ||
      getLevelInfo(p.xp).level >= 12,
    getProgress: (p) => {
      const lv = getLevelInfo(p.xp).level;
      return {
        current: Math.min(lv, 12),
        target: 12,
        label: `Level ${Math.min(lv, 12)} of 12`,
      };
    },
  },
];

export interface UnlockablePadStyle {
  id: PadStyleId;
  name: string;
  description: string;
  unlockRequirement: string;
  isUnlocked: (profile: PlayerProfile) => boolean;
  getProgress: (profile: PlayerProfile) => {
    current: number;
    target: number;
    label: string;
  } | null;
}

export const PAD_STYLES: UnlockablePadStyle[] = [
  {
    id: 'classic',
    name: 'Classic Crisp',
    description: 'Clean rounded surface keys',
    unlockRequirement: 'Unlocked by default',
    isUnlocked: () => true,
    getProgress: () => null,
  },
  {
    id: 'tactile',
    name: 'Tactile Keycap',
    description: 'Mechanical lower bevel for crisp thumb presses',
    unlockRequirement: 'Reach Level 3',
    isUnlocked: (p) =>
      (p.unlockedPads?.includes('tactile') ?? false) ||
      getLevelInfo(p.xp).level >= 3,
    getProgress: (p) => {
      const lv = getLevelInfo(p.xp).level;
      return {
        current: Math.min(lv, 3),
        target: 3,
        label: `Level ${Math.min(lv, 3)} of 3`,
      };
    },
  },
  {
    id: 'blueprint',
    name: 'Mono Grid',
    description: 'Precision hairline grid with monospace numerals',
    unlockRequirement: 'Solve 25 questions',
    isUnlocked: (p) =>
      (p.unlockedPads?.includes('blueprint') ?? false) ||
      p.totalCorrect >= 25,
    getProgress: (p) => ({
      current: Math.min(p.totalCorrect, 25),
      target: 25,
      label: `${Math.min(p.totalCorrect, 25)} of 25 solved`,
    }),
  },
  {
    id: 'minimal',
    name: 'Minimal Tonal',
    description: 'Borderless soft keys for distraction-free flow',
    unlockRequirement: 'Reach Level 5',
    isUnlocked: (p) =>
      (p.unlockedPads?.includes('minimal') ?? false) ||
      getLevelInfo(p.xp).level >= 5,
    getProgress: (p) => {
      const lv = getLevelInfo(p.xp).level;
      return {
        current: Math.min(lv, 5),
        target: 5,
        label: `Level ${Math.min(lv, 5)} of 5`,
      };
    },
  },
  {
    id: 'neon',
    name: 'Neon',
    description: 'Outlined glowing pill keys tinted with your theme accent',
    unlockRequirement: 'Reach a 7-day longest daily streak',
    isUnlocked: (p) =>
      (p.unlockedPads?.includes('neon') ?? false) ||
      p.longestDailyStreak >= 7,
    getProgress: (p) => ({
      current: Math.min(p.longestDailyStreak, 7),
      target: 7,
      label: `${Math.min(p.longestDailyStreak, 7)} of 7 days`,
    }),
  },
  {
    id: 'glass',
    name: 'Glass',
    description: 'Translucent frosted keycaps with subtle backdrop blur',
    unlockRequirement: 'Reach Level 8',
    isUnlocked: (p) =>
      (p.unlockedPads?.includes('glass') ?? false) ||
      getLevelInfo(p.xp).level >= 8,
    getProgress: (p) => {
      const lv = getLevelInfo(p.xp).level;
      return {
        current: Math.min(lv, 8),
        target: 8,
        label: `Level ${Math.min(lv, 8)} of 8`,
      };
    },
  },
  {
    id: 'arcade',
    name: 'Arcade',
    description: 'Chunky 3D keys with coloured bevel edges and deep press travel',
    unlockRequirement: 'Reach a 14-day longest daily streak',
    isUnlocked: (p) =>
      (p.unlockedPads?.includes('arcade') ?? false) ||
      p.longestDailyStreak >= 14,
    getProgress: (p) => ({
      current: Math.min(p.longestDailyStreak, 14),
      target: 14,
      label: `${Math.min(p.longestDailyStreak, 14)} of 14 days`,
    }),
  },
];

export function isThemeUnlocked(id: ThemeId, profile: PlayerProfile): boolean {
  const theme = THEMES.find((t) => t.id === id);
  return theme ? theme.isUnlocked(profile) : false;
}

export function isPadStyleUnlocked(id: PadStyleId, profile: PlayerProfile): boolean {
  const pad = PAD_STYLES.find((p) => p.id === id);
  return pad ? pad.isUnlocked(profile) : false;
}

export interface CosmeticUnlockDelta {
  nextProfile: PlayerProfile;
  newlyUnlockedPads: UnlockablePadStyle[];
  newlyUnlockedThemes: UnlockableTheme[];
  changed: boolean;
}

/**
 * Evaluates permanent reward theme and number pad unlocks against the player's profile.
 * Existing unlocks in unlockedPads/unlockedThemes are never removed (even if dailyStreak drops).
 * Default items never appear in newlyUnlocked*.
 */
export function evaluateCosmeticUnlocks(profile: PlayerProfile): CosmeticUnlockDelta {
  const prevPads = new Set<PadStyleId>(profile.unlockedPads ?? DEFAULT_UNLOCKED_PADS);
  const prevThemes = new Set<ThemeId>(profile.unlockedThemes ?? DEFAULT_UNLOCKED_THEMES);

  const nextPadsSet = new Set<PadStyleId>([...DEFAULT_UNLOCKED_PADS, ...prevPads]);
  const nextThemesSet = new Set<ThemeId>([...DEFAULT_UNLOCKED_THEMES, ...prevThemes]);

  const newlyUnlockedPads: UnlockablePadStyle[] = [];
  const newlyUnlockedThemes: UnlockableTheme[] = [];

  for (const pad of PAD_STYLES) {
    if (pad.isUnlocked(profile)) {
      if (!prevPads.has(pad.id) && !DEFAULT_UNLOCKED_PADS.includes(pad.id)) {
        newlyUnlockedPads.push(pad);
      }
      nextPadsSet.add(pad.id);
    }
  }

  for (const theme of THEMES) {
    if (theme.isUnlocked(profile)) {
      if (!prevThemes.has(theme.id) && !DEFAULT_UNLOCKED_THEMES.includes(theme.id)) {
        newlyUnlockedThemes.push(theme);
      }
      nextThemesSet.add(theme.id);
    }
  }

  const nextPads = PAD_STYLES.map((p) => p.id).filter((id) => nextPadsSet.has(id));
  const nextThemes = THEMES.map((t) => t.id).filter((id) => nextThemesSet.has(id));

  const padsChanged =
    !profile.unlockedPads ||
    profile.unlockedPads.length !== nextPads.length ||
    nextPads.some((id) => !profile.unlockedPads!.includes(id));
  const themesChanged =
    !profile.unlockedThemes ||
    profile.unlockedThemes.length !== nextThemes.length ||
    nextThemes.some((id) => !profile.unlockedThemes!.includes(id));

  const changed = padsChanged || themesChanged;

  return {
    nextProfile: changed
      ? {
          ...profile,
          unlockedPads: nextPads,
          unlockedThemes: nextThemes,
        }
      : profile,
    newlyUnlockedPads,
    newlyUnlockedThemes,
    changed,
  };
}

export interface UnlockableCrest {
  id: CrestId;
  name: string;
  description: string;
  unlockRequirement: string;
  isUnlocked: (profile: PlayerProfile) => boolean;
}

export const CRESTS: UnlockableCrest[] = [
  {
    id: 'initiate',
    name: 'Initiate Crest',
    description: 'Clean geometric emblem',
    unlockRequirement: 'Unlocked by default',
    isUnlocked: () => true,
  },
  {
    id: 'compass',
    name: 'Crosswise Compass',
    description: 'Complete all 3 Crosswise Learn lessons',
    unlockRequirement: '3 Crosswise Learn lessons',
    isUnlocked: (p) => (p.learnLessonsByOperation?.multiplication ?? 0) >= 3,
  },
  {
    id: 'velocity',
    name: 'Velocity Ring',
    description: 'Reach a 10-answer streak',
    unlockRequirement: '10 Best Streak',
    isUnlocked: (p) => p.bestStreak >= 10,
  },
  {
    id: 'crown',
    name: 'Crown of Ten',
    description: 'Complete 3 Daily Challenges',
    unlockRequirement: '3 Dailies completed',
    isUnlocked: (p) => Object.keys(p.dailyCompletions).length >= 3,
  },
];

export const DEFAULT_AVATAR_FRAME_ID: AvatarFrameId = 'classic';

export interface UnlockableAvatarFrame {
  id: AvatarFrameId;
  name: string;
  description: string;
  unlockRequirement: string;
  isUnlocked: (profile: PlayerProfile) => boolean;
  getProgress: (profile: PlayerProfile) => {
    current: number;
    target: number;
    label: string;
  } | null;
}

export const AVATAR_FRAMES: UnlockableAvatarFrame[] = [
  {
    id: 'classic',
    name: 'Classic',
    description: 'Clean default border that keeps your emblem unadorned.',
    unlockRequirement: 'Unlocked by default',
    isUnlocked: () => true,
    getProgress: () => null,
  },
  {
    id: 'vermilion-edge',
    name: 'Vermilion Edge',
    description: 'Crisp double-lined vermilion trim with subtle caliper notches.',
    unlockRequirement: 'Reach Level 3',
    isUnlocked: (p) => getLevelInfo(p.xp).level >= 3,
    getProgress: (p) => {
      const level = getLevelInfo(p.xp).level;
      return {
        current: Math.min(level, 3),
        target: 3,
        label: `Level ${Math.min(level, 3)} of 3`,
      };
    },
  },
  {
    id: 'crosswise-grid',
    name: 'Crosswise Grid',
    description: 'Drafting-steel border with dashed guidelines and crosswise marks.',
    unlockRequirement: 'Complete all 3 Crosswise Learn lessons',
    isUnlocked: (p) => (p.learnLessonsByOperation?.multiplication ?? 0) >= 3,
    getProgress: (p) => {
      const count = Math.max(0, p.learnLessonsByOperation?.multiplication ?? 0);
      return {
        current: Math.min(count, 3),
        target: 3,
        label: `${Math.min(count, 3)} of 3 lessons`,
      };
    },
  },
  {
    id: 'mastery-laurel',
    name: 'Mastery Laurel',
    description: 'Emerald and antique-gold border accented with geometric laurel leaves.',
    unlockRequirement: 'Earn 5 Weekly Mastery badges in total',
    isUnlocked: (p) => Object.keys(p.weeklyBadges ?? {}).length >= 5,
    getProgress: (p) => {
      const count = Object.keys(p.weeklyBadges ?? {}).length;
      return {
        current: Math.min(count, 5),
        target: 5,
        label: `${Math.min(count, 5)} of 5 weekly badges`,
      };
    },
  },
  {
    id: 'obsidian-halo',
    name: 'Obsidian Halo',
    description: 'Deep obsidian bezel framed by a brushed-gold inner halo and diamond pips.',
    unlockRequirement: 'Reach Level 10',
    isUnlocked: (p) => getLevelInfo(p.xp).level >= 10,
    getProgress: (p) => {
      const level = getLevelInfo(p.xp).level;
      return {
        current: Math.min(level, 10),
        target: 10,
        label: `Level ${Math.min(level, 10)} of 10`,
      };
    },
  },
];

export const VALID_AVATAR_FRAMES: AvatarFrameId[] = AVATAR_FRAMES.map((f) => f.id);

const VALID_AVATAR_FRAME_SET = new Set<string>(VALID_AVATAR_FRAMES);

export function isValidAvatarFrameId(value: unknown): value is AvatarFrameId {
  return typeof value === 'string' && VALID_AVATAR_FRAME_SET.has(value);
}

export function getAvatarFrameById(id: AvatarFrameId | string | undefined): UnlockableAvatarFrame {
  if (typeof id === 'string') {
    const found = AVATAR_FRAMES.find((f) => f.id === id);
    if (found) return found;
  }
  return AVATAR_FRAMES[0];
}

export function isAvatarFrameUnlocked(id: AvatarFrameId, profile: PlayerProfile): boolean {
  const frame = AVATAR_FRAMES.find((f) => f.id === id);
  return frame ? frame.isUnlocked(profile) : false;
}

export function isChallengeCompletedToday(
  profile: PlayerProfile,
  dateKey: string,
  kind: RotatingChallengeKind
): boolean {
  return Boolean(profile.completedChallenges[`${dateKey}-${kind}`]);
}

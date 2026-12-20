import {
  AnyAvatarId,
  AvatarGender,
  AvatarMasteryStats,
  HumanAvatarId,
  PlayableOperation,
  PlayerProfile,
} from '../types/game';
import { getAvatarById, isValidAvatarId } from './avatars';
import { getLevelInfo } from './progression';

export type MasteryTierId = 'rookie' | 'skilled' | 'expert' | 'master' | 'legend';

export interface MasteryTierDef {
  id: MasteryTierId;
  index: number;
  name: string;
  minXp: number;
}

export interface MasteryTierInfo {
  id: MasteryTierId;
  index: number;
  name: string;
  currentXp: number;
  tierFloorXp: number;
  nextTierXp: number | null;
  nextTierName: string | null;
  xpIntoTier: number;
  xpNeededForTier: number;
  progress: number; // 0..1
  isMaxTier: boolean;
}

export const MASTERY_TIERS: MasteryTierDef[] = [
  { id: 'rookie', index: 0, name: 'Rookie', minXp: 0 },
  { id: 'skilled', index: 1, name: 'Skilled', minXp: 120 },
  { id: 'expert', index: 2, name: 'Expert', minXp: 400 },
  { id: 'master', index: 3, name: 'Master', minXp: 1000 },
  { id: 'legend', index: 4, name: 'Legend', minXp: 2200 },
];

export interface HumanAvatarProgressInfo {
  current: number;
  target: number;
  label: string;
}

export interface HumanAvatarDef {
  id: HumanAvatarId;
  name: string;
  gender: AvatarGender;
  title: string;
  bg: string;
  isDefaultFree: boolean;
  unlockRequirement: string;
  isUnlocked: (profile: PlayerProfile) => boolean;
  getProgress: (profile: PlayerProfile) => HumanAvatarProgressInfo | null;
}

const ALL_FIVE_OPERATIONS: PlayableOperation[] = [
  'multiplication',
  'addition',
  'subtraction',
  'division',
  'percentages',
];

export function countOperationsWithCompletedLesson(profile: PlayerProfile): number {
  const byOp = profile.learnLessonsByOperation;
  if (!byOp) return 0;
  let count = 0;
  for (const op of ALL_FIVE_OPERATIONS) {
    if ((byOp[op] ?? 0) >= 1) count += 1;
  }
  return count;
}

export const DEFAULT_UNLOCKED_HUMAN_AVATARS: HumanAvatarId[] = ['arjun', 'anaya'];

export const HUMAN_AVATARS: HumanAvatarDef[] = [
  {
    id: 'arjun',
    name: 'Arjun',
    gender: 'male',
    title: 'Calm Strategist',
    bg: '#f5cf7a',
    isDefaultFree: true,
    unlockRequirement: 'Unlocked by default',
    isUnlocked: () => true,
    getProgress: () => null,
  },
  {
    id: 'anaya',
    name: 'Anaya',
    gender: 'female',
    title: 'Swift Pattern Finder',
    bg: '#f5b5bc',
    isDefaultFree: true,
    unlockRequirement: 'Unlocked by default',
    isUnlocked: () => true,
    getProgress: () => null,
  },
  {
    id: 'kabir',
    name: 'Kabir',
    gender: 'male',
    title: 'Steady Starter',
    bg: '#9adbd4',
    isDefaultFree: false,
    unlockRequirement: 'Reach a 3-day longest daily streak',
    isUnlocked: (p) =>
      (p.unlockedAvatars?.includes('kabir') ?? false) || p.longestDailyStreak >= 3,
    getProgress: (p) => {
      const current = Math.min(Math.max(0, p.longestDailyStreak), 3);
      return {
        current,
        target: 3,
        label: `${current} of 3 days`,
      };
    },
  },
  {
    id: 'zara',
    name: 'Zara',
    gender: 'female',
    title: 'Composed Thinker',
    bg: '#cbc0eb',
    isDefaultFree: false,
    unlockRequirement: 'Reach Level 5',
    isUnlocked: (p) =>
      (p.unlockedAvatars?.includes('zara') ?? false) || getLevelInfo(p.xp).level >= 5,
    getProgress: (p) => {
      const lv = getLevelInfo(p.xp).level;
      const current = Math.min(lv, 5);
      return {
        current,
        target: 5,
        label: `Level ${current} of 5`,
      };
    },
  },
  {
    id: 'rohan',
    name: 'Rohan',
    gender: 'male',
    title: 'Daily Regular',
    bg: '#9ec9f2',
    isDefaultFree: false,
    unlockRequirement: 'Complete 10 Daily 5 sets',
    isUnlocked: (p) =>
      (p.unlockedAvatars?.includes('rohan') ?? false) ||
      Object.keys(p.dailyFiveCompletions ?? {}).length >= 10,
    getProgress: (p) => {
      const count = Object.keys(p.dailyFiveCompletions ?? {}).length;
      const current = Math.min(count, 10);
      return {
        current,
        target: 10,
        label: `${current} of 10 Daily 5 sets`,
      };
    },
  },
  {
    id: 'meera',
    name: 'Meera',
    gender: 'female',
    title: 'Weekly Rhythm',
    bg: '#f7c59f',
    isDefaultFree: false,
    unlockRequirement: 'Reach a 7-day longest daily streak',
    isUnlocked: (p) =>
      (p.unlockedAvatars?.includes('meera') ?? false) || p.longestDailyStreak >= 7,
    getProgress: (p) => {
      const current = Math.min(Math.max(0, p.longestDailyStreak), 7);
      return {
        current,
        target: 7,
        label: `${current} of 7 days`,
      };
    },
  },
  {
    id: 'dev',
    name: 'Dev',
    gender: 'male',
    title: 'All-Operation Scholar',
    bg: '#b5c6d6',
    isDefaultFree: false,
    unlockRequirement: 'Complete 1 Learn lesson in all 5 operations',
    isUnlocked: (p) =>
      (p.unlockedAvatars?.includes('dev') ?? false) ||
      countOperationsWithCompletedLesson(p) >= 5,
    getProgress: (p) => {
      const current = Math.min(countOperationsWithCompletedLesson(p), 5);
      return {
        current,
        target: 5,
        label: `${current} of 5 operations`,
      };
    },
  },
  {
    id: 'isha',
    name: 'Isha',
    gender: 'female',
    title: 'Sharp Solver',
    bg: '#b7dec0',
    isDefaultFree: false,
    unlockRequirement: 'Solve 250 questions correctly',
    isUnlocked: (p) =>
      (p.unlockedAvatars?.includes('isha') ?? false) || p.totalCorrect >= 250,
    getProgress: (p) => {
      const current = Math.min(Math.max(0, p.totalCorrect), 250);
      return {
        current,
        target: 250,
        label: `${current} of 250 correct`,
      };
    },
  },
  {
    id: 'vikram',
    name: 'Vikram',
    gender: 'male',
    title: 'Seasoned Mentor',
    bg: '#e8cfa6',
    isDefaultFree: false,
    unlockRequirement: 'Reach Level 10',
    isUnlocked: (p) =>
      (p.unlockedAvatars?.includes('vikram') ?? false) || getLevelInfo(p.xp).level >= 10,
    getProgress: (p) => {
      const lv = getLevelInfo(p.xp).level;
      const current = Math.min(lv, 10);
      return {
        current,
        target: 10,
        label: `Level ${current} of 10`,
      };
    },
  },
  {
    id: 'sana',
    name: 'Sana',
    gender: 'female',
    title: 'Fortnight Focus',
    bg: '#b3e0d6',
    isDefaultFree: false,
    unlockRequirement: 'Reach a 14-day longest daily streak',
    isUnlocked: (p) =>
      (p.unlockedAvatars?.includes('sana') ?? false) || p.longestDailyStreak >= 14,
    getProgress: (p) => {
      const current = Math.min(Math.max(0, p.longestDailyStreak), 14);
      return {
        current,
        target: 14,
        label: `${current} of 14 days`,
      };
    },
  },
  {
    id: 'imani',
    name: 'Imani',
    gender: 'female',
    title: 'Badge Collector',
    bg: '#ebb7a9',
    isDefaultFree: false,
    unlockRequirement: 'Earn 5 weekly badges',
    isUnlocked: (p) =>
      (p.unlockedAvatars?.includes('imani') ?? false) ||
      Object.keys(p.weeklyBadges ?? {}).length >= 5,
    getProgress: (p) => {
      const count = Object.keys(p.weeklyBadges ?? {}).length;
      const current = Math.min(count, 5);
      return {
        current,
        target: 5,
        label: `${current} of 5 weekly badges`,
      };
    },
  },
  {
    id: 'leo',
    name: 'Leo',
    gender: 'male',
    title: 'Thirty-Day Legend',
    bg: '#e8ddb5',
    isDefaultFree: false,
    unlockRequirement: 'Reach a 30-day longest daily streak',
    isUnlocked: (p) =>
      (p.unlockedAvatars?.includes('leo') ?? false) || p.longestDailyStreak >= 30,
    getProgress: (p) => {
      const current = Math.min(Math.max(0, p.longestDailyStreak), 30);
      return {
        current,
        target: 30,
        label: `${current} of 30 days`,
      };
    },
  },
];

export const HUMAN_AVATAR_IDS: HumanAvatarId[] = HUMAN_AVATARS.map((a) => a.id);

const VALID_HUMAN_AVATAR_SET = new Set<string>(HUMAN_AVATAR_IDS);

export function isValidHumanAvatarId(id: unknown): id is HumanAvatarId {
  return typeof id === 'string' && VALID_HUMAN_AVATAR_SET.has(id);
}

export function isAnyValidAvatarId(id: unknown): id is AnyAvatarId {
  return isValidAvatarId(id) || isValidHumanAvatarId(id);
}

export function getHumanAvatarById(id: unknown): HumanAvatarDef | null {
  if (isValidHumanAvatarId(id)) {
    return HUMAN_AVATARS.find((a) => a.id === id) ?? null;
  }
  return null;
}

export function getAnyAvatarDisplayName(id: unknown): string {
  const human = getHumanAvatarById(id);
  if (human) return human.name;
  return getAvatarById(id).name;
}

export function isHumanAvatarUnlocked(id: HumanAvatarId, profile: PlayerProfile): boolean {
  const def = HUMAN_AVATARS.find((a) => a.id === id);
  if (!def) return false;
  return def.isUnlocked(profile);
}

/**
 * Guard for avatar equip actions: geometric avatars remain always unlocked;
 * human avatars must be unlocked (default free, earned condition, or stored permanently).
 */
export function canEquipAvatar(id: unknown, profile: PlayerProfile): id is AnyAvatarId {
  if (isValidAvatarId(id)) return true;
  if (isValidHumanAvatarId(id)) return isHumanAvatarUnlocked(id, profile);
  return false;
}

export function getMasteryXp(
  profile: Pick<PlayerProfile, 'avatarMastery'>,
  id: HumanAvatarId
): number {
  const raw = profile.avatarMastery?.[id];
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return 0;
  return Math.floor(raw);
}

export function getMasteryTierInfo(xp: number): MasteryTierInfo {
  const safeXp = Number.isFinite(xp) && xp > 0 ? Math.floor(xp) : 0;
  let currentTier = MASTERY_TIERS[0];
  for (const tier of MASTERY_TIERS) {
    if (safeXp >= tier.minXp) {
      currentTier = tier;
    } else {
      break;
    }
  }
  const nextTier = MASTERY_TIERS[currentTier.index + 1] ?? null;
  if (!nextTier) {
    return {
      id: currentTier.id,
      index: currentTier.index,
      name: currentTier.name,
      currentXp: safeXp,
      tierFloorXp: currentTier.minXp,
      nextTierXp: null,
      nextTierName: null,
      xpIntoTier: safeXp - currentTier.minXp,
      xpNeededForTier: 0,
      progress: 1,
      isMaxTier: true,
    };
  }
  const xpIntoTier = safeXp - currentTier.minXp;
  const xpNeededForTier = Math.max(1, nextTier.minXp - currentTier.minXp);
  return {
    id: currentTier.id,
    index: currentTier.index,
    name: currentTier.name,
    currentXp: safeXp,
    tierFloorXp: currentTier.minXp,
    nextTierXp: nextTier.minXp,
    nextTierName: nextTier.name,
    xpIntoTier,
    xpNeededForTier,
    progress: Math.min(1, Math.max(0, xpIntoTier / xpNeededForTier)),
    isMaxTier: false,
  };
}

export const MAX_AVATAR_MASTERY_XP = 1_000_000_000;
export const MAX_AVATAR_STAT_COUNT = 100_000_000;

export function sanitizeUnlockedAvatars(raw: unknown): HumanAvatarId[] {
  const set = new Set<HumanAvatarId>(DEFAULT_UNLOCKED_HUMAN_AVATARS);
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (isValidHumanAvatarId(item)) {
        set.add(item);
      }
    }
  }
  return HUMAN_AVATAR_IDS.filter((id) => set.has(id));
}

export function sanitizeAvatarMastery(
  raw: unknown
): Partial<Record<HumanAvatarId, number>> {
  const out: Partial<Record<HumanAvatarId, number>> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!isValidHumanAvatarId(key)) continue;
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
      out[key] = Math.min(MAX_AVATAR_MASTERY_XP, Math.floor(val));
    }
  }
  return out;
}

export function sanitizeAvatarStats(
  raw: unknown
): Partial<Record<HumanAvatarId, AvatarMasteryStats>> {
  const out: Partial<Record<HumanAvatarId, AvatarMasteryStats>> = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!isValidHumanAvatarId(key)) continue;
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
    const entry = val as Record<string, unknown>;
    const answered =
      typeof entry.answered === 'number' &&
      Number.isFinite(entry.answered) &&
      entry.answered >= 0
        ? Math.min(MAX_AVATAR_STAT_COUNT, Math.floor(entry.answered))
        : 0;
    const rawCorrect =
      typeof entry.correct === 'number' &&
      Number.isFinite(entry.correct) &&
      entry.correct >= 0
        ? Math.min(MAX_AVATAR_STAT_COUNT, Math.floor(entry.correct))
        : 0;
    const correct = Math.min(answered, rawCorrect);
    if (answered > 0 || correct > 0) {
      out[key] = { answered, correct };
    }
  }
  return out;
}

export interface HumanAvatarUnlockDelta {
  nextProfile: PlayerProfile;
  newlyUnlockedAvatars: HumanAvatarDef[];
  changed: boolean;
}

/**
 * Evaluates permanent unlocks for human avatars.
 * Existing unlockedAvatars entries are never removed (even if dailyStreak drops).
 * Default free avatars (arjun, anaya) never appear in newlyUnlockedAvatars.
 */
export function evaluateHumanAvatarUnlocks(profile: PlayerProfile): HumanAvatarUnlockDelta {
  const prevSet = new Set<HumanAvatarId>(
    profile.unlockedAvatars ?? DEFAULT_UNLOCKED_HUMAN_AVATARS
  );
  const nextSet = new Set<HumanAvatarId>([...DEFAULT_UNLOCKED_HUMAN_AVATARS, ...prevSet]);
  const newlyUnlockedAvatars: HumanAvatarDef[] = [];

  for (const av of HUMAN_AVATARS) {
    if (av.isUnlocked(profile)) {
      if (!prevSet.has(av.id) && !av.isDefaultFree) {
        newlyUnlockedAvatars.push(av);
      }
      nextSet.add(av.id);
    }
  }

  const nextList = HUMAN_AVATAR_IDS.filter((id) => nextSet.has(id));
  const stored = profile.unlockedAvatars;
  const changed =
    !stored ||
    stored.length !== nextList.length ||
    nextList.some((id) => !stored.includes(id));

  return {
    nextProfile: changed
      ? {
          ...profile,
          unlockedAvatars: nextList,
        }
      : profile,
    newlyUnlockedAvatars,
    changed,
  };
}

/**
 * Adds eligible gameplay XP to the currently equipped human avatar's independent mastery.
 * Geometric avatars are left completely untouched.
 */
export function awardAvatarMasteryXp(
  profile: PlayerProfile,
  xpAmount: number
): Partial<Record<HumanAvatarId, number>> | undefined {
  if (!isValidHumanAvatarId(profile.avatarId)) {
    return profile.avatarMastery;
  }
  const safeDelta =
    typeof xpAmount === 'number' && Number.isFinite(xpAmount) && xpAmount > 0
      ? Math.floor(xpAmount)
      : 0;
  if (safeDelta <= 0) {
    return profile.avatarMastery;
  }
  const prevMap = profile.avatarMastery ?? {};
  const prevXp = getMasteryXp(profile, profile.avatarId);
  return {
    ...prevMap,
    [profile.avatarId]: Math.min(MAX_AVATAR_MASTERY_XP, prevXp + safeDelta),
  };
}

/**
 * Records a gameplay answer toward the currently equipped human avatar's independent stats.
 * Geometric avatars are left completely untouched.
 */
export function recordAvatarAnswerStat(
  profile: PlayerProfile,
  correct: boolean
): Partial<Record<HumanAvatarId, AvatarMasteryStats>> | undefined {
  if (!isValidHumanAvatarId(profile.avatarId)) {
    return profile.avatarStats;
  }
  const prevMap = profile.avatarStats ?? {};
  const prevEntry = prevMap[profile.avatarId] ?? { answered: 0, correct: 0 };
  return {
    ...prevMap,
    [profile.avatarId]: {
      answered: Math.min(MAX_AVATAR_STAT_COUNT, prevEntry.answered + 1),
      correct: Math.min(MAX_AVATAR_STAT_COUNT, prevEntry.correct + (correct ? 1 : 0)),
    },
  };
}

/**
 * Centralized gameplay XP awarding helper.
 * Always adds `amount` to `profile.xp` once and, when a human avatar is equipped,
 * adds the same eligible gameplay XP to that avatar's independent mastery bucket.
 */
export function awardGameplayXp(
  profile: PlayerProfile,
  amount: number
): Pick<PlayerProfile, 'xp' | 'avatarMastery'> {
  const safeAmount =
    typeof amount === 'number' && Number.isFinite(amount) && amount > 0
      ? Math.floor(amount)
      : 0;
  const nextXp = profile.xp + safeAmount;
  const nextMastery =
    safeAmount > 0 ? awardAvatarMasteryXp(profile, safeAmount) : profile.avatarMastery;
  return {
    xp: nextXp,
    avatarMastery: nextMastery,
  };
}

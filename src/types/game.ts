export type Difficulty = 0 | 1 | 2; // 0: Easy, 1: Medium, 2: Hard

export type PlayMode = 'learn' | 'practice' | 'race' | 'daily' | 'daily5' | 'challenge';

export type Screen =
  | 'dashboard'
  | 'learn'
  | 'mistakes'
  | 'challenges'
  | 'stats'
  | 'achievements'
  | 'profile'
  | 'settings'
  | 'play';

export type ThemeId =
  | 'studio'
  | 'midnight'
  | 'emerald-paper'
  | 'obsidian-gold'
  | 'high-contrast'
  | 'sunset'
  | 'aurora';

export type PadStyleId =
  | 'classic'
  | 'tactile'
  | 'minimal'
  | 'blueprint'
  | 'neon'
  | 'glass'
  | 'arcade';

export type CrestId = 'initiate' | 'compass' | 'velocity' | 'crown';

export type AvatarFrameId =
  | 'classic'
  | 'vermilion-edge'
  | 'crosswise-grid'
  | 'mastery-laurel'
  | 'obsidian-halo';

export type AvatarStyle = 'geometric' | 'lattice' | 'orbital' | 'contour';

export type AvatarId =
  | 'meridian-slate'
  | 'tangent-vermilion'
  | 'apex-emerald'
  | 'prism-amber'
  | 'lattice-cobalt'
  | 'abacus-terracotta'
  | 'matrix-sage'
  | 'astrolabe-indigo'
  | 'fibonacci-gold'
  | 'orbit-charcoal'
  | 'contour-teal'
  | 'harmonic-plum';

export type HumanAvatarId =
  | 'arjun'
  | 'anaya'
  | 'kabir'
  | 'zara'
  | 'rohan'
  | 'meera'
  | 'dev'
  | 'isha'
  | 'vikram'
  | 'sana'
  | 'imani'
  | 'leo';

export type AvatarGender = 'male' | 'female';

export type AnyAvatarId = AvatarId | HumanAvatarId;

export interface AvatarMasteryStats {
  answered: number;
  correct: number;
}

export type RotatingChallengeKind = 'accuracy' | 'speed' | 'no_mistake' | 'streak_surge';

export interface RotatingChallengeDef {
  id: RotatingChallengeKind;
  title: string;
  subtitle: string;
  difficulty: Difficulty;
  questionCount: number;
  targetAccuracy?: number;
  targetSeconds?: number;
  maxErrors?: number;
  xpReward: number;
}

export interface DailyQuest {
  id: string;
  title: string;
  description: string;
  kind: 'solve_count' | 'finish_race' | 'reach_streak' | 'learn_solve' | 'fast_solve';
  target: number;
  progress: number;
  xpReward: number;
  claimed: boolean;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  category: 'learning' | 'accuracy' | 'streak' | 'speed' | 'race' | 'daily';
  xpReward: number;
  target: number;
}

export interface SessionRecord {
  id: string;
  date: string; // YYYY-MM-DD
  timestamp: number;
  mode: PlayMode;
  topic?: TopicId;
  difficulty: Difficulty;
  attempted: number;
  correct: number;
  avgTimeSec: number | null;
  bestTimeSec: number | null;
  abortedEarly?: boolean;
}

export interface RaceRecord {
  bestScore: number;
  bestAccuracy: number;
  achievedAt: string;
}

export interface DailyCompletion {
  date: string;
  difficulty: Difficulty;
  score: number;
  total: number;
  timeSec: number;
  perfect: boolean;
}

export interface DailyFiveCompletion {
  date: string;
  difficulty: Difficulty;
  score: number;
  total: number;
  timeSec: number;
  results: boolean[]; // exact 5-item outcome array for original daily run
  version?: 1 | 2 | 3;
}

export type WeeklyBadgeId =
  | 'accuracy-builder'
  | 'addition-progress'
  | 'subtraction-progress'
  | 'multiplication-progress'
  | 'division-progress'
  | 'percentages-progress'
  | 'consistency'
  | 'speed-improvement'
  | 'all-rounder';

export interface WeeklyBadgeRecord {
  badgeId: WeeklyBadgeId;
  weekKey: string; // Local calendar Monday YYYY-MM-DD of the earned Mon–Sun week
  earnedAt: number; // Epoch ms timestamp when earned
  summary: string; // Short description of what the player accomplished
}

export type TopicId =
  | 'multiplication'
  | 'addition'
  | 'subtraction'
  | 'division'
  | 'percentages';

export type PlayableOperation = Extract<
  TopicId,
  'multiplication' | 'addition' | 'subtraction' | 'division' | 'percentages'
>;

export interface TopicStats {
  attempted: number;
  correct: number;
  totalTimeSec: number;
  recentOutcomes: boolean[]; // capped at recent 20 attempts
}

export type TechniqueMasteryStatus =
  | 'not_started'
  | 'in_progress'
  | 'practised'
  | 'mastered';

export interface TechniqueProgress {
  techniqueId: string;
  started: boolean;
  lessonsCompleted: number;
  attempted: number;
  correct: number;
  totalTimeSec: number;
  practiceSessions: number;
  bestScore: number;
  bestAccuracy: number;
  bestAvgTimeSec: number | null;
  lastPracticedDate: string | null;
}

export interface DifficultyStats {
  attempted: number;
  correct: number;
  totalTimeSec: number;
  fastestTimeSec: number | null;
  bestRace: RaceRecord | null;
}

export interface DailyActivitySummary {
  date: string; // YYYY-MM-DD (local calendar date)
  attempted: number;
  correct: number;
  sessions: number;
  durationSec: number;
  xpEarned: number;
}

export interface LearningGoals {
  dailyQuestionTarget: number;
  dailyMinutesTarget: number;
  weeklyQuestionTarget: number;
}

export type RevisionStatus = 'needs_review' | 'learning' | 'mastered';

export interface MistakeRecord {
  id: string;
  questionKey: string;
  questionPrompt: string;
  operands?: [number, number];
  a?: number;
  b?: number;
  lastUserAnswer: string | null;
  correctAnswer: number;
  category: TopicId;
  techniqueId: string | null;
  firstDate: string;
  firstTimestamp: number;
  date: string;
  timestamp: number;
  encounterCount: number;
  revisionAttempts: number;
  revisionCorrect: number;
  consecutiveCorrect: number;
  status: RevisionStatus;
  nextReviewDate: string;
  lastReviewedDate: string | null;
  lastXpAwardedDate: string | null;
}

export interface RevisionStats {
  totalCaptured: number;
  totalRevisionAttempts: number;
  totalRevisionCorrect: number;
  sessionsCompleted: number;
}

export interface AudioSettings {
  sfxEnabled: boolean;
  sfxVolume: number; // 0..1
  musicEnabled: boolean;
  musicVolume: number; // 0..1
  hapticsEnabled: boolean;
}

export interface CosmeticSettings {
  theme: ThemeId;
  padStyle: PadStyleId;
  crest: CrestId;
  avatarFrame: AvatarFrameId;
  reducedMotion: boolean;
}

export interface PlayerProfile {
  displayName: string;
  avatarId: AnyAvatarId;
  memberSince: string | null;
  xp: number;
  learnLessonsCompleted: number;
  learnLessonsByOperation: Record<PlayableOperation, number>;
  totalAttempted: number;
  totalCorrect: number;
  totalSessions: number;
  currentStreak: number;
  bestStreak: number;
  perfectTenRun: number; // consecutive correct without mistake toward 10-accuracy achievement
  hasTenPerfect: boolean;
  hasBeatRecord: boolean;
  lastDifficulty: Difficulty;
  selectedOperation: PlayableOperation;
  difficultyStats: Record<Difficulty, DifficultyStats>;
  operationDifficultyStats: Record<
    PlayableOperation,
    Record<Difficulty, DifficultyStats>
  >;
  topicStats: Record<TopicId, TopicStats>;
  techniqueProgress: Record<string, TechniqueProgress>;
  sessions: SessionRecord[]; // capped at recent 20
  dailyActivity: Record<string, DailyActivitySummary>; // persistent local-date activity totals
  recentMistakes: MistakeRecord[]; // upgraded persistent mistake notebook records
  revisionStats: RevisionStats;
  goals: LearningGoals;
  unlockedAchievements: Record<string, number>; // id -> timestamp
  weeklyBadges: Record<string, WeeklyBadgeRecord>; // `${weekKey}:${badgeId}` -> permanent record
  dailyStreak: number;
  longestDailyStreak: number;
  lastDailyDate: string | null;
  dailyCompletions: Record<string, DailyCompletion>; // date -> completion
  dailyFiveCompletions: Record<string, DailyFiveCompletion>; // date -> original Daily 5 completion
  completedChallenges: Record<string, number>; // `${date}-${kind}` -> timestamp
  dailyQuestsDate: string;
  dailyQuests: DailyQuest[];
  audio: AudioSettings;
  cosmetics: CosmeticSettings;
  unlockedPads?: PadStyleId[];
  unlockedThemes?: ThemeId[];
  unlockedAvatars?: HumanAvatarId[];
  avatarMastery?: Partial<Record<HumanAvatarId, number>>;
  avatarStats?: Partial<Record<HumanAvatarId, AvatarMasteryStats>>;
}

export interface CelebrationEvent {
  id: string;
  kind: 'level_up' | 'achievement' | 'daily_reward' | 'record';
  title: string;
  subtitle: string;
  xp?: number;
}

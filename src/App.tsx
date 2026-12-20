import React, { Component, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  BookOpen,
  Flame,
  Home,
  Settings,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AnyAvatarId,
  AudioSettings,
  CelebrationEvent,
  CosmeticSettings,
  CrestId,
  Difficulty,
  LearningGoals,
  MistakeRecord,
  PlayMode,
  PlayableOperation,
  PlayerProfile,
  RotatingChallengeDef,
  Screen,
  ThemeId,
  TopicId,
  TopicStats,
  WeeklyBadgeRecord,
} from './types/game';
import {
  ACHIEVEMENTS,
  applyDailyStreakProgress,
  evaluateCosmeticUnlocks,
  getAchievementProgress,
  getDailyChallengeForDate,
  getFeaturedRotatingChallenge,
  getLevelInfo,
  getTodayKey,
  isAvatarFrameUnlocked,
  isPadStyleUnlocked,
  isThemeUnlocked,
  isValidAvatarFrameId,
  mergeDailyActivity,
  parseDateKey,
} from './utils/progression';
import { pctAmountToNumber } from './utils/math';
import {
  awardEarnedWeeklyBadges,
  buildWeeklyBadgeStorageKey,
} from './utils/weeklyBadges';
import { sound } from './utils/sound';
import {
  VALID_PADS,
  VALID_THEMES,
  createEmptyTechniqueProgress,
  loadProfile,
  normalizeDisplayName,
  refreshProfileForNewDay,
  resetProfile,
  sanitizeGoals,
  saveProfile,
} from './utils/storage';
import { applyRevisionOutcome, captureMistakeRecord } from './utils/mistakes';
import { getTechniqueById } from './data/techniques';
import {
  awardGameplayXp,
  canEquipAvatar,
  evaluateHumanAvatarUnlocks,
  recordAvatarAnswerStat,
} from './utils/humanAvatars';
import { computeTechniqueMastery } from './utils/techniquePractice';
import { clearDailyFiveDraft, getDailyFiveDifficulty } from './utils/dailyFive';
import { DashboardScreen } from './components/DashboardScreen';
import { PlayerAvatar } from './components/PlayerAvatar';
import { WeeklyBadgeToast } from './components/WeeklyBadgeToast';
import {
  RewardUnlockNotice,
  RewardUnlockToast,
} from './components/RewardUnlockToast';
import type { QuestionOutcome, SessionSummaryPayload } from './components/GameArena';
import type {
  RevisionAttemptPayload,
  RevisionScope,
} from './components/MistakeNotebookScreen';
import type {
  TechniqueAttemptPayload,
  TechniqueSessionFinishPayload,
} from './components/TechniqueLessonView';

const AchievementsScreen = lazy(() =>
  import('./components/AchievementsScreen').then((m) => ({
    default: m.AchievementsScreen,
  }))
);
const CelebrationModal = lazy(() =>
  import('./components/CelebrationModal').then((m) => ({
    default: m.CelebrationModal,
  }))
);
const ChallengesScreen = lazy(() =>
  import('./components/ChallengesScreen').then((m) => ({
    default: m.ChallengesScreen,
  }))
);
const GameArena = lazy(() =>
  import('./components/GameArena').then((m) => ({ default: m.GameArena }))
);
const LearnLibraryScreen = lazy(() =>
  import('./components/LearnLibraryScreen').then((m) => ({
    default: m.LearnLibraryScreen,
  }))
);
const MistakeNotebookScreen = lazy(() =>
  import('./components/MistakeNotebookScreen').then((m) => ({
    default: m.MistakeNotebookScreen,
  }))
);
const ProfileScreen = lazy(() =>
  import('./components/ProfileScreen').then((m) => ({ default: m.ProfileScreen }))
);
const SettingsScreen = lazy(() =>
  import('./components/SettingsScreen').then((m) => ({ default: m.SettingsScreen }))
);
const StatsScreen = lazy(() =>
  import('./components/StatsScreen').then((m) => ({ default: m.StatsScreen }))
);

function ScreenLoadingFallback({ fullScreen = false }: { fullScreen?: boolean }) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={
        fullScreen
          ? 'h-full w-full flex items-center justify-center p-6'
          : 'cc-card rounded-2xl p-8 flex items-center justify-center gap-3 text-sm text-[var(--mute)]'
      }
    >
      <span
        aria-hidden="true"
        className="w-4 h-4 rounded-full border-2 border-[var(--line-strong)] border-t-[var(--accent)] animate-spin shrink-0"
      />
      <span className="text-sm text-[var(--mute)]">Loading…</span>
    </div>
  );
}

interface ScreenErrorBoundaryProps {
  resetKey: string | number;
  fullScreen?: boolean;
  onBack?: () => void;
  children: React.ReactNode;
}

interface ScreenErrorBoundaryState {
  hasError: boolean;
}

class ScreenErrorBoundary extends Component<
  ScreenErrorBoundaryProps,
  ScreenErrorBoundaryState
> {
  state: ScreenErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ScreenErrorBoundaryState {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: ScreenErrorBoundaryProps): void {
    if (this.state.hasError && prevProps.resetKey !== this.props.resetKey) {
      this.setState({ hasError: false });
    }
  }

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const card = (
      <div
        role="alert"
        className="cc-card rounded-2xl p-6 max-w-md w-full space-y-3 text-center"
      >
        <h2 className="font-display font-bold text-base text-[var(--ink)]">
          Screen unavailable
        </h2>
        <p className="text-xs text-[var(--mute)] leading-relaxed">
          This screen could not be loaded right now. If you are offline, reconnect briefly and reload so CrossCount can finish caching for offline use.
        </p>
        <div className="flex items-center justify-center gap-2.5 pt-1">
          {this.props.onBack && (
            <button
              type="button"
              onClick={this.props.onBack}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-alt)] transition-colors text-xs font-semibold"
            >
              Back to Home
            </button>
          )}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] hover:opacity-95 transition-opacity text-xs font-semibold"
          >
            Reload
          </button>
        </div>
      </div>
    );

    if (this.props.fullScreen) {
      return (
        <div className="h-full w-full flex items-center justify-center p-6">
          {card}
        </div>
      );
    }

    return <div className="flex items-center justify-center py-8">{card}</div>;
  }
}

const DESKTOP_NAV_ITEMS: Array<{
  id: Exclude<Screen, 'play'>;
  label: string;
}> = [
  { id: 'dashboard', label: 'Home' },
  { id: 'learn', label: 'Learn' },
  { id: 'mistakes', label: 'Mistakes' },
  { id: 'challenges', label: 'Challenges' },
  { id: 'stats', label: 'Stats' },
  { id: 'achievements', label: 'Badges' },
  { id: 'settings', label: 'Settings' },
];

const MOBILE_NAV_ITEMS: Array<{
  id: Exclude<Screen, 'play'>;
  label: string;
  icon: React.FC<{ className?: string }>;
}> = [
  { id: 'dashboard', label: 'Home', icon: Home },
  { id: 'learn', label: 'Learn', icon: BookOpen },
  { id: 'challenges', label: 'Challenges', icon: Flame },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
  { id: 'profile', label: 'Profile', icon: User },
];

const THEME_META_COLORS: Record<ThemeId, string> = {
  studio: '#f4f4f5',
  midnight: '#101113',
  'emerald-paper': '#f1f5f2',
  'obsidian-gold': '#101014',
  'high-contrast': '#ffffff',
  sunset: '#17101a',
  aurora: '#0b1517',
};

function evaluateUnlocksPure(
  draft: PlayerProfile,
  prevLevel: number
): { nextProfile: PlayerProfile; events: CelebrationEvent[]; bonusXp: number } {
  const events: CelebrationEvent[] = [];
  let bonusXp = 0;
  const unlocked = { ...draft.unlockedAchievements };
  const now = Date.now();

  for (const ach of ACHIEVEMENTS) {
    if (unlocked[ach.id]) continue;
    const prog = getAchievementProgress(ach, draft);
    if (prog >= ach.target) {
      unlocked[ach.id] = now;
      bonusXp += ach.xpReward;
      events.push({
        id: `ach-${ach.id}-${now}`,
        kind: 'achievement',
        title: ach.title,
        subtitle: ach.description,
        xp: ach.xpReward,
      });
    }
  }

  const nextProfile: PlayerProfile = {
    ...draft,
    xp: draft.xp + bonusXp,
    unlockedAchievements: unlocked,
  };

  const afterLevel = getLevelInfo(nextProfile.xp);
  if (afterLevel.level > prevLevel) {
    events.unshift({
      id: `lvl-${afterLevel.level}-${now}`,
      kind: 'level_up',
      title: `Level ${afterLevel.level} · ${afterLevel.title}`,
      subtitle: 'Your mental speed and consistency are paying off.',
    });
  }

  return { nextProfile, events, bonusXp };
}

export default function App() {
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [profileRevision, setProfileRevision] = useState(0);
  const profileRef = useRef<PlayerProfile>(profile);
  profileRef.current = profile;
  const lastSavedProfileRef = useRef<PlayerProfile | null>(null);
  const lastSaveOkRef = useRef<boolean>(false);

  const [screen, setScreen] = useState<Screen>('dashboard');
  const [learnTargetTechniqueId, setLearnTargetTechniqueId] = useState<string | null>(null);
  const [learnTargetCategory, setLearnTargetCategory] = useState<TopicId | null>(null);
  const [revisionLaunchScope, setRevisionLaunchScope] = useState<RevisionScope | null>(null);
  const [playConfig, setPlayConfig] = useState<{
    mode: PlayMode;
    operation?: PlayableOperation;
    challenge?: RotatingChallengeDef;
    launchId: number;
  }>({ mode: 'learn', launchId: 0 });
  const [celebrationQueue, setCelebrationQueue] = useState<CelebrationEvent[]>([]);
  const [weeklyBadgeQueue, setWeeklyBadgeQueue] = useState<WeeklyBadgeRecord[]>([]);
  const [rewardToastQueue, setRewardToastQueue] = useState<RewardUnlockNotice[]>([]);
  const seenRewardIdsRef = useRef<Set<string>>(new Set());
  const deferredEventsRef = useRef<CelebrationEvent[]>([]);

  // Apply theme, reduced motion, and browser theme-color meta
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', profile.cosmetics.theme);
    root.setAttribute(
      'data-reduced-motion',
      profile.cosmetics.reducedMotion ? 'true' : 'false'
    );
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute(
        'content',
        THEME_META_COLORS[profile.cosmetics.theme] ?? '#f4f4f5'
      );
    }
  }, [profile.cosmetics.theme, profile.cosmetics.reducedMotion]);

  // Configure sound engine when audio settings change
  useEffect(() => {
    sound.configure(profile.audio);
  }, [profile.audio]);

  // Persist profile on updates
  useEffect(() => {
    if (lastSaveOkRef.current && lastSavedProfileRef.current === profile) return;
    const saved = saveProfile(profile);
    lastSaveOkRef.current = saved;
    if (saved) {
      lastSavedProfileRef.current = profile;
    }
  }, [profile]);

  // Evaluate permanent reward pad, theme, and human avatar unlocks on app start and after progression changes
  useEffect(() => {
    const cosmeticDelta = evaluateCosmeticUnlocks(profile);
    const avatarDelta = evaluateHumanAvatarUnlocks(cosmeticDelta.nextProfile);
    if (!cosmeticDelta.changed && !avatarDelta.changed) return;

    profileRef.current = avatarDelta.nextProfile;
    setProfile(avatarDelta.nextProfile);

    const notices: RewardUnlockNotice[] = [];
    for (const pad of cosmeticDelta.newlyUnlockedPads) {
      const key = `pad:${pad.id}`;
      if (!seenRewardIdsRef.current.has(key)) {
        seenRewardIdsRef.current.add(key);
        notices.push({
          id: key,
          kind: 'pad',
          label: pad.name,
          description: pad.description,
        });
      }
    }
    for (const theme of cosmeticDelta.newlyUnlockedThemes) {
      const key = `theme:${theme.id}`;
      if (!seenRewardIdsRef.current.has(key)) {
        seenRewardIdsRef.current.add(key);
        notices.push({
          id: key,
          kind: 'theme',
          label: theme.name,
          description: theme.description,
        });
      }
    }
    for (const av of avatarDelta.newlyUnlockedAvatars) {
      const key = `avatar:${av.id}`;
      if (!seenRewardIdsRef.current.has(key)) {
        seenRewardIdsRef.current.add(key);
        notices.push({
          id: key,
          kind: 'avatar',
          label: av.name,
          description: `${av.title} · Ready to equip in Avatar Studio`,
          avatarId: av.id,
        });
      }
    }
    if (notices.length > 0) {
      sound.play('achievement');
      setRewardToastQueue((prev) => [...prev, ...notices]);
    }
  }, [
    profile.xp,
    profile.longestDailyStreak,
    profile.totalCorrect,
    profile.dailyFiveCompletions,
    profile.learnLessonsByOperation,
    profile.weeklyBadges,
    profile.unlockedPads,
    profile.unlockedThemes,
    profile.unlockedAvatars,
  ]);

  // Handle calendar date rollover cleanly if the app remains open past midnight
  useEffect(() => {
    const checkDayRollover = () => {
      const current = profileRef.current;
      const refreshed = refreshProfileForNewDay(current);
      if (refreshed !== current) {
        profileRef.current = refreshed;
        setProfile(refreshed);
      }
    };
    const intervalId = window.setInterval(checkDayRollover, 60000);
    window.addEventListener('focus', checkDayRollover);
    document.addEventListener('visibilitychange', checkDayRollover);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', checkDayRollover);
      document.removeEventListener('visibilitychange', checkDayRollover);
    };
  }, []);

  const triggerCelebrations = useCallback((events: CelebrationEvent[]) => {
    if (events.length === 0) return;
    if (events.some((e) => e.kind === 'level_up')) {
      sound.play('levelUp');
    } else if (events.some((e) => e.kind === 'achievement')) {
      sound.play('achievement');
    }
    setCelebrationQueue((prev) => [...prev, ...events]);
  }, []);

  const enqueueWeeklyBadges = useCallback(
    (records: WeeklyBadgeRecord[], playSound: boolean) => {
      if (records.length === 0) return;
      if (playSound) {
        sound.play('achievement');
      }
      setWeeklyBadgeQueue((prev) => {
        const existingKeys = new Set(
          prev.map((r) => buildWeeklyBadgeStorageKey(r.weekKey, r.badgeId))
        );
        const fresh = records.filter(
          (r) => !existingKeys.has(buildWeeklyBadgeStorageKey(r.weekKey, r.badgeId))
        );
        return fresh.length > 0 ? [...prev, ...fresh] : prev;
      });
    },
    []
  );

  const flushDeferredEvents = useCallback(() => {
    const pending = deferredEventsRef.current;
    if (pending.length === 0) return;
    deferredEventsRef.current = [];
    triggerCelebrations(pending);
  }, [triggerCelebrations]);

  useEffect(() => {
    if (screen !== 'play') {
      flushDeferredEvents();
    }
  }, [screen, flushDeferredEvents]);

  const handleQuestionResult = useCallback(
    (outcome: QuestionOutcome) => {
      // Guided Practice recovery after a wrong answer must not double-count attempts, accuracy, quests, or XP.
      if (outcome.isRecovery) {
        return { xpGained: 0, isNewFastest: false, streakMilestone: null };
      }

      const prev = profileRef.current;
      const today = getTodayKey();
      const prevLevel = getLevelInfo(prev.xp).level;
      const topicId: TopicId = outcome.topic ?? 'multiplication';
      const opKey: PlayableOperation =
        topicId === 'addition' ||
        topicId === 'subtraction' ||
        topicId === 'division' ||
        topicId === 'percentages'
          ? topicId
          : 'multiplication';
      const prevOpStats = prev.operationDifficultyStats[opKey];
      const diffStat = { ...prevOpStats[outcome.difficulty] };
      diffStat.attempted += 1;

      let xpGained = 0;
      let isNewFastest = false;
      let streakMilestone: number | null = null;

      const isIndependent = !outcome.guidedUsed && outcome.mode !== 'learn';

      let nextPerfectRun = prev.perfectTenRun;
      let nextHasTenPerfect = prev.hasTenPerfect;
      let nextBestStreak = prev.bestStreak;
      let nextLearnByOp = prev.learnLessonsByOperation;
      let nextLearnLessons = prev.learnLessonsCompleted;
      let nextHasBeatRecord = prev.hasBeatRecord;

      const isDailyFiveReplay =
        outcome.mode === 'daily5' && Boolean(prev.dailyFiveCompletions[today]);
      if (isDailyFiveReplay) {
        // Replaying today's already-completed Daily 5 does not double-count stats,
        // daily activity, XP, or overwrite the saved original daily result.
        return { xpGained: 0, isNewFastest: false, streakMilestone: null };
      }

      const isDailyReplay =
        outcome.mode === 'daily' && Boolean(prev.dailyCompletions[today]);
      const isChallengeReplay =
        outcome.mode === 'challenge' &&
        Boolean(
          outcome.challengeId &&
            prev.completedChallenges[`${today}-${outcome.challengeId}`]
        );

      if (outcome.correct) {
        diffStat.correct += 1;
        diffStat.totalTimeSec += outcome.timeSec;

        if (isIndependent) {
          if (
            diffStat.fastestTimeSec === null ||
            outcome.timeSec < diffStat.fastestTimeSec
          ) {
            if (diffStat.fastestTimeSec !== null) {
              isNewFastest = true;
              nextHasBeatRecord = true;
            }
            diffStat.fastestTimeSec = Number(outcome.timeSec.toFixed(2));
          }
        }

        if (outcome.mode === 'learn') {
          nextLearnByOp = {
            ...prev.learnLessonsByOperation,
            [opKey]: prev.learnLessonsByOperation[opKey] + 1,
          };
          const totalByOp =
            nextLearnByOp.multiplication +
            nextLearnByOp.addition +
            nextLearnByOp.subtraction +
            nextLearnByOp.division +
            nextLearnByOp.percentages;
          nextLearnLessons = Math.max(prev.learnLessonsCompleted + 1, totalByOp);
        }

        if (isIndependent) {
          nextPerfectRun += 1;
          if (nextPerfectRun >= 10) nextHasTenPerfect = true;

          if (outcome.streakAfter > nextBestStreak) {
            nextBestStreak = outcome.streakAfter;
          }
          if (
            outcome.streakAfter > 0 &&
            [5, 10, 15, 25, 30, 50].includes(outcome.streakAfter)
          ) {
            streakMilestone = outcome.streakAfter;
          }
        } else if (outcome.mode !== 'learn') {
          nextPerfectRun = 0;
        }

        if (!isDailyReplay && !isChallengeReplay) {
          const baseXp =
            outcome.mode === 'learn'
              ? 12
              : outcome.guidedUsed
              ? 6
              : outcome.difficulty === 0
              ? 14
              : outcome.difficulty === 1
              ? 20
              : 28;
          const streakBonus = isIndependent
            ? Math.min(12, Math.floor(outcome.streakAfter / 3) * 2)
            : 0;
          xpGained = baseXp + streakBonus;
        }
      } else {
        nextPerfectRun = 0;
      }

      const updatedQuests = prev.dailyQuests.map((q) => {
        if (q.kind === 'solve_count' && outcome.correct) {
          return { ...q, progress: Math.min(q.target, q.progress + 1) };
        }
        if (
          q.kind === 'learn_solve' &&
          outcome.mode === 'learn' &&
          outcome.correct
        ) {
          return { ...q, progress: Math.min(q.target, q.progress + 1) };
        }
        if (q.kind === 'reach_streak' && outcome.correct && isIndependent) {
          return {
            ...q,
            progress: Math.min(q.target, Math.max(q.progress, outcome.streakAfter)),
          };
        }
        if (
          q.kind === 'fast_solve' &&
          outcome.correct &&
          isIndependent &&
          outcome.timeSec <= 4.0
        ) {
          return { ...q, progress: Math.min(q.target, q.progress + 1) };
        }
        return q;
      });

      let nextMistakes: MistakeRecord[] = prev.recentMistakes;
      let nextRevisionStats = prev.revisionStats;
      if (!outcome.correct && typeof outcome.a === 'number' && typeof outcome.b === 'number') {
        const isDiv = topicId === 'division';
        const isPct = topicId === 'percentages';
        const captured = captureMistakeRecord(prev.recentMistakes, {
          questionKey:
            outcome.questionKey ??
            (isDiv
              ? `${outcome.a}/${outcome.b}`
              : isPct
              ? `${outcome.a}%of${outcome.b}`
              : `${outcome.a}x${outcome.b}`),
          questionPrompt:
            outcome.questionPrompt ??
            (isDiv
              ? `${outcome.a} ÷ ${outcome.b}`
              : isPct
              ? `${outcome.a}% of ${outcome.b}`
              : `${outcome.a} × ${outcome.b}`),
          operands: [outcome.a, outcome.b],
          userAnswer: outcome.userAnswer ?? null,
          correctAnswer:
            outcome.correctAnswer ??
            (isDiv
              ? outcome.a / outcome.b
              : isPct
              ? pctAmountToNumber(outcome.a, outcome.b)
              : outcome.a * outcome.b),
          category: outcome.topic ?? 'multiplication',
          techniqueId:
            outcome.techniqueId ??
            (isDiv ? 'short-division' : isPct ? 'pct-10-5' : 'crosswise-2digit'),
        });
        nextMistakes = captured.nextList;
        if (captured.isNewRecord) {
          nextRevisionStats = {
            ...prev.revisionStats,
            totalCaptured: prev.revisionStats.totalCaptured + 1,
          };
        }
      }

      const nextDailyActivity = mergeDailyActivity(prev.dailyActivity, today, {
        attempted: 1,
        correct: outcome.correct ? 1 : 0,
        durationSec: outcome.timeSec,
        xpEarned: xpGained,
      });

      const streakState = applyDailyStreakProgress(
        {
          dailyStreak: prev.dailyStreak,
          longestDailyStreak: prev.longestDailyStreak,
          lastDailyDate: prev.lastDailyDate,
          dailyActivity: nextDailyActivity,
          dailyCompletions: prev.dailyCompletions,
        },
        today
      );

      const prevTopic = prev.topicStats[topicId];
      const nextTopicStat: TopicStats = {
        attempted: prevTopic.attempted + 1,
        correct: prevTopic.correct + (outcome.correct ? 1 : 0),
        totalTimeSec: Number((prevTopic.totalTimeSec + outcome.timeSec).toFixed(2)),
        recentOutcomes: [...prevTopic.recentOutcomes, outcome.correct].slice(-20),
      };

      const trackedTechId =
        outcome.techniqueId ??
        (topicId === 'multiplication'
          ? 'crosswise-2digit'
          : topicId === 'addition'
          ? 'add-left-to-right'
          : topicId === 'subtraction'
          ? 'sub-place-value'
          : topicId === 'division'
          ? 'short-division'
          : topicId === 'percentages'
          ? 'pct-10-5'
          : undefined);
      const nextTechniqueProgressMap = { ...prev.techniqueProgress };
      if (trackedTechId) {
        const prevTech =
          prev.techniqueProgress[trackedTechId] ??
          createEmptyTechniqueProgress(trackedTechId);
        // Mastery counts strictly from unaided (non-guided, non-learn) practice/race attempts
        const countsForMastery = isIndependent;
        const completedLesson =
          outcome.mode === 'learn' &&
          outcome.correct &&
          Boolean(
            outcome.lessonCompletedNow ||
              (trackedTechId === 'crosswise-2digit' && nextLearnByOp.multiplication >= 3)
          );
        nextTechniqueProgressMap[trackedTechId] = {
          ...prevTech,
          started: true,
          attempted: prevTech.attempted + (countsForMastery ? 1 : 0),
          correct: prevTech.correct + (countsForMastery && outcome.correct ? 1 : 0),
          totalTimeSec: countsForMastery
            ? Number((prevTech.totalTimeSec + outcome.timeSec).toFixed(2))
            : prevTech.totalTimeSec,
          lessonsCompleted: completedLesson
            ? Math.max(1, prevTech.lessonsCompleted)
            : prevTech.lessonsCompleted,
          lastPracticedDate: today,
        };
      }

      const nextOpDiffStats = {
        ...prev.operationDifficultyStats,
        [opKey]: {
          ...prevOpStats,
          [outcome.difficulty]: diffStat,
        },
      };

      const draft: PlayerProfile = {
        ...prev,
        ...awardGameplayXp(prev, xpGained),
        avatarStats: recordAvatarAnswerStat(prev, outcome.correct),
        learnLessonsCompleted: nextLearnLessons,
        learnLessonsByOperation: nextLearnByOp,
        totalAttempted: prev.totalAttempted + 1,
        totalCorrect: prev.totalCorrect + (outcome.correct ? 1 : 0),
        currentStreak:
          outcome.mode === 'learn'
            ? prev.currentStreak
            : outcome.correct && isIndependent
            ? outcome.streakAfter
            : 0,
        bestStreak: nextBestStreak,
        perfectTenRun: nextPerfectRun,
        hasTenPerfect: nextHasTenPerfect,
        hasBeatRecord: nextHasBeatRecord,
        difficultyStats: nextOpDiffStats.multiplication,
        operationDifficultyStats: nextOpDiffStats,
        topicStats: {
          ...prev.topicStats,
          [topicId]: nextTopicStat,
        },
        techniqueProgress: nextTechniqueProgressMap,
        dailyActivity: nextDailyActivity,
        recentMistakes: nextMistakes,
        revisionStats: nextRevisionStats,
        dailyStreak: streakState.dailyStreak,
        longestDailyStreak: streakState.longestDailyStreak,
        lastDailyDate: streakState.lastDailyDate,
        dailyQuests: updatedQuests,
      };

      const { nextProfile: unlockedProfile, events, bonusXp } = evaluateUnlocksPure(
        draft,
        prevLevel
      );
      const nextProfile =
        bonusXp > 0
          ? {
              ...unlockedProfile,
              dailyActivity: mergeDailyActivity(
                unlockedProfile.dailyActivity,
                today,
                { xpEarned: bonusXp }
              ),
            }
          : unlockedProfile;

      profileRef.current = nextProfile;
      setProfile(nextProfile);

      const defer =
        outcome.mode === 'race' ||
        outcome.mode === 'daily' ||
        outcome.mode === 'daily5' ||
        outcome.mode === 'challenge';

      if (events.length > 0) {
        if (defer) {
          deferredEventsRef.current = [...deferredEventsRef.current, ...events];
        } else {
          triggerCelebrations(events);
        }
      }

      return { xpGained, isNewFastest, streakMilestone };
    },
    [triggerCelebrations]
  );

  const handleSessionFinish = useCallback(
    (summary: SessionSummaryPayload) => {
      const prev = profileRef.current;
      const prevLevel = getLevelInfo(prev.xp).level;
      const today = getTodayKey();

      if (
        summary.mode === 'daily5' &&
        (summary.dailyFiveIsReplay || Boolean(prev.dailyFiveCompletions[today]))
      ) {
        flushDeferredEvents();
        return { xpGained: 0, isNewRecord: false, rewardAlreadyClaimed: true };
      }
      const opKey: PlayableOperation =
        summary.topic === 'addition' ||
        summary.topic === 'subtraction' ||
        summary.topic === 'division' ||
        summary.topic === 'percentages'
          ? summary.topic
          : 'multiplication';
      const prevOpStats = prev.operationDifficultyStats[opKey];
      const diffStat = { ...prevOpStats[summary.difficulty] };

      let sessionXpBonus = 0;
      let isNewRecord = false;
      let nextHasBeatRecord = prev.hasBeatRecord;
      let rewardAlreadyClaimed = false;

      if (summary.mode === 'race' && typeof summary.raceScore === 'number') {
        const prevBest = diffStat.bestRace?.bestScore ?? 0;
        const acc =
          summary.attempted > 0
            ? Math.round((summary.correct / summary.attempted) * 100)
            : 0;
        if (!summary.abortedEarly && summary.raceScore > prevBest) {
          isNewRecord = true;
          nextHasBeatRecord = true;
          diffStat.bestRace = {
            bestScore: summary.raceScore,
            bestAccuracy: acc,
            achievedAt: today,
          };
        }
        if (summary.attempted > 0 && !summary.abortedEarly) {
          sessionXpBonus += 25 + summary.raceScore * 4;
        }
      }

      const nextDailyCompletions = { ...prev.dailyCompletions };

      if (summary.mode === 'daily' && summary.dailyCompleted) {
        const cfg = getDailyChallengeForDate(today);
        const alreadyDoneToday = Boolean(nextDailyCompletions[today]);
        if (!alreadyDoneToday) {
          sessionXpBonus += cfg.xpReward + (summary.dailyPerfect ? 40 : 0);
        } else {
          rewardAlreadyClaimed = true;
        }

        const existing = nextDailyCompletions[today];
        if (
          !existing ||
          summary.correct > existing.score ||
          (summary.correct === existing.score &&
            (summary.dailyTimeSec ?? 999) < existing.timeSec)
        ) {
          nextDailyCompletions[today] = {
            date: today,
            difficulty: summary.difficulty,
            score: summary.correct,
            total: cfg.questionCount,
            timeSec: summary.dailyTimeSec ?? 0,
            perfect: Boolean(summary.dailyPerfect),
          };
        }
      }

      const nextDailyFiveCompletions = { ...prev.dailyFiveCompletions };
      if (
        summary.mode === 'daily5' &&
        summary.dailyFiveCompleted &&
        !nextDailyFiveCompletions[today]
      ) {
        const results =
          summary.dailyFiveResults && summary.dailyFiveResults.length === 5
            ? summary.dailyFiveResults.map(Boolean)
            : Array.from({ length: 5 }, (_, idx) => idx < summary.correct);
        nextDailyFiveCompletions[today] = {
          date: today,
          difficulty: summary.dailyFiveDifficulty ?? summary.difficulty,
          score: results.filter(Boolean).length,
          total: 5,
          timeSec: Math.max(0, summary.dailyFiveTimeSec ?? 0),
          results,
          version: summary.dailyFiveVersion ?? 2,
        };
      }

      const nextCompletedChallenges = { ...prev.completedChallenges };
      if (summary.mode === 'challenge' && summary.challengeCompletedId) {
        const key = `${today}-${summary.challengeCompletedId}`;
        if (!nextCompletedChallenges[key]) {
          nextCompletedChallenges[key] = Date.now();
          sessionXpBonus += summary.challengeXpReward ?? 110;
        } else {
          rewardAlreadyClaimed = true;
        }
      }

      const updatedQuests = prev.dailyQuests.map((q) => {
        if (
          q.kind === 'finish_race' &&
          summary.mode === 'race' &&
          summary.attempted > 0 &&
          !summary.abortedEarly
        ) {
          return { ...q, progress: Math.min(q.target, q.progress + 1) };
        }
        return q;
      });

      const newSession = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        date: today,
        timestamp: Date.now(),
        mode: summary.mode,
        topic: summary.topic,
        difficulty: summary.difficulty,
        attempted: summary.attempted,
        correct: summary.correct,
        avgTimeSec: summary.avgTimeSec,
        bestTimeSec: summary.bestTimeSec,
        ...(summary.abortedEarly ? { abortedEarly: true } : {}),
      };

      // Only increment session count & bonus XP here (questions already accrued live in handleQuestionResult)
      const nextDailyActivity =
        summary.attempted > 0 || sessionXpBonus > 0
          ? mergeDailyActivity(prev.dailyActivity, today, {
              sessions: summary.attempted > 0 ? 1 : 0,
              xpEarned: sessionXpBonus,
            })
          : prev.dailyActivity;

      const streakState = applyDailyStreakProgress(
        {
          dailyStreak: prev.dailyStreak,
          longestDailyStreak: prev.longestDailyStreak,
          lastDailyDate: prev.lastDailyDate,
          dailyActivity: nextDailyActivity,
          dailyCompletions: nextDailyCompletions,
        },
        today
      );

      const nextOpDiffStats = {
        ...prev.operationDifficultyStats,
        [opKey]: {
          ...prevOpStats,
          [summary.difficulty]: diffStat,
        },
      };

      const draft: PlayerProfile = {
        ...prev,
        ...awardGameplayXp(prev, sessionXpBonus),
        totalSessions:
          summary.attempted > 0 ? prev.totalSessions + 1 : prev.totalSessions,
        hasBeatRecord: nextHasBeatRecord,
        difficultyStats: nextOpDiffStats.multiplication,
        operationDifficultyStats: nextOpDiffStats,
        sessions:
          summary.attempted > 0
            ? [...prev.sessions, newSession].slice(-20)
            : prev.sessions,
        dailyActivity: nextDailyActivity,
        dailyStreak: streakState.dailyStreak,
        longestDailyStreak: streakState.longestDailyStreak,
        lastDailyDate: streakState.lastDailyDate,
        dailyCompletions: nextDailyCompletions,
        dailyFiveCompletions: nextDailyFiveCompletions,
        completedChallenges: nextCompletedChallenges,
        dailyQuests: updatedQuests,
      };

      const { nextProfile: unlockedProfile, events, bonusXp } = evaluateUnlocksPure(
        draft,
        prevLevel
      );
      const nextProfile =
        bonusXp > 0
          ? {
              ...unlockedProfile,
              dailyActivity: mergeDailyActivity(
                unlockedProfile.dailyActivity,
                today,
                { xpEarned: bonusXp }
              ),
            }
          : unlockedProfile;

      let finalProfile = nextProfile;
      let newlyEarnedWeekly: WeeklyBadgeRecord[] = [];
      if (summary.attempted > 0 && !summary.abortedEarly) {
        const refDate = parseDateKey(today) ?? new Date();
        const awarded = awardEarnedWeeklyBadges(nextProfile, refDate, Date.now());
        finalProfile = awarded.nextProfile;
        newlyEarnedWeekly = awarded.newlyEarned;
      }

      profileRef.current = finalProfile;
      setProfile(finalProfile);

      const pendingDeferred = deferredEventsRef.current;
      deferredEventsRef.current = [];
      const combinedEvents = [...pendingDeferred, ...events];
      if (combinedEvents.length > 0) {
        triggerCelebrations(combinedEvents);
      }
      if (newlyEarnedWeekly.length > 0) {
        enqueueWeeklyBadges(newlyEarnedWeekly, combinedEvents.length === 0);
      }

      return { xpGained: sessionXpBonus, isNewRecord, rewardAlreadyClaimed };
    },
    [enqueueWeeklyBadges, flushDeferredEvents, triggerCelebrations]
  );

  const handleClaimQuest = useCallback(
    (questId: string) => {
      const prev = profileRef.current;
      const today = getTodayKey();
      const quest = prev.dailyQuests.find((q) => q.id === questId);
      if (!quest || quest.claimed || quest.progress < quest.target) return;

      const prevLevel = getLevelInfo(prev.xp).level;
      sound.play('dailyClaim');

      const draft: PlayerProfile = {
        ...prev,
        xp: prev.xp + quest.xpReward,
        dailyActivity: mergeDailyActivity(prev.dailyActivity, today, {
          xpEarned: quest.xpReward,
        }),
        dailyQuests: prev.dailyQuests.map((q) =>
          q.id === questId ? { ...q, claimed: true } : q
        ),
      };

      const { nextProfile: unlockedProfile, events, bonusXp } = evaluateUnlocksPure(
        draft,
        prevLevel
      );
      const nextProfile =
        bonusXp > 0
          ? {
              ...unlockedProfile,
              dailyActivity: mergeDailyActivity(
                unlockedProfile.dailyActivity,
                today,
                { xpEarned: bonusXp }
              ),
            }
          : unlockedProfile;

      profileRef.current = nextProfile;
      setProfile(nextProfile);

      if (events.length > 0) {
        triggerCelebrations(events);
      }
    },
    [triggerCelebrations]
  );

  const handleStartMode = useCallback(
    (
      mode: PlayMode,
      challenge?: RotatingChallengeDef,
      operation?: PlayableOperation
    ) => {
      sound.play('tap');
      flushDeferredEvents();
      setPlayConfig((prev) => ({
        mode,
        operation,
        challenge:
          challenge ??
          (mode === 'challenge'
            ? getFeaturedRotatingChallenge(getTodayKey())
            : undefined),
        launchId: prev.launchId + 1,
      }));
      setScreen('play');
    },
    [flushDeferredEvents]
  );

  const handleSelectOperation = useCallback((op: PlayableOperation) => {
    sound.play('tap');
    setProfile((prev) => {
      if (prev.selectedOperation === op) return prev;
      const next = { ...prev, selectedOperation: op };
      profileRef.current = next;
      return next;
    });
  }, []);

  const handleUpdateAudio = useCallback((patch: Partial<AudioSettings>) => {
    // Configure synchronously inside the user gesture so AudioContext.resume() is permitted
    sound.configure({ ...profileRef.current.audio, ...patch });
    setProfile((prev) => {
      const next = { ...prev, audio: { ...prev.audio, ...patch } };
      profileRef.current = next;
      return next;
    });
  }, []);

  const handleUpdateCosmetics = useCallback((patch: Partial<CosmeticSettings>) => {
    setProfile((prev) => {
      const sanitizedPatch: Partial<CosmeticSettings> = { ...patch };
      if (sanitizedPatch.avatarFrame !== undefined) {
        const candidate = sanitizedPatch.avatarFrame;
        if (!isValidAvatarFrameId(candidate) || !isAvatarFrameUnlocked(candidate, prev)) {
          delete sanitizedPatch.avatarFrame;
        }
      }
      if (sanitizedPatch.theme !== undefined) {
        const candidate = sanitizedPatch.theme;
        if (!VALID_THEMES.includes(candidate) || !isThemeUnlocked(candidate, prev)) {
          delete sanitizedPatch.theme;
        }
      }
      if (sanitizedPatch.padStyle !== undefined) {
        const candidate = sanitizedPatch.padStyle;
        if (!VALID_PADS.includes(candidate) || !isPadStyleUnlocked(candidate, prev)) {
          delete sanitizedPatch.padStyle;
        }
      }
      if (Object.keys(sanitizedPatch).length === 0) return prev;
      const nextCosmetics = { ...prev.cosmetics, ...sanitizedPatch };
      if (
        nextCosmetics.theme === prev.cosmetics.theme &&
        nextCosmetics.padStyle === prev.cosmetics.padStyle &&
        nextCosmetics.crest === prev.cosmetics.crest &&
        nextCosmetics.avatarFrame === prev.cosmetics.avatarFrame &&
        nextCosmetics.reducedMotion === prev.cosmetics.reducedMotion
      ) {
        return prev;
      }
      const next = { ...prev, cosmetics: nextCosmetics };
      profileRef.current = next;
      return next;
    });
  }, []);

  const handleUpdateGoals = useCallback((patch: Partial<LearningGoals>) => {
    sound.play('tap');
    setProfile((prev) => {
      const next = {
        ...prev,
        goals: sanitizeGoals({ ...prev.goals, ...patch }),
      };
      profileRef.current = next;
      return next;
    });
  }, []);

  const handleUpdateDisplayName = useCallback((name: string) => {
    const cleaned = normalizeDisplayName(name);
    const nextName = cleaned.length > 0 ? cleaned : 'Guest';
    setProfile((prev) => {
      if (prev.displayName === nextName) return prev;
      const next = {
        ...prev,
        displayName: nextName,
      };
      profileRef.current = next;
      return next;
    });
  }, []);

  const handleSelectAvatar = useCallback((avatarId: AnyAvatarId) => {
    setProfile((prev) => {
      if (!canEquipAvatar(avatarId, prev)) return prev;
      sound.play('tap');
      const next = {
        ...prev,
        avatarId,
      };
      profileRef.current = next;
      return next;
    });
  }, []);

  const handleResetProgress = useCallback(() => {
    sound.play('tap');
    clearDailyFiveDraft();
    const fresh = resetProfile();
    profileRef.current = fresh;
    lastSavedProfileRef.current = null;
    lastSaveOkRef.current = false;
    setProfile(fresh);
    setCelebrationQueue([]);
    setWeeklyBadgeQueue([]);
    deferredEventsRef.current = [];
  }, []);

  /**
   * Flushes any uncommitted display name edit or pending React profile state
   * to localStorage before exporting a backup. Returns the flushed profile when
   * this tab had pending changes (or the last save failed), or null when nothing
   * is pending so the caller reads directly from localStorage without overwriting
   * newer data written by another tab.
   */
  const handleFlushPendingProfile = useCallback(
    (pendingDisplayName?: string): PlayerProfile | null => {
      if (pendingDisplayName !== undefined) {
        const cleaned = normalizeDisplayName(pendingDisplayName);
        const nextName = cleaned.length > 0 ? cleaned : 'Guest';
        if (nextName !== profileRef.current.displayName) {
          const next: PlayerProfile = {
            ...profileRef.current,
            displayName: nextName,
          };
          profileRef.current = next;
          const saved = saveProfile(next);
          lastSaveOkRef.current = saved;
          if (saved) {
            lastSavedProfileRef.current = next;
          }
          setProfile((prev) =>
            prev.displayName === nextName ? prev : { ...prev, displayName: nextName }
          );
          return next;
        }
      }

      if (!lastSaveOkRef.current || profileRef.current !== lastSavedProfileRef.current) {
        const saved = saveProfile(profileRef.current);
        lastSaveOkRef.current = saved;
        if (saved) {
          lastSavedProfileRef.current = profileRef.current;
        }
        return profileRef.current;
      }

      return null;
    },
    []
  );

  /**
   * Applies an already-verified restored profile from localStorage into React
   * state and clears stale transient queues/targets across all screens without
   * forcing a full page reload or rewriting the already-verified save.
   */
  const handleApplyRestoredProfile = useCallback((restored: PlayerProfile) => {
    sound.configure(restored.audio);
    clearDailyFiveDraft();
    profileRef.current = restored;
    lastSavedProfileRef.current = restored;
    lastSaveOkRef.current = true;
    deferredEventsRef.current = [];
    setCelebrationQueue([]);
    setWeeklyBadgeQueue([]);
    setLearnTargetTechniqueId(null);
    setLearnTargetCategory(null);
    setRevisionLaunchScope(null);
    setProfile(restored);
    setProfileRevision((prev) => prev + 1);
  }, []);

  const handleMarkTechniqueStarted = useCallback((techniqueId: string) => {
    setProfile((prev) => {
      const existing = prev.techniqueProgress[techniqueId];
      if (existing?.started) return prev;
      const base = existing ?? createEmptyTechniqueProgress(techniqueId);
      const next: PlayerProfile = {
        ...prev,
        techniqueProgress: {
          ...prev.techniqueProgress,
          [techniqueId]: { ...base, started: true },
        },
      };
      profileRef.current = next;
      return next;
    });
  }, []);

  const handleRecordTechniqueAttempt = useCallback(
    (payload: TechniqueAttemptPayload) => {
      const prev = profileRef.current;
      const today = getTodayKey();
      const prevLevel = getLevelInfo(prev.xp).level;
      const xpGained = payload.correct ? 12 : 0;

      const prevTech =
        prev.techniqueProgress[payload.techniqueId] ??
        createEmptyTechniqueProgress(payload.techniqueId);
      const nextTech = {
        ...prevTech,
        started: true,
        attempted: prevTech.attempted + 1,
        correct: prevTech.correct + (payload.correct ? 1 : 0),
        totalTimeSec: Number((prevTech.totalTimeSec + payload.timeSec).toFixed(2)),
        lastPracticedDate: today,
      };

      const prevTopic = prev.topicStats[payload.category];
      const nextTopicStat: TopicStats = {
        attempted: prevTopic.attempted + 1,
        correct: prevTopic.correct + (payload.correct ? 1 : 0),
        totalTimeSec: Number((prevTopic.totalTimeSec + payload.timeSec).toFixed(2)),
        recentOutcomes: [...prevTopic.recentOutcomes, payload.correct].slice(-20),
      };

      const nextDailyActivity = mergeDailyActivity(prev.dailyActivity, today, {
        attempted: 1,
        correct: payload.correct ? 1 : 0,
        durationSec: payload.timeSec,
        xpEarned: xpGained,
      });

      const streakState = applyDailyStreakProgress(
        {
          dailyStreak: prev.dailyStreak,
          longestDailyStreak: prev.longestDailyStreak,
          lastDailyDate: prev.lastDailyDate,
          dailyActivity: nextDailyActivity,
          dailyCompletions: prev.dailyCompletions,
        },
        today
      );

      const updatedQuests = prev.dailyQuests.map((q) => {
        if (q.kind === 'solve_count' && payload.correct) {
          return { ...q, progress: Math.min(q.target, q.progress + 1) };
        }
        return q;
      });

      let nextMistakes: MistakeRecord[] = prev.recentMistakes;
      let nextRevisionStats = prev.revisionStats;
      if (
        !payload.correct &&
        payload.questionKey &&
        payload.questionPrompt &&
        typeof payload.correctAnswer === 'number'
      ) {
        const captured = captureMistakeRecord(prev.recentMistakes, {
          questionKey: payload.questionKey,
          questionPrompt: payload.questionPrompt,
          operands: payload.operands,
          userAnswer: payload.userAnswer ?? null,
          correctAnswer: payload.correctAnswer,
          category: payload.category,
          techniqueId: payload.techniqueId,
        });
        nextMistakes = captured.nextList;
        if (captured.isNewRecord) {
          nextRevisionStats = {
            ...prev.revisionStats,
            totalCaptured: prev.revisionStats.totalCaptured + 1,
          };
        }
      }

      let nextOpDiffStats = prev.operationDifficultyStats;
      let nextHasBeatRecord = prev.hasBeatRecord;
      if (
        payload.difficulty !== undefined &&
        (payload.category === 'multiplication' ||
          payload.category === 'addition' ||
          payload.category === 'subtraction' ||
          payload.category === 'division' ||
          payload.category === 'percentages')
      ) {
        const opKey: PlayableOperation = payload.category;
        const prevOpBucket = prev.operationDifficultyStats[opKey];
        const diffStat = { ...prevOpBucket[payload.difficulty] };
        diffStat.attempted += 1;
        if (payload.correct) {
          diffStat.correct += 1;
          diffStat.totalTimeSec = Number(
            (diffStat.totalTimeSec + payload.timeSec).toFixed(2)
          );
          if (
            diffStat.fastestTimeSec === null ||
            payload.timeSec < diffStat.fastestTimeSec
          ) {
            if (diffStat.fastestTimeSec !== null) {
              nextHasBeatRecord = true;
            }
            diffStat.fastestTimeSec = Number(payload.timeSec.toFixed(2));
          }
        }
        nextOpDiffStats = {
          ...prev.operationDifficultyStats,
          [opKey]: {
            ...prevOpBucket,
            [payload.difficulty]: diffStat,
          },
        };
      }

      const draft: PlayerProfile = {
        ...prev,
        ...awardGameplayXp(prev, xpGained),
        avatarStats: recordAvatarAnswerStat(prev, payload.correct),
        totalAttempted: prev.totalAttempted + 1,
        totalCorrect: prev.totalCorrect + (payload.correct ? 1 : 0),
        hasBeatRecord: nextHasBeatRecord,
        difficultyStats: nextOpDiffStats.multiplication,
        operationDifficultyStats: nextOpDiffStats,
        topicStats: {
          ...prev.topicStats,
          [payload.category]: nextTopicStat,
        },
        techniqueProgress: {
          ...prev.techniqueProgress,
          [payload.techniqueId]: nextTech,
        },
        dailyActivity: nextDailyActivity,
        recentMistakes: nextMistakes,
        revisionStats: nextRevisionStats,
        dailyStreak: streakState.dailyStreak,
        longestDailyStreak: streakState.longestDailyStreak,
        lastDailyDate: streakState.lastDailyDate,
        dailyQuests: updatedQuests,
      };

      const { nextProfile: unlockedProfile, events, bonusXp } = evaluateUnlocksPure(
        draft,
        prevLevel
      );
      const nextProfile =
        bonusXp > 0
          ? {
              ...unlockedProfile,
              dailyActivity: mergeDailyActivity(
                unlockedProfile.dailyActivity,
                today,
                { xpEarned: bonusXp }
              ),
            }
          : unlockedProfile;

      profileRef.current = nextProfile;
      setProfile(nextProfile);
      if (events.length > 0) {
        triggerCelebrations(events);
      }

      return { xpGained };
    },
    [triggerCelebrations]
  );

  const handleFinishTechniqueSet = useCallback(
    (payload: TechniqueSessionFinishPayload) => {
      const prev = profileRef.current;
      const today = getTodayKey();
      const prevLevel = getLevelInfo(prev.xp).level;
      const def = getTechniqueById(payload.techniqueId);

      const prevTech =
        prev.techniqueProgress[payload.techniqueId] ??
        createEmptyTechniqueProgress(payload.techniqueId);
      const wasCompleted = prevTech.lessonsCompleted >= 1;
      const prevMastery = def
        ? computeTechniqueMastery(prevTech, def).status === 'mastered'
        : false;

      const accuracy =
        payload.attempted > 0
          ? Math.round((payload.correct / payload.attempted) * 100)
          : 0;

      const nextLessonsCompleted = payload.passed
        ? prevTech.lessonsCompleted + 1
        : prevTech.lessonsCompleted;
      const nextTech = {
        ...prevTech,
        started: true,
        lessonsCompleted: nextLessonsCompleted,
        practiceSessions:
          payload.attempted > 0
            ? prevTech.practiceSessions + 1
            : prevTech.practiceSessions,
        bestScore: Math.max(prevTech.bestScore, payload.correct),
        bestAccuracy: Math.max(prevTech.bestAccuracy, accuracy),
        bestAvgTimeSec:
          payload.avgTimeSec !== null
            ? prevTech.bestAvgTimeSec === null
              ? payload.avgTimeSec
              : Math.min(prevTech.bestAvgTimeSec, payload.avgTimeSec)
            : prevTech.bestAvgTimeSec,
        lastPracticedDate: today,
      };

      const newlyCompleted = payload.passed && !wasCompleted;
      const nextMastery = def
        ? computeTechniqueMastery(nextTech, def).status === 'mastered'
        : false;
      const newlyMastered = nextMastery && !prevMastery;

      const xpGained = payload.passed ? (newlyCompleted ? 50 : 30) : 10;

      const newSession = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        date: today,
        timestamp: Date.now(),
        mode: 'practice' as PlayMode,
        topic: def?.category,
        difficulty: payload.difficulty,
        attempted: payload.attempted,
        correct: payload.correct,
        avgTimeSec: payload.avgTimeSec,
        bestTimeSec: payload.bestTimeSec ?? null,
      };

      const nextDailyActivity = mergeDailyActivity(prev.dailyActivity, today, {
        sessions: payload.attempted > 0 ? 1 : 0,
        xpEarned: xpGained,
      });

      const streakState = applyDailyStreakProgress(
        {
          dailyStreak: prev.dailyStreak,
          longestDailyStreak: prev.longestDailyStreak,
          lastDailyDate: prev.lastDailyDate,
          dailyActivity: nextDailyActivity,
          dailyCompletions: prev.dailyCompletions,
        },
        today
      );

      const draft: PlayerProfile = {
        ...prev,
        ...awardGameplayXp(prev, xpGained),
        totalSessions:
          payload.attempted > 0 ? prev.totalSessions + 1 : prev.totalSessions,
        techniqueProgress: {
          ...prev.techniqueProgress,
          [payload.techniqueId]: nextTech,
        },
        sessions:
          payload.attempted > 0
            ? [...prev.sessions, newSession].slice(-20)
            : prev.sessions,
        dailyActivity: nextDailyActivity,
        dailyStreak: streakState.dailyStreak,
        longestDailyStreak: streakState.longestDailyStreak,
        lastDailyDate: streakState.lastDailyDate,
      };

      const { nextProfile: unlockedProfile, events, bonusXp } = evaluateUnlocksPure(
        draft,
        prevLevel
      );
      const nextProfile =
        bonusXp > 0
          ? {
              ...unlockedProfile,
              dailyActivity: mergeDailyActivity(
                unlockedProfile.dailyActivity,
                today,
                { xpEarned: bonusXp }
              ),
            }
          : unlockedProfile;

      let finalProfile = nextProfile;
      let newlyEarnedWeekly: WeeklyBadgeRecord[] = [];
      if (payload.attempted > 0) {
        const refDate = parseDateKey(today) ?? new Date();
        const awarded = awardEarnedWeeklyBadges(nextProfile, refDate, Date.now());
        finalProfile = awarded.nextProfile;
        newlyEarnedWeekly = awarded.newlyEarned;
      }

      profileRef.current = finalProfile;
      setProfile(finalProfile);
      if (events.length > 0) {
        triggerCelebrations(events);
      }
      if (newlyEarnedWeekly.length > 0) {
        enqueueWeeklyBadges(newlyEarnedWeekly, events.length === 0);
      }

      return { xpGained, newlyCompleted, newlyMastered };
    },
    [enqueueWeeklyBadges, triggerCelebrations]
  );

  const handleRecordRevisionAttempt = useCallback(
    (payload: RevisionAttemptPayload) => {
      const prev = profileRef.current;
      const today = getTodayKey();
      const prevLevel = getLevelInfo(prev.xp).level;

      const outcome = applyRevisionOutcome(
        prev.recentMistakes,
        payload.mistakeId,
        payload.correct,
        payload.submittedAnswer
      );

      // Keep revision XP & time tracked separately without distorting first-attempt accuracy metrics
      const nextDailyActivity =
        outcome.xpAwarded > 0 || payload.timeSec > 0
          ? mergeDailyActivity(prev.dailyActivity, today, {
              durationSec: payload.timeSec,
              xpEarned: outcome.xpAwarded,
            })
          : prev.dailyActivity;

      const draft: PlayerProfile = {
        ...prev,
        ...awardGameplayXp(prev, outcome.xpAwarded),
        avatarStats: recordAvatarAnswerStat(prev, payload.correct),
        recentMistakes: outcome.nextList,
        revisionStats: {
          ...prev.revisionStats,
          totalRevisionAttempts: prev.revisionStats.totalRevisionAttempts + 1,
          totalRevisionCorrect:
            prev.revisionStats.totalRevisionCorrect + (payload.correct ? 1 : 0),
        },
        dailyActivity: nextDailyActivity,
      };

      const { nextProfile: unlockedProfile, events, bonusXp } = evaluateUnlocksPure(
        draft,
        prevLevel
      );
      const nextProfile =
        bonusXp > 0
          ? {
              ...unlockedProfile,
              dailyActivity: mergeDailyActivity(
                unlockedProfile.dailyActivity,
                today,
                { xpEarned: bonusXp }
              ),
            }
          : unlockedProfile;

      profileRef.current = nextProfile;
      setProfile(nextProfile);
      if (events.length > 0) {
        triggerCelebrations(events);
      }

      return {
        xpAwarded: outcome.xpAwarded,
        newlyMastered: outcome.newlyMastered,
        updatedRecord: outcome.updatedRecord,
      };
    },
    [triggerCelebrations]
  );

  const handleFinishRevisionSession = useCallback(
    (payload: { attempted: number; correct: number }) => {
      if (payload.attempted <= 0) return;
      setProfile((prev) => {
        const next: PlayerProfile = {
          ...prev,
          revisionStats: {
            ...prev.revisionStats,
            sessionsCompleted: prev.revisionStats.sessionsCompleted + 1,
          },
        };
        profileRef.current = next;
        return next;
      });
    },
    []
  );

  const bestRaceByOpAndDiff: Record<PlayableOperation, Record<Difficulty, number>> = {
    multiplication: {
      0: profile.operationDifficultyStats.multiplication[0].bestRace?.bestScore ?? 0,
      1: profile.operationDifficultyStats.multiplication[1].bestRace?.bestScore ?? 0,
      2: profile.operationDifficultyStats.multiplication[2].bestRace?.bestScore ?? 0,
    },
    addition: {
      0: profile.operationDifficultyStats.addition[0].bestRace?.bestScore ?? 0,
      1: profile.operationDifficultyStats.addition[1].bestRace?.bestScore ?? 0,
      2: profile.operationDifficultyStats.addition[2].bestRace?.bestScore ?? 0,
    },
    subtraction: {
      0: profile.operationDifficultyStats.subtraction[0].bestRace?.bestScore ?? 0,
      1: profile.operationDifficultyStats.subtraction[1].bestRace?.bestScore ?? 0,
      2: profile.operationDifficultyStats.subtraction[2].bestRace?.bestScore ?? 0,
    },
    division: {
      0: profile.operationDifficultyStats.division[0].bestRace?.bestScore ?? 0,
      1: profile.operationDifficultyStats.division[1].bestRace?.bestScore ?? 0,
      2: profile.operationDifficultyStats.division[2].bestRace?.bestScore ?? 0,
    },
    percentages: {
      0: profile.operationDifficultyStats.percentages[0].bestRace?.bestScore ?? 0,
      1: profile.operationDifficultyStats.percentages[1].bestRace?.bestScore ?? 0,
      2: profile.operationDifficultyStats.percentages[2].bestRace?.bestScore ?? 0,
    },
  };

  const fastestByOpAndDiff: Record<
    PlayableOperation,
    Record<Difficulty, number | null>
  > = {
    multiplication: {
      0: profile.operationDifficultyStats.multiplication[0].fastestTimeSec,
      1: profile.operationDifficultyStats.multiplication[1].fastestTimeSec,
      2: profile.operationDifficultyStats.multiplication[2].fastestTimeSec,
    },
    addition: {
      0: profile.operationDifficultyStats.addition[0].fastestTimeSec,
      1: profile.operationDifficultyStats.addition[1].fastestTimeSec,
      2: profile.operationDifficultyStats.addition[2].fastestTimeSec,
    },
    subtraction: {
      0: profile.operationDifficultyStats.subtraction[0].fastestTimeSec,
      1: profile.operationDifficultyStats.subtraction[1].fastestTimeSec,
      2: profile.operationDifficultyStats.subtraction[2].fastestTimeSec,
    },
    division: {
      0: profile.operationDifficultyStats.division[0].fastestTimeSec,
      1: profile.operationDifficultyStats.division[1].fastestTimeSec,
      2: profile.operationDifficultyStats.division[2].fastestTimeSec,
    },
    percentages: {
      0: profile.operationDifficultyStats.percentages[0].fastestTimeSec,
      1: profile.operationDifficultyStats.percentages[1].fastestTimeSec,
      2: profile.operationDifficultyStats.percentages[2].fastestTimeSec,
    },
  };

  const levelInfo = getLevelInfo(profile.xp);
  const todayKey = getTodayKey();

  return (
    <div
      className={`${
        screen === 'play' ? 'h-full overflow-hidden' : 'min-h-full'
      } text-[var(--ink)] flex flex-col`}
    >
      {screen === 'play' ? (
        <ScreenErrorBoundary
          resetKey={`${screen}-${playConfig.launchId}`}
          fullScreen
          onBack={() => {
            flushDeferredEvents();
            setScreen('dashboard');
          }}
        >
          <Suspense fallback={<ScreenLoadingFallback fullScreen />}>
          <GameArena
            key={`${profileRevision}-${playConfig.mode}-${playConfig.challenge?.id ?? 'std'}-${playConfig.launchId}`}
            initialMode={playConfig.mode}
            initialOperation={playConfig.operation ?? profile.selectedOperation}
            initialDifficulty={profile.lastDifficulty}
            initialStreak={profile.currentStreak}
            learnLessonsByOperation={profile.learnLessonsByOperation}
            bestRaceByOpAndDiff={bestRaceByOpAndDiff}
            fastestByOpAndDiff={fastestByOpAndDiff}
            dailyAlreadyDone={Boolean(profile.dailyCompletions[todayKey])}
            dailyFiveDifficulty={getDailyFiveDifficulty(profile)}
            dailyFiveOriginalResult={profile.dailyFiveCompletions[todayKey]}
            rotatingChallenge={playConfig.challenge}
            padStyle={profile.cosmetics.padStyle}
            techniqueProgress={profile.techniqueProgress}
            onMarkTechniqueStarted={handleMarkTechniqueStarted}
            onRecordTechniqueAttempt={handleRecordTechniqueAttempt}
            onFinishTechniqueSet={handleFinishTechniqueSet}
            onOpenLearnLibrary={(category, techId) => {
              flushDeferredEvents();
              setLearnTargetCategory(category);
              setLearnTargetTechniqueId(techId ?? null);
              setScreen('learn');
            }}
            onExit={() => {
              flushDeferredEvents();
              setScreen('dashboard');
            }}
            onOperationChange={handleSelectOperation}
            onDifficultyChange={(d) =>
              setProfile((prev) => {
                const next = { ...prev, lastDifficulty: d };
                profileRef.current = next;
                return next;
              })
            }
            onQuestionResult={handleQuestionResult}
            onSessionFinish={handleSessionFinish}
          />
          </Suspense>
        </ScreenErrorBoundary>
      ) : (
        <>
          {/* Clean Top Bar */}
          <header className="sticky top-0 z-30 bg-[var(--bg)]/90 backdrop-blur-md border-b border-[var(--line)]">
            <div className="max-w-5xl mx-auto px-4 h-14 flex items-center justify-between gap-4 sm:gap-8">
              <button
                type="button"
                onClick={() => {
                  sound.play('tap');
                  setScreen('dashboard');
                }}
                className="font-display text-lg font-bold tracking-tight text-[var(--ink)] whitespace-nowrap shrink-0"
              >
                CrossCount
              </button>

              <nav
                className="hidden md:flex items-center gap-4 lg:gap-5"
                aria-label="Primary navigation"
              >
                {DESKTOP_NAV_ITEMS.map((item) => {
                  const active = screen === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        sound.play('tap');
                        setScreen(item.id);
                      }}
                      className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                        active
                          ? 'text-[var(--ink)] font-semibold'
                          : 'text-[var(--mute)] hover:text-[var(--ink)]'
                      }`}
                    >
                      {item.label}
                      {active && (
                        <span
                          aria-hidden="true"
                          className="absolute left-0 right-0 -bottom-0.5 h-0.5 rounded-full bg-[var(--accent)]"
                        />
                      )}
                    </button>
                  );
                })}
              </nav>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  aria-label="Open player profile"
                  onClick={() => {
                    sound.play('tap');
                    setScreen('profile');
                  }}
                  className={`min-h-[44px] min-w-[44px] px-1.5 rounded-xl border bg-[var(--surface)] inline-flex items-center justify-center gap-2 transition-colors ${
                    screen === 'profile'
                      ? 'border-[var(--accent)]'
                      : 'border-[var(--line)] hover:border-[var(--line-strong)]'
                  }`}
                >
                  <PlayerAvatar
                    avatarId={profile.avatarId}
                    frameId={profile.cosmetics.avatarFrame}
                    size="xs"
                  />
                  <span className="hidden sm:inline text-xs font-semibold text-[var(--ink)] max-w-[96px] truncate pr-1">
                    {(profile.displayName || '').trim() || 'Guest'}
                  </span>
                </button>

                <button
                  type="button"
                  aria-label="Open settings"
                  onClick={() => {
                    sound.play('tap');
                    setScreen('settings');
                  }}
                  className={`md:hidden w-11 h-11 rounded-xl border bg-[var(--surface)] flex items-center justify-center transition-colors ${
                    screen === 'settings'
                      ? 'border-[var(--accent)] text-[var(--accent)]'
                      : 'border-[var(--line)] text-[var(--ink)] hover:border-[var(--line-strong)]'
                  }`}
                >
                  <Settings className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  aria-label={
                    profile.audio.sfxEnabled ? 'Mute sound' : 'Unmute sound'
                  }
                  onClick={() =>
                    handleUpdateAudio({ sfxEnabled: !profile.audio.sfxEnabled })
                  }
                  className="w-11 h-11 rounded-xl bg-[var(--surface)] border border-[var(--line)] flex items-center justify-center text-[var(--ink)] hover:border-[var(--line-strong)] transition-colors"
                >
                  {profile.audio.sfxEnabled ? (
                    <Volume2 className="w-4 h-4" />
                  ) : (
                    <VolumeX className="w-4 h-4 text-[var(--mute)]" />
                  )}
                </button>
              </div>
            </div>
          </header>

          {/* Main Content Area */}
          <main className="flex-1 w-full max-w-5xl mx-auto px-4 pt-5 pb-28 md:pb-10">
            {screen === 'dashboard' && (
              <DashboardScreen
                key={profileRevision}
                profile={profile}
                onStartMode={handleStartMode}
                onSelectOperation={handleSelectOperation}
                onSelectDifficulty={(d) => {
                  sound.play('tap');
                  setProfile((prev) => {
                    const next = { ...prev, lastDifficulty: d };
                    profileRef.current = next;
                    return next;
                  });
                }}
                onClaimQuest={handleClaimQuest}
                onUpdateGoals={handleUpdateGoals}
                onOpenChallenges={() => {
                  sound.play('tap');
                  setScreen('challenges');
                }}
                onOpenLearn={() => {
                  sound.play('tap');
                  setLearnTargetCategory(profile.selectedOperation);
                  setScreen('learn');
                }}
                onOpenStats={() => {
                  sound.play('tap');
                  setScreen('stats');
                }}
                onOpenBadges={() => {
                  sound.play('tap');
                  setScreen('achievements');
                }}
                onOpenProfile={() => {
                  sound.play('tap');
                  setScreen('profile');
                }}
                onOpenSettings={() => {
                  sound.play('tap');
                  setScreen('settings');
                }}
                onOpenMistakes={(startDueRevision) => {
                  sound.play('tap');
                  setRevisionLaunchScope(
                    startDueRevision
                      ? {
                          kind: 'due',
                          label: 'Due Today Review',
                          launchId: Date.now(),
                        }
                      : null
                  );
                  setScreen('mistakes');
                }}
              />
            )}

            <ScreenErrorBoundary resetKey={screen}>
              <Suspense fallback={<ScreenLoadingFallback />}>
              {screen === 'learn' && (
                <LearnLibraryScreen
                  key={profileRevision}
                  profile={profile}
                  initialCategory={learnTargetCategory}
                  onConsumeInitialCategory={() => setLearnTargetCategory(null)}
                  initialTechniqueId={learnTargetTechniqueId}
                  onConsumeInitialTechnique={() => setLearnTargetTechniqueId(null)}
                  onOpenMistakeNotebook={() => {
                    setRevisionLaunchScope(null);
                    setScreen('mistakes');
                  }}
                  onOpenClassicCrosswise={(mode, op) => {
                    if (op) handleSelectOperation(op);
                    handleStartMode(mode, undefined, op);
                  }}
                  onMarkTechniqueStarted={handleMarkTechniqueStarted}
                  onRecordPracticeAttempt={handleRecordTechniqueAttempt}
                  onFinishPracticeSet={handleFinishTechniqueSet}
                />
              )}

              {screen === 'mistakes' && (
                <MistakeNotebookScreen
                  key={profileRevision}
                  profile={profile}
                  initialScope={revisionLaunchScope}
                  onConsumeInitialScope={() => setRevisionLaunchScope(null)}
                  onRecordRevisionAttempt={handleRecordRevisionAttempt}
                  onFinishRevisionSession={handleFinishRevisionSession}
                  onOpenTechniqueLesson={(techId) => {
                    setLearnTargetTechniqueId(techId);
                    setScreen('learn');
                  }}
                  onOpenLibrary={() => setScreen('learn')}
                />
              )}

              {screen === 'challenges' && (
                <ChallengesScreen
                  key={profileRevision}
                  profile={profile}
                  onStartMode={handleStartMode}
                />
              )}

              {screen === 'stats' && (
                <StatsScreen key={profileRevision} profile={profile} />
              )}

              {screen === 'achievements' && (
                <AchievementsScreen
                  key={profileRevision}
                  profile={profile}
                  level={levelInfo.level}
                  onSelectCrest={(crest: CrestId) => {
                    sound.play('tap');
                    handleUpdateCosmetics({ crest });
                  }}
                />
              )}

              {screen === 'profile' && (
                <ProfileScreen
                  key={profileRevision}
                  profile={profile}
                  onUpdateDisplayName={handleUpdateDisplayName}
                  onSelectAvatar={handleSelectAvatar}
                  onUpdateCosmetics={handleUpdateCosmetics}
                  onOpenSettings={() => {
                    sound.play('tap');
                    setScreen('settings');
                  }}
                  onOpenBadges={() => {
                    sound.play('tap');
                    setScreen('achievements');
                  }}
                />
              )}

              {screen === 'settings' && (
                <SettingsScreen
                  profile={profile}
                  onUpdateAudio={handleUpdateAudio}
                  onUpdateCosmetics={handleUpdateCosmetics}
                  onUpdateDisplayName={handleUpdateDisplayName}
                  onUpdateGoals={handleUpdateGoals}
                  onOpenProfile={() => {
                    sound.play('tap');
                    setScreen('profile');
                  }}
                  onResetProgress={handleResetProgress}
                  onFlushPendingProfile={handleFlushPendingProfile}
                  onApplyRestoredProfile={handleApplyRestoredProfile}
                />
              )}
              </Suspense>
            </ScreenErrorBoundary>
          </main>

          {/* Mobile Floating Bottom Navigation Dock */}
          <nav
            aria-label="Mobile navigation"
            className="md:hidden fixed bottom-0 left-0 right-0 z-40 pointer-events-none px-2 sm:px-3 pb-[calc(env(safe-area-inset-bottom,0px)+0.5rem)]"
          >
            <div className="pointer-events-auto cc-dock backdrop-blur-lg rounded-2xl p-1 max-w-md mx-auto">
              <div className="grid grid-cols-5 gap-0.5 sm:gap-1">
                {MOBILE_NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = screen === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-current={active ? 'page' : undefined}
                      onClick={() => {
                        sound.play('tap');
                        setScreen(item.id);
                      }}
                      className={`relative min-h-[46px] px-0.5 py-1.5 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-colors duration-150 ${
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--ink)] font-semibold'
                          : 'text-[var(--mute)] hover:text-[var(--ink)] font-medium'
                      }`}
                    >
                      <Icon
                        className={`w-[18px] h-[18px] shrink-0 ${
                          active ? 'text-[var(--accent)]' : ''
                        }`}
                      />
                      <span className="text-[10px] sm:text-[11px] leading-tight tracking-tight whitespace-nowrap truncate max-w-full">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </nav>
        </>
      )}

      {/* Queued Level-Up / Achievement Celebration Modal */}
      {celebrationQueue.length > 0 && (
        <Suspense fallback={null}>
          <CelebrationModal
            event={celebrationQueue[0] ?? null}
            onDismiss={() => {
              sound.play('tap');
              setCelebrationQueue((prev) => prev.slice(1));
            }}
          />
        </Suspense>
      )}
      {/* Non-blocking Weekly Mastery Badge Toast (shown after any modal clears) */}
      {celebrationQueue.length === 0 && weeklyBadgeQueue.length > 0 && (
        <WeeklyBadgeToast
          record={weeklyBadgeQueue[0]}
          remainingCount={weeklyBadgeQueue.length}
          isPlayScreen={screen === 'play'}
          onDismiss={() => setWeeklyBadgeQueue((prev) => prev.slice(1))}
          onViewBadges={
            screen === 'achievements'
              ? undefined
              : () => {
                  sound.play('tap');
                  setWeeklyBadgeQueue([]);
                  setScreen('achievements');
                }
          }
        />
      )}
      {/* Non-blocking one-time Reward Pad / Theme Unlock Toast */}
      {celebrationQueue.length === 0 &&
        weeklyBadgeQueue.length === 0 &&
        rewardToastQueue.length > 0 && (
          <RewardUnlockToast
            notice={rewardToastQueue[0]}
            remainingCount={rewardToastQueue.length}
            isPlayScreen={screen === 'play'}
            onDismiss={() => setRewardToastQueue((prev) => prev.slice(1))}
            onView={
              screen === 'profile' || (screen === 'settings' && rewardToastQueue[0].kind !== 'avatar')
                ? undefined
                : () => {
                    const targetScreen =
                      rewardToastQueue[0].kind === 'avatar' ? 'profile' : 'settings';
                    sound.play('tap');
                    setRewardToastQueue([]);
                    setScreen(targetScreen);
                  }
            }
          />
        )}
    </div>
  );
}

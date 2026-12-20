import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Check,
  Flame,
  HardDrive,
  Keyboard,
  Lock,
  Palette,
  Pencil,
  Settings,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  AnyAvatarId,
  AvatarStyle,
  CosmeticSettings,
  Difficulty,
  PlayableOperation,
  PlayerProfile,
} from '../types/game';
import {
  AVATARS,
  AVATAR_STYLE_LABELS,
  getAvatarById,
} from '../utils/avatars';
import {
  HUMAN_AVATARS,
  canEquipAvatar,
  getAnyAvatarDisplayName,
  getHumanAvatarById,
  getMasteryTierInfo,
  getMasteryXp,
  isValidHumanAvatarId,
} from '../utils/humanAvatars';
import { DIFFICULTY_LABELS } from '../utils/math';
import {
  ACHIEVEMENTS,
  formatDurationShort,
  formatFriendlyDate,
  getAchievementProgress,
  getAvatarFrameById,
  getLevelInfo,
  getTodayKey,
  isMeaningfulPracticeDay,
} from '../utils/progression';
import { MAX_DISPLAY_NAME_LENGTH, normalizeDisplayName } from '../utils/storage';
import { sound } from '../utils/sound';
import { ActivityCalendar } from './ActivityCalendar';
import { CrestBadge } from './CrestBadge';
import { PlayerAvatar } from './PlayerAvatar';
import {
  AvatarFramesPanel,
  NumberPadPicker,
  ThemePicker,
} from './customization';
import {
  Card,
  EmptyState,
  IconTile,
  ProgressBar,
  SectionHeader,
  SegmentedControl,
  StatTile,
} from './ui';

export type ProfileTab = 'overview' | 'achievements' | 'records' | 'activity';

interface ProfileScreenProps {
  profile: PlayerProfile;
  onUpdateDisplayName: (name: string) => void;
  onSelectAvatar: (avatarId: AnyAvatarId) => void;
  onUpdateCosmetics?: (patch: Partial<CosmeticSettings>) => void;
  onOpenSettings: () => void;
  onOpenBadges: () => void;
}

const OP_NAMES: Record<PlayableOperation, string> = {
  multiplication: 'Multiplication',
  addition: 'Addition',
  subtraction: 'Subtraction',
  division: 'Division',
  percentages: 'Percentages',
};

const OP_SHORT: Record<PlayableOperation, string> = {
  multiplication: '×',
  addition: '+',
  subtraction: '−',
  division: '÷',
  percentages: '%',
};

const ALL_OPS: PlayableOperation[] = [
  'multiplication',
  'addition',
  'subtraction',
  'division',
  'percentages',
];

function formatEpochDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  profile,
  onUpdateDisplayName,
  onSelectAvatar,
  onUpdateCosmetics,
  onOpenSettings,
  onOpenBadges,
}) => {
  const todayKey = getTodayKey();
  const levelInfo = getLevelInfo(profile.xp);
  const currentAvatarName = getAnyAvatarDisplayName(profile.avatarId);
  const currentHumanAvatar = getHumanAvatarById(profile.avatarId);
  const currentHumanMastery = currentHumanAvatar
    ? getMasteryTierInfo(getMasteryXp(profile, currentHumanAvatar.id))
    : null;
  const equippedFrame = getAvatarFrameById(profile.cosmetics.avatarFrame);

  const [activeTab, setActiveTab] = useState<ProfileTab>('overview');
  const [recordsOp, setRecordsOp] = useState<PlayableOperation>(
    profile.selectedOperation ?? 'multiplication'
  );
  const [selectedDate, setSelectedDate] = useState<string>(todayKey);
  const [achFilter, setAchFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [avatarCategory, setAvatarCategory] = useState<'human' | 'geometric'>('human');
  const [avatarStyleFilter, setAvatarStyleFilter] = useState<'all' | AvatarStyle>('all');
  const [previewAvatarId, setPreviewAvatarId] = useState<AnyAvatarId>(profile.avatarId);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    setPreviewAvatarId(profile.avatarId);
  }, [profile.avatarId]);

  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(profile.displayName);
  const [nameError, setNameError] = useState<string | null>(null);

  const avatarSectionRef = useRef<HTMLElement | null>(null);

  const normalizedDraft = normalizeDisplayName(nameInput);
  const previewName = isEditingName
    ? normalizedDraft || profile.displayName || 'Guest'
    : profile.displayName || 'Guest';

  const startEditingName = () => {
    setNameInput(profile.displayName || 'Guest');
    setNameError(null);
    setIsEditingName(true);
  };

  const cancelEditingName = () => {
    setNameInput(profile.displayName);
    setNameError(null);
    setIsEditingName(false);
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeDisplayName(nameInput);
    if (cleaned.length === 0) {
      setNameError('Display name cannot be empty.');
      return;
    }
    if (cleaned.length > MAX_DISPLAY_NAME_LENGTH) {
      setNameError(`Maximum ${MAX_DISPLAY_NAME_LENGTH} characters allowed.`);
      return;
    }
    onUpdateDisplayName(cleaned);
    setNameInput(cleaned);
    setNameError(null);
    setIsEditingName(false);
    setSavedNotice('Name updated');
    window.setTimeout(() => setSavedNotice(null), 2000);
  };

  const handlePickAvatar = (avatarId: AnyAvatarId) => {
    sound.play('tap');
    setPreviewAvatarId(avatarId);
    if (!canEquipAvatar(avatarId, profile)) {
      return;
    }
    onSelectAvatar(avatarId);
    setSavedNotice('Avatar saved');
    window.setTimeout(() => setSavedNotice(null), 1800);
  };

  const handleEquipPreviewedAvatar = () => {
    if (!canEquipAvatar(previewAvatarId, profile)) return;
    if (previewAvatarId === profile.avatarId) return;
    sound.play('tap');
    onSelectAvatar(previewAvatarId);
    setSavedNotice('Avatar saved');
    window.setTimeout(() => setSavedNotice(null), 1800);
  };

  const jumpToAvatarPicker = () => {
    setActiveTab('overview');
    requestAnimationFrame(() => {
      avatarSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
  };

  const overallAccuracy =
    profile.totalAttempted > 0
      ? Math.round((profile.totalCorrect / profile.totalAttempted) * 100)
      : null;

  const longestDailyStreak = Math.max(
    profile.longestDailyStreak,
    profile.dailyStreak
  );

  const dailyFiveCount = Object.keys(profile.dailyFiveCompletions ?? {}).length;
  const weeklyBadgeCount = Object.keys(profile.weeklyBadges ?? {}).length;

  const unlockedCount = useMemo(
    () => ACHIEVEMENTS.filter((a) => Boolean(profile.unlockedAchievements[a.id])).length,
    [profile.unlockedAchievements]
  );

  const strongestAchievement = useMemo(() => {
    const unlocked = ACHIEVEMENTS.filter((a) =>
      Boolean(profile.unlockedAchievements[a.id])
    );
    if (unlocked.length === 0) return null;
    return [...unlocked].sort((a, b) => b.xpReward - a.xpReward)[0];
  }, [profile.unlockedAchievements]);

  const closestLockedAchievement = useMemo(() => {
    const locked = ACHIEVEMENTS.filter(
      (a) => !profile.unlockedAchievements[a.id]
    ).map((a) => {
      const prog = getAchievementProgress(a, profile);
      return { def: a, prog, ratio: prog / a.target };
    });
    if (locked.length === 0) return null;
    locked.sort((a, b) => b.ratio - a.ratio);
    return locked[0];
  }, [profile]);

  const favoriteTopic = useMemo(() => {
    let bestOp: PlayableOperation | null = null;
    let bestAttempts = 0;

    for (const op of ALL_OPS) {
      const att = profile.topicStats[op]?.attempted ?? 0;
      if (att > bestAttempts) {
        bestAttempts = att;
        bestOp = op;
      }
    }

    if (bestOp && bestAttempts > 0) {
      return `${OP_NAMES[bestOp]} (${bestAttempts} ${bestAttempts === 1 ? 'problem' : 'problems'})`;
    }
    const totalLearn = Math.max(
      profile.learnLessonsCompleted,
      profile.learnLessonsByOperation.multiplication +
        profile.learnLessonsByOperation.addition +
        profile.learnLessonsByOperation.subtraction +
        profile.learnLessonsByOperation.division +
        profile.learnLessonsByOperation.percentages
    );
    if (totalLearn > 0) {
      return `Guided Learn (${totalLearn} ${totalLearn === 1 ? 'lesson' : 'lessons'})`;
    }
    return null;
  }, [profile.topicStats, profile.learnLessonsCompleted, profile.learnLessonsByOperation]);

  const bestRaceOverall = useMemo(() => {
    let best: {
      operation: PlayableOperation;
      difficulty: Difficulty;
      bestScore: number;
      bestAccuracy: number;
      achievedAt: string;
    } | null = null;

    for (const op of ALL_OPS) {
      for (const d of [0, 1, 2] as Difficulty[]) {
        const br = profile.operationDifficultyStats[op][d].bestRace;
        if (br && (!best || br.bestScore > best.bestScore)) {
          best = {
            operation: op,
            difficulty: d,
            bestScore: br.bestScore,
            bestAccuracy: br.bestAccuracy,
            achievedAt: br.achievedAt,
          };
        }
      }
    }
    return best;
  }, [profile.operationDifficultyStats]);

  const fastestOverall = useMemo(() => {
    let fastest: {
      operation: PlayableOperation;
      difficulty: Difficulty;
      timeSec: number;
    } | null = null;
    for (const op of ALL_OPS) {
      for (const d of [0, 1, 2] as Difficulty[]) {
        const t = profile.operationDifficultyStats[op][d].fastestTimeSec;
        if (t !== null && (!fastest || t < fastest.timeSec)) {
          fastest = { operation: op, difficulty: d, timeSec: t };
        }
      }
    }
    return fastest;
  }, [profile.operationDifficultyStats]);

  const bestSessionAccuracy = useMemo(() => {
    const valid = profile.sessions.filter((s) => s.attempted > 0);
    if (valid.length === 0) return null;
    return Math.max(
      ...valid.map((s) => Math.round((s.correct / s.attempted) * 100))
    );
  }, [profile.sessions]);

  const filteredAvatars = useMemo(
    () =>
      avatarStyleFilter === 'all'
        ? AVATARS
        : AVATARS.filter((a) => a.style === avatarStyleFilter),
    [avatarStyleFilter]
  );

  const visibleAchievements = useMemo(
    () =>
      ACHIEVEMENTS.filter((a) => {
        const unlocked = Boolean(profile.unlockedAchievements[a.id]);
        if (achFilter === 'unlocked') return unlocked;
        if (achFilter === 'locked') return !unlocked;
        return true;
      }),
    [achFilter, profile.unlockedAchievements]
  );

  const activityTotals = useMemo(() => {
    const entries = Object.values(profile.dailyActivity);
    let activeDays = 0;
    let totalDurationSec = 0;
    for (const day of entries) {
      totalDurationSec += day.durationSec;
      if (
        isMeaningfulPracticeDay(
          day,
          Boolean(profile.dailyCompletions[day.date])
        )
      ) {
        activeDays += 1;
      }
    }
    for (const dateKey of Object.keys(profile.dailyCompletions)) {
      if (!profile.dailyActivity[dateKey]) {
        activeDays += 1;
      }
    }
    return { activeDays, totalDurationSec };
  }, [profile.dailyActivity, profile.dailyCompletions]);

  const selectedDayActivity = profile.dailyActivity[selectedDate] ?? null;
  const selectedDayDaily = profile.dailyCompletions[selectedDate] ?? null;
  const activePreviewId: AnyAvatarId = isEditingName ? profile.avatarId : previewAvatarId;
  const previewHumanDef = getHumanAvatarById(activePreviewId);
  const previewHumanUnlocked = previewHumanDef
    ? previewHumanDef.isUnlocked(profile)
    : false;
  const previewHumanProgress =
    previewHumanDef && !previewHumanUnlocked ? previewHumanDef.getProgress(profile) : null;
  const previewHumanMastery =
    previewHumanDef && previewHumanUnlocked
      ? getMasteryTierInfo(getMasteryXp(profile, previewHumanDef.id))
      : null;
  const previewHumanStats = previewHumanDef
    ? profile.avatarStats?.[previewHumanDef.id] ?? null
    : null;
  const activePreviewGeoDef = getAvatarById(activePreviewId);
  const unlockedHumanCount = useMemo(
    () => HUMAN_AVATARS.filter((av) => av.isUnlocked(profile)).length,
    [profile]
  );

  const xpNeeded = levelInfo.isMaxLevel ? 1 : Math.max(1, levelInfo.xpNeededForLevel);
  const xpIntoLevel = levelInfo.isMaxLevel ? 1 : levelInfo.xpIntoLevel;
  const xpRemaining = levelInfo.isMaxLevel
    ? 0
    : Math.max(0, levelInfo.xpNeededForLevel - levelInfo.xpIntoLevel);

  return (
    <div className="space-y-5 pb-4">
      {/* 1. Player Hero Card */}
      <Card variant="hero" className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={jumpToAvatarPicker}
              aria-label="Change avatar"
              className="rounded-3xl shrink-0 transition-transform active:scale-95"
            >
              <PlayerAvatar
                avatarId={profile.avatarId}
                frameId={profile.cosmetics.avatarFrame}
                size="xl"
                level={levelInfo.level}
                label={`${previewName} avatar`}
              />
            </button>

            <div className="min-w-0 flex-1 space-y-1">
              {isEditingName ? (
                <form onSubmit={handleSaveName} className="space-y-2 max-w-sm">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      value={nameInput}
                      maxLength={MAX_DISPLAY_NAME_LENGTH}
                      onChange={(e) => {
                        setNameInput(e.target.value);
                        if (nameError) setNameError(null);
                      }}
                      aria-label="Display name"
                      autoFocus
                      className="min-h-[44px] w-full px-3 rounded-xl bg-[var(--surface)] border border-[var(--line-strong)] text-sm font-semibold text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
                    />
                    <button
                      type="submit"
                      aria-label="Save display name"
                      className="min-h-[44px] min-w-[44px] rounded-xl bg-[var(--accent)] text-[var(--on-accent)] grid place-items-center shrink-0 hover:opacity-95"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelEditingName}
                      aria-label="Cancel name edit"
                      className="min-h-[44px] min-w-[44px] rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] text-[var(--mute)] hover:text-[var(--ink)] grid place-items-center shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  {nameError ? (
                    <p className="text-xs text-[var(--bad)] font-medium">{nameError}</p>
                  ) : (
                    <p className="text-[11px] text-[var(--mute)]">
                      Up to {MAX_DISPLAY_NAME_LENGTH} characters · Stored locally on this device
                    </p>
                  )}
                </form>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)] truncate">
                    {previewName}
                  </h1>
                  <button
                    type="button"
                    onClick={startEditingName}
                    aria-label="Edit display name"
                    className="min-h-[44px] min-w-[44px] -my-2 rounded-xl text-[var(--mute)] hover:text-[var(--ink)] hover:bg-[var(--surface)]/70 grid place-items-center transition-colors shrink-0"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  {savedNotice && (
                    <span className="text-xs font-semibold text-[var(--ok)]">
                      {savedNotice}
                    </span>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs sm:text-sm text-[var(--mute)]">
                <span className="font-semibold text-[var(--ink)]">
                  Lv {levelInfo.level} · {levelInfo.title}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--carry)]">
                  <Flame className="w-3.5 h-3.5 shrink-0" />
                  {profile.dailyStreak}d streak
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[var(--mute)]">
                <span data-testid="profile-equipped-frame">
                  Frame: {equippedFrame.name}
                </span>
                <span aria-hidden="true">·</span>
                <span data-testid="profile-equipped-avatar">
                  {currentHumanAvatar ? 'Avatar' : 'Emblem'}: {currentAvatarName}
                </span>
                {currentHumanMastery && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-[var(--ink)]">
                      {currentHumanMastery.name}
                    </span>
                  </>
                )}
                {profile.memberSince && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>Since {formatFriendlyDate(profile.memberSince)}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <CrestBadge crest={profile.cosmetics.crest} level={levelInfo.level} size="md" />
            <button
              type="button"
              onClick={onOpenBadges}
              className="min-h-[44px] px-3.5 rounded-xl bg-[var(--surface)] border border-[var(--line-strong)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] transition-colors inline-flex items-center gap-1.5"
            >
              <Award className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <span>Badges</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="min-h-[44px] px-3.5 rounded-xl bg-[var(--surface)] border border-[var(--line-strong)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] transition-colors inline-flex items-center gap-1.5"
            >
              <Settings className="w-4 h-4 text-[var(--mute)] shrink-0" />
              <span>Settings</span>
            </button>
          </div>
        </div>

        {/* Horizontal XP Progress Bar */}
        <div className="space-y-1.5 pt-1">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-mono-num font-semibold text-[var(--ink)]">
              {levelInfo.isMaxLevel
                ? `${levelInfo.currentXp.toLocaleString()} XP`
                : `${levelInfo.xpIntoLevel.toLocaleString()} / ${levelInfo.xpNeededForLevel.toLocaleString()} XP`}
            </span>
            <span className="text-[var(--mute)] font-medium">
              {levelInfo.isMaxLevel
                ? 'Max rank reached'
                : `${xpRemaining.toLocaleString()} XP to Lv ${levelInfo.level + 1}`}
            </span>
          </div>
          <ProgressBar
            value={xpIntoLevel}
            max={xpNeeded}
            size="md"
            tone="xp"
            ariaLabel={`Level ${levelInfo.level} XP progress`}
          />
        </div>
      </Card>

      {/* 2. Section Navigation */}
      <SegmentedControl<ProfileTab>
        value={activeTab}
        onChange={(tab) => {
          sound.play('tap');
          setActiveTab(tab);
        }}
        twoRowOnMobile
        ariaLabel="Profile sections"
        options={[
          { value: 'overview', label: 'Overview' },
          { value: 'achievements', label: 'Badges' },
          { value: 'records', label: 'Records' },
          { value: 'activity', label: 'Activity' },
        ]}
      />

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'overview' && (
        <div className="space-y-5">
          {/* Balanced 2x2 Personal Progress StatTile grid */}
          <section aria-label="Personal progress" className="space-y-3">
            <SectionHeader
              title="Personal Progress"
              subtitle="Totals recorded locally from your completed practice"
            />
            <div className="grid grid-cols-2 gap-3">
              <StatTile
                label="Total XP"
                value={profile.xp.toLocaleString()}
                sublabel={`Level ${levelInfo.level} · ${levelInfo.title}`}
                tone="accent"
              />
              <StatTile
                label="Best answer streak"
                value={profile.bestStreak.toLocaleString()}
                sublabel="Best correct run"
                tone="carry"
              />
              <StatTile
                label="Correct answers"
                value={profile.totalCorrect.toLocaleString()}
                sublabel={
                  overallAccuracy !== null
                    ? `${overallAccuracy}% accuracy`
                    : 'No attempts yet'
                }
                tone="ok"
              />
              <StatTile
                label="Daily 5 sets"
                value={dailyFiveCount.toLocaleString()}
                sublabel={`Best daily: ${longestDailyStreak}d`}
                tone="info"
              />
            </div>

            {/* Compact secondary summary strip */}
            <Card className="p-4 grid grid-cols-3 gap-3 text-center">
              <div>
                <div className="text-[11px] text-[var(--mute)]">Sessions</div>
                <div className="font-num text-lg font-bold text-[var(--ink)] mt-0.5">
                  {profile.totalSessions}
                </div>
              </div>
              <div className="border-x border-[var(--line)]">
                <div className="text-[11px] text-[var(--mute)]">Weekly Badges</div>
                <div className="font-num text-lg font-bold text-[var(--ink)] mt-0.5">
                  {weeklyBadgeCount}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-[var(--mute)]">Milestones</div>
                <div className="font-num text-lg font-bold text-[var(--ink)] mt-0.5">
                  {unlockedCount}/{ACHIEVEMENTS.length}
                </div>
              </div>
            </Card>
          </section>

          {/* Avatar Studio — 12 illustrated human characters + 12 preserved geometric emblems */}
          <Card as="section" className="p-4 sm:p-5 space-y-4">
            <div
              ref={avatarSectionRef as React.RefObject<HTMLDivElement>}
              className="space-y-4"
              data-testid="avatar-studio"
            >
              <SectionHeader
                title="Avatar Studio"
                subtitle={
                  avatarCategory === 'human'
                    ? 'Earn independent mastery XP with each character'
                    : '12 geometric emblems · Updates immediately across CrossCount'
                }
                action={
                  <span
                    className="text-xs font-mono-num font-semibold text-[var(--mute)] whitespace-nowrap"
                    data-testid="avatar-studio-count"
                  >
                    {avatarCategory === 'human'
                      ? `${unlockedHumanCount}/${HUMAN_AVATARS.length} unlocked`
                      : `${AVATARS.length} available`}
                  </span>
                }
              />

              {/* Category toggle: Human Characters vs Geometric Emblems */}
              <SegmentedControl<'human' | 'geometric'>
                value={avatarCategory}
                onChange={(cat) => {
                  sound.play('tap');
                  setAvatarCategory(cat);
                  if (cat === 'human' && !isValidHumanAvatarId(previewAvatarId)) {
                    setPreviewAvatarId(
                      isValidHumanAvatarId(profile.avatarId)
                        ? profile.avatarId
                        : HUMAN_AVATARS[0].id
                    );
                  } else if (cat === 'geometric' && isValidHumanAvatarId(previewAvatarId)) {
                    setPreviewAvatarId(
                      !isValidHumanAvatarId(profile.avatarId)
                        ? profile.avatarId
                        : AVATARS[0].id
                    );
                  }
                }}
                ariaLabel="Avatar category"
                options={[
                  { value: 'human', label: `Characters (${HUMAN_AVATARS.length})` },
                  { value: 'geometric', label: `Geometric (${AVATARS.length})` },
                ]}
              />

              {/* Detailed Selected / Previewed Avatar Card */}
              <div
                className="rounded-2xl bg-[var(--surface-alt)] border border-[var(--line)] p-3.5 sm:p-4 space-y-3"
                data-testid="avatar-studio-preview"
              >
                <div className="flex items-start sm:items-center gap-3.5">
                  <div className="relative shrink-0">
                    <PlayerAvatar
                      avatarId={activePreviewId}
                      frameId={
                        previewHumanDef && !previewHumanUnlocked
                          ? 'classic'
                          : profile.cosmetics.avatarFrame
                      }
                      size="xl"
                      label={`Preview of ${
                        previewHumanDef ? previewHumanDef.name : activePreviewGeoDef.name
                      }`}
                      className={
                        previewHumanDef && !previewHumanUnlocked ? 'opacity-65 grayscale-[0.4]' : ''
                      }
                    />
                    {previewHumanDef && !previewHumanUnlocked && (
                      <span
                        aria-hidden="true"
                        className="absolute inset-0 rounded-3xl bg-black/35 grid place-items-center text-white"
                      >
                        <Lock className="w-6 h-6" />
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-display font-bold text-base text-[var(--ink)] truncate">
                          {previewHumanDef ? previewHumanDef.name : activePreviewGeoDef.name}
                        </div>
                        <div className="text-xs text-[var(--mute)]">
                          {previewHumanDef ? (
                            <>
                              {previewHumanDef.title} ·{' '}
                              {previewHumanDef.gender === 'female' ? 'Female' : 'Male'}
                            </>
                          ) : (
                            AVATAR_STYLE_LABELS[activePreviewGeoDef.style]
                          )}
                        </div>
                      </div>

                      {activePreviewId === profile.avatarId ? (
                        <span className="text-xs font-semibold text-[var(--accent)] inline-flex items-center gap-1 shrink-0">
                          <Check className="w-3.5 h-3.5" />
                          Equipped
                        </span>
                      ) : previewHumanDef && !previewHumanUnlocked ? (
                        <span className="text-xs font-semibold text-[var(--mute)] inline-flex items-center gap-1 shrink-0">
                          <Lock className="w-3.5 h-3.5" />
                          Locked
                        </span>
                      ) : (
                        <button
                          type="button"
                          data-testid="avatar-equip-button"
                          onClick={handleEquipPreviewedAvatar}
                          className="min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-xs font-semibold hover:opacity-95 transition-opacity shrink-0"
                        >
                          Equip
                        </button>
                      )}
                    </div>

                    {/* Mastery progress (unlocked human) OR Unlock progress (locked human) */}
                    {previewHumanDef && previewHumanUnlocked && previewHumanMastery && (
                      <div className="space-y-1.5 pt-0.5" data-testid="avatar-mastery-panel">
                        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs">
                          <span className="font-semibold text-[var(--ink)]">
                            {previewHumanMastery.name}
                          </span>
                          <span className="font-mono-num text-[var(--mute)]">
                            {previewHumanMastery.isMaxTier
                              ? `${previewHumanMastery.currentXp.toLocaleString()} XP · Max tier`
                              : `${previewHumanMastery.currentXp.toLocaleString()} / ${previewHumanMastery.nextTierXp!.toLocaleString()} XP to ${previewHumanMastery.nextTierName}`}
                          </span>
                        </div>
                        <ProgressBar
                          value={previewHumanMastery.isMaxTier ? 1 : previewHumanMastery.xpIntoTier}
                          max={
                            previewHumanMastery.isMaxTier
                              ? 1
                              : Math.max(1, previewHumanMastery.xpNeededForTier)
                          }
                          size="sm"
                          tone="xp"
                          ariaLabel={`${previewHumanDef.name} mastery progress`}
                        />
                        {previewHumanStats && previewHumanStats.answered > 0 && (
                          <div className="text-[11px] text-[var(--mute)] font-mono-num">
                            {previewHumanStats.answered} answered ·{' '}
                            {Math.round(
                              (previewHumanStats.correct / previewHumanStats.answered) * 100
                            )}
                            % accuracy with {previewHumanDef.name}
                          </div>
                        )}
                      </div>
                    )}

                    {previewHumanDef && !previewHumanUnlocked && (
                      <div className="space-y-1.5 pt-0.5" data-testid="avatar-locked-panel">
                        <p className="text-xs font-medium text-[var(--ink)] leading-snug">
                          {previewHumanDef.unlockRequirement}
                        </p>
                        {previewHumanProgress && (
                          <>
                            <ProgressBar
                              value={previewHumanProgress.current}
                              max={previewHumanProgress.target}
                              size="sm"
                              tone="accent"
                              ariaLabel={`${previewHumanDef.name} unlock progress`}
                            />
                            <div className="text-[11px] font-mono-num text-[var(--mute)]">
                              {previewHumanProgress.label}
                            </div>
                          </>
                        )}
                      </div>
                    )}

                    {!previewHumanDef && (
                      <div className="text-xs font-semibold text-[var(--ok)] pt-0.5">
                        Classic geometric emblem · Always unlocked
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {avatarCategory === 'human' ? (
                <div
                  className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5"
                  data-testid="human-avatar-grid"
                >
                  {HUMAN_AVATARS.map((av) => {
                    const unlocked = av.isUnlocked(profile);
                    const equipped = profile.avatarId === av.id;
                    const previewing = activePreviewId === av.id;
                    const masteryXp = getMasteryXp(profile, av.id);
                    const tierInfo = getMasteryTierInfo(masteryXp);

                    return (
                      <button
                        key={av.id}
                        type="button"
                        data-testid={`human-avatar-card-${av.id}`}
                        data-unlocked={unlocked ? 'true' : 'false'}
                        data-equipped={equipped ? 'true' : 'false'}
                        aria-pressed={equipped}
                        aria-label={
                          unlocked
                            ? `${av.name}, ${tierInfo.name}${equipped ? ', equipped' : ''}`
                            : `${av.name}, locked. ${av.unlockRequirement}`
                        }
                        onClick={() => handlePickAvatar(av.id)}
                        className={`min-h-[44px] rounded-2xl border p-2.5 flex flex-col items-center text-center gap-2 transition-colors relative ${
                          equipped
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                            : previewing
                            ? 'border-[var(--line-strong)] bg-[var(--surface-alt)]'
                            : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-strong)]'
                        }`}
                      >
                        <div className="relative">
                          <PlayerAvatar
                            avatarId={av.id}
                            frameId={equipped ? profile.cosmetics.avatarFrame : 'classic'}
                            size="lg"
                            className={!unlocked ? 'opacity-55 grayscale-[0.5]' : ''}
                          />
                          {equipped ? (
                            <span
                              aria-hidden="true"
                              className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-[var(--accent)] text-[var(--on-accent)] grid place-items-center shadow-xs"
                            >
                              <Check className="w-3 h-3" />
                            </span>
                          ) : !unlocked ? (
                            <span
                              aria-hidden="true"
                              className="absolute inset-0 rounded-2xl bg-black/35 grid place-items-center text-white"
                            >
                              <Lock className="w-4 h-4" />
                            </span>
                          ) : null}
                        </div>

                        <div className="w-full min-w-0 space-y-1">
                          <div className="font-display font-bold text-xs text-[var(--ink)] truncate">
                            {av.name}
                          </div>

                          {unlocked ? (
                            <>
                              <div className="text-[11px] font-medium text-[var(--mute)] truncate">
                                {tierInfo.name} ·{' '}
                                <span className="font-mono-num">{masteryXp}</span> XP
                              </div>
                              <ProgressBar
                                value={tierInfo.isMaxTier ? 1 : tierInfo.xpIntoTier}
                                max={
                                  tierInfo.isMaxTier
                                    ? 1
                                    : Math.max(1, tierInfo.xpNeededForTier)
                                }
                                size="sm"
                                tone="xp"
                                ariaLabel={`${av.name} ${tierInfo.name} mastery progress`}
                              />
                            </>
                          ) : (
                            <div className="text-[10px] leading-tight text-[var(--mute)] line-clamp-2 min-h-[26px]">
                              {av.unlockRequirement}
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-3" data-testid="geometric-avatar-section">
                  {/* Style filter buttons */}
                  <div
                    className="flex flex-wrap gap-1.5"
                    role="group"
                    aria-label="Filter avatars by style"
                  >
                    {(['all', 'geometric', 'lattice', 'orbital', 'contour'] as const).map(
                      (style) => {
                        const active = avatarStyleFilter === style;
                        return (
                          <button
                            key={style}
                            type="button"
                            aria-pressed={active}
                            onClick={() => {
                              sound.play('tap');
                              setAvatarStyleFilter(style);
                            }}
                            className={`min-h-[44px] px-3 rounded-xl text-xs font-semibold border transition-colors ${
                              active
                                ? 'bg-[var(--accent-soft)] border-[var(--accent)] text-[var(--ink)]'
                                : 'bg-[var(--surface)] border-[var(--line)] text-[var(--mute)] hover:text-[var(--ink)]'
                            }`}
                          >
                            {style === 'all' ? 'All' : AVATAR_STYLE_LABELS[style]}
                          </button>
                        );
                      }
                    )}
                  </div>

                  {/* Geometric avatar grid */}
                  <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2.5">
                    {filteredAvatars.map((av) => {
                      const selected = profile.avatarId === av.id;
                      return (
                        <button
                          key={av.id}
                          type="button"
                          aria-pressed={selected}
                          aria-label={`Select ${av.name} avatar`}
                          onClick={() => handlePickAvatar(av.id)}
                          className={`min-h-[44px] rounded-2xl border p-2 flex flex-col items-center gap-1.5 transition-colors relative ${
                            selected
                              ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                              : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-strong)]'
                          }`}
                        >
                          <div className="relative">
                            <PlayerAvatar
                              avatarId={av.id}
                              frameId={selected ? profile.cosmetics.avatarFrame : 'classic'}
                              size="md"
                            />
                            {selected && (
                              <span
                                aria-hidden="true"
                                className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[var(--accent)] text-[var(--on-accent)] grid place-items-center"
                              >
                                <Check className="w-2.5 h-2.5" />
                              </span>
                            )}
                          </div>
                          <span className="text-[11px] font-semibold text-[var(--ink)] truncate max-w-full">
                            {av.name.split(' ')[0]}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </Card>

          {/* Avatar Frames, Themes, and Number Pads (shared customization components) */}
          {onUpdateCosmetics && (
            <div className="space-y-5">
              <Card as="section" className="p-4 sm:p-5 space-y-4">
                <SectionHeader
                  title="Avatar Frames"
                  subtitle="Cosmetic borders earned through progress"
                />
                <AvatarFramesPanel
                  profile={profile}
                  onEquipFrame={(avatarFrame) => onUpdateCosmetics({ avatarFrame })}
                  testIdPrefix="profile-frame-picker"
                />
              </Card>

              <Card as="section" className="p-4 sm:p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <IconTile tone="accent" size="sm">
                    <Palette className="w-4 h-4" />
                  </IconTile>
                  <div className="min-w-0">
                    <h2 className="font-display font-bold text-base text-[var(--ink)] leading-snug">
                      Themes
                    </h2>
                    <p className="text-xs text-[var(--mute)]">
                      Equip unlocked palettes or preview locked reward themes for 5 seconds
                    </p>
                  </div>
                </div>
                <ThemePicker
                  profile={profile}
                  onEquipTheme={(theme) => onUpdateCosmetics({ theme })}
                  testIdPrefix="profile-theme-picker"
                />
              </Card>

              <Card as="section" className="p-4 sm:p-5 space-y-4">
                <div className="flex items-center gap-2">
                  <IconTile tone="info" size="sm">
                    <Keyboard className="w-4 h-4" />
                  </IconTile>
                  <div className="min-w-0">
                    <h2 className="font-display font-bold text-base text-[var(--ink)] leading-snug">
                      Number Pad Studio
                    </h2>
                    <p className="text-xs text-[var(--mute)]">
                      Test any keypad style live before equipping
                    </p>
                  </div>
                </div>
                <NumberPadPicker
                  profile={profile}
                  onEquipPad={(padStyle) => onUpdateCosmetics({ padStyle })}
                  testIdPrefix="profile-pad-picker"
                />
              </Card>
            </div>
          )}

          {/* Player Snapshot */}
          <Card className="p-4 sm:p-5 space-y-3">
            <SectionHeader title="Snapshot" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-[var(--surface-alt)] border border-[var(--line)] p-3 space-y-0.5">
                <div className="text-[var(--mute)]">Most Practised</div>
                <div className="font-semibold text-[var(--ink)]">
                  {favoriteTopic ?? 'Start a lesson or practice run'}
                </div>
              </div>
              <div className="rounded-xl bg-[var(--surface-alt)] border border-[var(--line)] p-3 space-y-0.5">
                <div className="text-[var(--mute)]">Strongest Milestone</div>
                <div className="font-semibold text-[var(--ink)]">
                  {strongestAchievement
                    ? `${strongestAchievement.title} (+${strongestAchievement.xpReward} XP)`
                    : 'Keep practising to unlock your first badge'}
                </div>
              </div>
            </div>

            {closestLockedAchievement && (
              <div className="rounded-xl bg-[var(--surface-alt)] border border-[var(--line)] p-3 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[var(--ink)] truncate">
                    Next up: {closestLockedAchievement.def.title}
                  </span>
                  <span className="font-mono-num text-[var(--mute)] shrink-0">
                    {closestLockedAchievement.prog}/{closestLockedAchievement.def.target}
                  </span>
                </div>
                <ProgressBar
                  value={closestLockedAchievement.prog}
                  max={closestLockedAchievement.def.target}
                  size="sm"
                  tone="accent"
                  ariaLabel={`${closestLockedAchievement.def.title} progress`}
                />
              </div>
            )}

            <div className="flex items-center gap-2 text-xs text-[var(--mute)] pt-1">
              <HardDrive className="w-4 h-4 shrink-0" />
              <span>Saved locally on this device · Export backups anytime in Settings</span>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: BADGES / ACHIEVEMENTS */}
      {activeTab === 'achievements' && (
        <div className="space-y-4">
          <Card className="p-4 sm:p-5 space-y-3">
            <SectionHeader
              title="Milestone Badges"
              subtitle={`${unlockedCount} of ${ACHIEVEMENTS.length} unlocked`}
              action={
                <button
                  type="button"
                  onClick={onOpenBadges}
                  className="min-h-[44px] px-3 rounded-xl text-xs font-semibold text-[var(--accent)] hover:bg-[var(--surface-alt)] transition-colors"
                >
                  Weekly & Full View
                </button>
              }
            />
            <ProgressBar
              value={unlockedCount}
              max={ACHIEVEMENTS.length}
              size="md"
              tone="ok"
              ariaLabel="Milestone badges unlocked"
            />
            <SegmentedControl<'all' | 'unlocked' | 'locked'>
              value={achFilter}
              onChange={(v) => {
                sound.play('tap');
                setAchFilter(v);
              }}
              ariaLabel="Filter badges"
              options={[
                { value: 'all', label: `All (${ACHIEVEMENTS.length})` },
                { value: 'unlocked', label: `Earned (${unlockedCount})` },
                {
                  value: 'locked',
                  label: `Locked (${ACHIEVEMENTS.length - unlockedCount})`,
                },
              ]}
            />
          </Card>

          {visibleAchievements.length === 0 ? (
            <EmptyState
              icon={<Award className="w-6 h-6" />}
              title={
                achFilter === 'unlocked'
                  ? 'No badges unlocked yet'
                  : 'All badges earned'
              }
              description={
                achFilter === 'unlocked'
                  ? 'Complete a lesson, practice session, or Daily 5 to earn your first milestone badge.'
                  : 'You have unlocked every milestone badge currently available.'
              }
            />
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {visibleAchievements.map((ach) => {
                const earnedTs = profile.unlockedAchievements[ach.id];
                const unlocked = Boolean(earnedTs);
                const prog = getAchievementProgress(ach, profile);

                return (
                  <Card
                    key={ach.id}
                    variant={unlocked ? 'default' : 'subtle'}
                    className="p-4 flex items-start gap-3"
                  >
                    <IconTile tone={unlocked ? 'ok' : 'neutral'} size="md">
                      {unlocked ? (
                        <ShieldCheck className="w-5 h-5" />
                      ) : (
                        <Lock className="w-4 h-4" />
                      )}
                    </IconTile>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-display font-bold text-sm text-[var(--ink)] leading-snug">
                          {ach.title}
                        </div>
                        <span className="text-[11px] font-mono-num font-semibold text-[var(--accent)] shrink-0">
                          +{ach.xpReward} XP
                        </span>
                      </div>
                      <p className="text-xs text-[var(--mute)] leading-snug">
                        {ach.description}
                      </p>
                      {unlocked ? (
                        <div className="text-[11px] font-semibold text-[var(--ok)]">
                          Earned {formatEpochDate(earnedTs)}
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <ProgressBar
                            value={prog}
                            max={ach.target}
                            size="sm"
                            tone="accent"
                            ariaLabel={`${ach.title} progress`}
                          />
                          <div className="text-[11px] font-mono-num text-[var(--mute)]">
                            {prog} / {ach.target}
                          </div>
                        </div>
                      )}
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: RECORDS */}
      {activeTab === 'records' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <StatTile
              label="Best 60s Race"
              value={bestRaceOverall ? String(bestRaceOverall.bestScore) : '—'}
              sublabel={
                bestRaceOverall
                  ? `${OP_NAMES[bestRaceOverall.operation]} · ${DIFFICULTY_LABELS[bestRaceOverall.difficulty]}`
                  : 'Complete a Race'
              }
              tone="carry"
            />
            <StatTile
              label="Fastest Solve"
              value={fastestOverall ? `${fastestOverall.timeSec.toFixed(1)}s` : '—'}
              sublabel={
                fastestOverall
                  ? `${OP_NAMES[fastestOverall.operation]} · ${DIFFICULTY_LABELS[fastestOverall.difficulty]}`
                  : 'No timed solve yet'
              }
              tone="info"
            />
            <StatTile
              label="Best Session Acc."
              value={bestSessionAccuracy !== null ? `${bestSessionAccuracy}%` : '—'}
              sublabel="From recent completed sets"
              tone="ok"
            />
            <StatTile
              label="Longest Daily"
              value={`${longestDailyStreak}d`}
              sublabel={`Best answer run: ${profile.bestStreak}`}
              tone="accent"
            />
          </div>

          <Card className="p-4 sm:p-5 space-y-4">
            <SectionHeader
              title="By Operation & Difficulty"
              subtitle={OP_NAMES[recordsOp]}
            />
            <SegmentedControl<PlayableOperation>
              value={recordsOp}
              onChange={(op) => {
                sound.play('tap');
                setRecordsOp(op);
              }}
              ariaLabel="Select operation for records"
              options={ALL_OPS.map((op) => ({
                value: op,
                label: OP_SHORT[op],
              }))}
            />

            <div className="space-y-2.5">
              {([0, 1, 2] as Difficulty[]).map((diff) => {
                const st = profile.operationDifficultyStats[recordsOp][diff];
                const acc =
                  st.attempted > 0
                    ? Math.round((st.correct / st.attempted) * 100)
                    : 0;
                return (
                  <div
                    key={diff}
                    className="rounded-xl bg-[var(--surface-alt)] border border-[var(--line)] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-display font-bold text-sm text-[var(--ink)]">
                        {DIFFICULTY_LABELS[diff]}
                      </span>
                      <span className="font-mono-num text-[var(--mute)]">
                        {st.correct}/{st.attempted} solved
                        {st.attempted > 0 ? ` · ${acc}%` : ''}
                      </span>
                    </div>
                    <ProgressBar
                      value={st.attempted > 0 ? acc : 0}
                      max={100}
                      size="sm"
                      tone={acc >= 80 ? 'ok' : acc >= 50 ? 'carry' : 'accent'}
                      ariaLabel={`${DIFFICULTY_LABELS[diff]} accuracy`}
                    />
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--mute)]">
                      <span>
                        Race best:{' '}
                        <strong className="font-mono-num text-[var(--ink)]">
                          {st.bestRace ? st.bestRace.bestScore : '—'}
                        </strong>
                      </span>
                      <span>
                        Fastest:{' '}
                        <strong className="font-mono-num text-[var(--ink)]">
                          {st.fastestTimeSec !== null
                            ? `${st.fastestTimeSec.toFixed(1)}s`
                            : '—'}
                        </strong>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </div>
      )}

      {/* TAB 4: ACTIVITY */}
      {activeTab === 'activity' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <StatTile
              label="Active Days"
              value={activityTotals.activeDays.toLocaleString()}
              sublabel="Meaningful practice days"
              tone="ok"
            />
            <StatTile
              label="Time Practised"
              value={formatDurationShort(activityTotals.totalDurationSec)}
              sublabel="Total logged focus time"
              tone="info"
            />
          </div>

          <Card className="p-4 sm:p-5 space-y-4">
            <SectionHeader
              title="Practice Calendar"
              subtitle="Tap any day to inspect activity"
            />
            <ActivityCalendar
              dailyActivity={profile.dailyActivity}
              dailyCompletions={profile.dailyCompletions}
              todayKey={todayKey}
              selectedDate={selectedDate}
              onSelectDate={setSelectedDate}
            />
            <div className="rounded-xl bg-[var(--surface-alt)] border border-[var(--line)] p-3.5 space-y-1">
              <div className="font-display font-bold text-sm text-[var(--ink)]">
                {formatFriendlyDate(selectedDate)}
              </div>
              {selectedDayActivity || selectedDayDaily ? (
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[var(--mute)]">
                  <span>
                    Solved:{' '}
                    <strong className="font-mono-num text-[var(--ink)]">
                      {selectedDayActivity?.correct ?? 0}/
                      {selectedDayActivity?.attempted ?? 0}
                    </strong>
                  </span>
                  <span>
                    XP:{' '}
                    <strong className="font-mono-num text-[var(--ink)]">
                      +{selectedDayActivity?.xpEarned ?? 0}
                    </strong>
                  </span>
                  <span>
                    Time:{' '}
                    <strong className="font-mono-num text-[var(--ink)]">
                      {formatDurationShort(selectedDayActivity?.durationSec ?? 0)}
                    </strong>
                  </span>
                  {selectedDayDaily && (
                    <span className="font-semibold text-[var(--ok)]">
                      Daily Challenge completed
                    </span>
                  )}
                </div>
              ) : (
                <p className="text-xs text-[var(--mute)]">
                  No practice recorded on this date.
                </p>
              )}
            </div>
          </Card>
        </div>
      )}
    </div>
  );
};

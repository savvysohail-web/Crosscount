import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileJson,
  HardDrive,
  Loader2,
  Lock,
  Minus,
  Music,
  Plus,
  RefreshCw,
  RotateCcw,
  Sliders,
  Smartphone,
  Target,
  Upload,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AudioSettings,
  AvatarFrameId,
  CosmeticSettings,
  LearningGoals,
  PadStyleId,
  PlayerProfile,
  ThemeId,
} from '../types/game';
import {
  BackupExportBundle,
  copyBackupToClipboard,
  downloadBackupFile,
  exportBackupFromProfile,
  exportBackupFromStorage,
} from '../utils/backup';
import {
  BackupPreview,
  parseAndValidateBackupJson,
  readBackupFileText,
  restoreBackupFromJson,
  validateBackupFileSelection,
} from '../utils/backupRestore';
import {
  AVATAR_FRAMES,
  getAvatarFrameById,
  getLevelInfo,
} from '../utils/progression';
import {
  applyPWAUpdate,
  getPWAState,
  promptPWAInstall,
  subscribePWAState,
} from '../utils/pwa';
import { sound } from '../utils/sound';
import {
  GOAL_LIMITS,
  MAX_DISPLAY_NAME_LENGTH,
  normalizeDisplayName,
  stepGoalValue,
} from '../utils/storage';
import { PlayerAvatar } from './PlayerAvatar';
import {
  AvatarFramesPanel,
  NumberPadPicker,
  ThemePicker,
} from './customization';

interface PendingRestore {
  fileName: string;
  rawJson: string;
  preview: BackupPreview;
  warnings: string[];
}

function formatBackupTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

interface SettingsScreenProps {
  profile: PlayerProfile;
  onUpdateAudio: (patch: Partial<AudioSettings>) => void;
  onUpdateCosmetics: (patch: Partial<CosmeticSettings>) => void;
  onUpdateDisplayName: (name: string) => void;
  onUpdateGoals: (patch: Partial<LearningGoals>) => void;
  onOpenProfile: () => void;
  onResetProgress: () => void;
  onFlushPendingProfile?: (pendingDisplayName?: string) => PlayerProfile | null;
  onApplyRestoredProfile?: (profile: PlayerProfile) => void;
}

export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  profile,
  onUpdateAudio,
  onUpdateCosmetics,
  onUpdateDisplayName,
  onUpdateGoals,
  onOpenProfile,
  onResetProgress,
  onFlushPendingProfile,
  onApplyRestoredProfile,
}) => {
  const pwa = useSyncExternalStore(subscribePWAState, getPWAState, getPWAState);
  const [confirmReset, setConfirmReset] = useState(false);
  const [nameDraft, setNameDraft] = useState(profile.displayName);
  const [previewFrameId, setPreviewFrameId] = useState<AvatarFrameId>(
    profile.cosmetics.avatarFrame
  );
  const [pinnedPreviewFrameId, setPinnedPreviewFrameId] = useState<AvatarFrameId | null>(null);
  const [backupFeedback, setBackupFeedback] = useState<{
    tone: 'ok' | 'error';
    message: string;
    details?: string[];
  } | null>(null);
  const [restorePhase, setRestorePhase] = useState<'idle' | 'reading' | 'restoring'>('idle');
  const [pendingRestore, setPendingRestore] = useState<PendingRestore | null>(null);
  const [confirmRestoreOpen, setConfirmRestoreOpen] = useState(false);
  const backupFeedbackTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const restoreBusyRef = useRef(false);
  const readSeqRef = useRef(0);
  const isMountedRef = useRef(true);
  const nameDraftRef = useRef(profile.displayName);
  const savedNameRef = useRef(profile.displayName);
  const onUpdateDisplayNameRef = useRef(onUpdateDisplayName);

  useEffect(() => {
    onUpdateDisplayNameRef.current = onUpdateDisplayName;
  }, [onUpdateDisplayName]);

  useEffect(() => {
    savedNameRef.current = profile.displayName;
    nameDraftRef.current = profile.displayName;
    setNameDraft(profile.displayName);
  }, [profile.displayName]);

  useEffect(() => {
    setPreviewFrameId(profile.cosmetics.avatarFrame);
    setPinnedPreviewFrameId(null);
  }, [profile.cosmetics.avatarFrame]);

  const levelInfo = getLevelInfo(profile.xp);
  const equippedFrameId = profile.cosmetics.avatarFrame;
  const unlockedFramesCount = AVATAR_FRAMES.filter((f) => f.isUnlocked(profile)).length;
  const previewFrame = getAvatarFrameById(previewFrameId);
  const previewUnlocked = previewFrame.isUnlocked(profile);
  const previewEquipped = equippedFrameId === previewFrame.id;
  const previewProgress = previewFrame.getProgress(profile);

  const commitDisplayName = useCallback(() => {
    const cleaned = normalizeDisplayName(nameDraftRef.current);
    const resolved = cleaned.length > 0 ? cleaned : 'Guest';
    nameDraftRef.current = resolved;
    setNameDraft(resolved);
    if (resolved !== savedNameRef.current) {
      savedNameRef.current = resolved;
      onUpdateDisplayNameRef.current(resolved);
    }
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      readSeqRef.current += 1;
      if (backupFeedbackTimerRef.current !== null) {
        window.clearTimeout(backupFeedbackTimerRef.current);
      }
      const cleaned = normalizeDisplayName(nameDraftRef.current);
      const resolved = cleaned.length > 0 ? cleaned : 'Guest';
      if (resolved !== savedNameRef.current) {
        onUpdateDisplayNameRef.current(resolved);
      }
    };
  }, []);

  useEffect(() => {
    if (!confirmRestoreOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !restoreBusyRef.current) {
        setConfirmRestoreOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [confirmRestoreOpen]);

  const clearBackupFeedback = useCallback(() => {
    if (backupFeedbackTimerRef.current !== null) {
      window.clearTimeout(backupFeedbackTimerRef.current);
      backupFeedbackTimerRef.current = null;
    }
    setBackupFeedback(null);
  }, []);

  const showBackupFeedback = useCallback(
    (tone: 'ok' | 'error', message: string, details?: string[]) => {
      if (!isMountedRef.current) return;
      if (backupFeedbackTimerRef.current !== null) {
        window.clearTimeout(backupFeedbackTimerRef.current);
        backupFeedbackTimerRef.current = null;
      }
      setBackupFeedback({ tone, message, details });
      if (tone === 'ok') {
        backupFeedbackTimerRef.current = window.setTimeout(() => {
          backupFeedbackTimerRef.current = null;
          if (isMountedRef.current) {
            setBackupFeedback(null);
          }
        }, 6000);
      }
    },
    []
  );

  const flushCurrentPendingProfile = useCallback((): PlayerProfile | null => {
    const cleaned = normalizeDisplayName(nameDraftRef.current);
    const resolved = cleaned.length > 0 ? cleaned : 'Guest';
    const hasPendingName =
      resolved !== savedNameRef.current || resolved !== profile.displayName;

    if (resolved !== savedNameRef.current) {
      commitDisplayName();
    }

    return onFlushPendingProfile?.(hasPendingName ? resolved : undefined) ?? null;
  }, [commitDisplayName, onFlushPendingProfile, profile.displayName]);

  const prepareBackupBundle = useCallback((): BackupExportBundle => {
    const flushed = flushCurrentPendingProfile();
    if (flushed) {
      return exportBackupFromProfile(flushed);
    }
    return exportBackupFromStorage(profile);
  }, [flushCurrentPendingProfile, profile]);

  const handleDownloadBackup = useCallback(() => {
    if (restoreBusyRef.current) return;
    sound.play('tap');
    try {
      const { json, filename } = prepareBackupBundle();
      const result = downloadBackupFile(json, filename);
      if (result.ok) {
        showBackupFeedback('ok', `Downloaded ${filename}.`);
      } else {
        showBackupFeedback('error', result.error);
      }
    } catch {
      showBackupFeedback(
        'error',
        'Could not prepare the backup file. Please try again.'
      );
    }
  }, [prepareBackupBundle, showBackupFeedback]);

  const handleCopyBackup = useCallback(() => {
    if (restoreBusyRef.current) return;
    sound.play('tap');
    let json: string;
    try {
      // Build synchronously so navigator.clipboard.writeText runs inside the user gesture.
      json = prepareBackupBundle().json;
    } catch {
      showBackupFeedback(
        'error',
        'Could not prepare the backup data. Please try again.'
      );
      return;
    }

    void copyBackupToClipboard(json).then((result) => {
      if (result.ok) {
        showBackupFeedback('ok', 'Backup copied to clipboard.');
      } else {
        showBackupFeedback('error', result.error);
      }
    });
  }, [prepareBackupBundle, showBackupFeedback]);

  const handleTriggerRestorePicker = useCallback(() => {
    if (restoreBusyRef.current) return;
    sound.play('tap');
    clearBackupFeedback();
    fileInputRef.current?.click();
  }, [clearBackupFeedback]);

  const handleCancelRestore = useCallback(() => {
    if (restorePhase === 'restoring') return;
    sound.play('tap');
    readSeqRef.current += 1;
    restoreBusyRef.current = false;
    setRestorePhase('idle');
    setConfirmRestoreOpen(false);
    setPendingRestore(null);
    clearBackupFeedback();
  }, [clearBackupFeedback, restorePhase]);

  const handleBackupFileChange = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const input = e.currentTarget;
      const file = input.files?.[0];
      // Allow selecting the same file again after cancel or error.
      input.value = '';
      if (!file || restoreBusyRef.current) return;

      clearBackupFeedback();
      setConfirmRestoreOpen(false);
      setPendingRestore(null);

      const fileCheck = validateBackupFileSelection(file);
      if (!fileCheck.ok) {
        showBackupFeedback('error', fileCheck.error);
        return;
      }

      const seq = ++readSeqRef.current;
      restoreBusyRef.current = true;
      setRestorePhase('reading');

      try {
        const rawJson = await readBackupFileText(file);
        if (!isMountedRef.current || seq !== readSeqRef.current) return;

        const validation = parseAndValidateBackupJson(rawJson);
        if (!validation.ok) {
          const [primary, ...rest] = validation.errors;
          showBackupFeedback(
            'error',
            primary ?? 'The selected backup file is invalid.',
            rest.length > 0 ? rest.slice(0, 3) : undefined
          );
          return;
        }

        setPendingRestore({
          fileName: file.name,
          rawJson,
          preview: validation.preview,
          warnings: validation.warnings,
        });
      } catch {
        if (!isMountedRef.current || seq !== readSeqRef.current) return;
        showBackupFeedback(
          'error',
          'Could not read the selected backup file. Please try again.'
        );
      } finally {
        if (isMountedRef.current && seq === readSeqRef.current) {
          restoreBusyRef.current = false;
          setRestorePhase('idle');
        }
      }
    },
    [clearBackupFeedback, showBackupFeedback]
  );

  const handleConfirmRestore = useCallback(() => {
    if (!pendingRestore || restoreBusyRef.current) return;
    restoreBusyRef.current = true;
    setRestorePhase('restoring');
    sound.play('tap');

    const { rawJson, fileName } = pendingRestore;
    const result = restoreBackupFromJson(rawJson, {
      flushPendingChanges: () => {
        flushCurrentPendingProfile();
      },
    });

    restoreBusyRef.current = false;
    setRestorePhase('idle');
    setConfirmRestoreOpen(false);

    if (!result.ok) {
      const details =
        result.errors && result.errors.length > 1
          ? result.errors.slice(1, 4)
          : undefined;
      showBackupFeedback('error', result.error, details);
      return;
    }

    // Only update in-memory UI state after write + read-back verification succeeded.
    savedNameRef.current = result.profile.displayName;
    nameDraftRef.current = result.profile.displayName;
    setNameDraft(result.profile.displayName);
    setConfirmReset(false);
    setPendingRestore(null);
    onApplyRestoredProfile?.(result.profile);
    showBackupFeedback(
      'ok',
      `Progress restored from ${fileName}.`,
      result.warnings.length > 0 ? result.warnings.slice(0, 2) : undefined
    );
  }, [
    flushCurrentPendingProfile,
    onApplyRestoredProfile,
    pendingRestore,
    showBackupFeedback,
  ]);

  return (
    <div className="space-y-6 pb-4">
      <div>
        <h1 className="font-display text-2xl font-bold text-[var(--ink)]">
          Settings & Appearance
        </h1>
        <p className="text-sm text-[var(--mute)] mt-0.5">
          Audio levels, avatar frames, unlockable themes, number pad styles, and accessibility.
        </p>
      </div>

      {/* Profile & Learning Goals */}
      <section className="cc-card rounded-2xl p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <User className="w-4 h-4 text-[var(--mute)]" />
              <h2 className="font-display font-bold text-base text-[var(--ink)]">
                Player Profile
              </h2>
            </div>
            <button
              type="button"
              onClick={onOpenProfile}
              className="min-h-[44px] px-1 inline-flex items-center text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Change avatar →
            </button>
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onOpenProfile}
              aria-label="Open player profile"
              className="rounded-2xl shrink-0"
            >
              <PlayerAvatar
                avatarId={profile.avatarId}
                frameId={profile.cosmetics.avatarFrame}
                size="md"
              />
            </button>
            <input
              type="text"
              maxLength={MAX_DISPLAY_NAME_LENGTH}
              value={nameDraft}
              placeholder="Guest"
              aria-label="Player display name"
              onChange={(e) => {
                const v = e.target.value;
                nameDraftRef.current = v;
                setNameDraft(v);
              }}
              onBlur={commitDisplayName}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  commitDisplayName();
                  e.currentTarget.blur();
                }
              }}
              className="flex-1 min-w-0 h-11 px-3 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] text-sm font-medium text-[var(--ink)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
          <p className="text-xs text-[var(--mute)]">
            Displayed on your home dashboard and profile header.
          </p>
        </div>

        <div className="lg:col-span-7 space-y-3 lg:border-l lg:border-[var(--line)] lg:pl-5">
          <div className="flex items-center gap-2">
            <Target className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display font-bold text-base text-[var(--ink)]">
              Daily &amp; Weekly Learning Goals
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-alt)]/60 p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-[var(--ink)]">
                  Daily Sums
                </div>
                <div className="text-[11px] text-[var(--mute)]">
                  {GOAL_LIMITS.dailyQuestions.min}–{GOAL_LIMITS.dailyQuestions.max}
                </div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Decrease daily question goal"
                  disabled={profile.goals.dailyQuestionTarget <= GOAL_LIMITS.dailyQuestions.min}
                  onClick={() =>
                    onUpdateGoals({
                      dailyQuestionTarget: stepGoalValue(
                        profile.goals.dailyQuestionTarget,
                        -1,
                        GOAL_LIMITS.dailyQuestions.min,
                        GOAL_LIMITS.dailyQuestions.max,
                        GOAL_LIMITS.dailyQuestions.step
                      ),
                    })
                  }
                  className="w-11 h-11 rounded-lg border border-[var(--line)] bg-[var(--surface)] grid place-items-center disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 text-center font-num text-sm font-bold text-[var(--ink)]">
                  {profile.goals.dailyQuestionTarget}
                </span>
                <button
                  type="button"
                  aria-label="Increase daily question goal"
                  disabled={profile.goals.dailyQuestionTarget >= GOAL_LIMITS.dailyQuestions.max}
                  onClick={() =>
                    onUpdateGoals({
                      dailyQuestionTarget: stepGoalValue(
                        profile.goals.dailyQuestionTarget,
                        1,
                        GOAL_LIMITS.dailyQuestions.min,
                        GOAL_LIMITS.dailyQuestions.max,
                        GOAL_LIMITS.dailyQuestions.step
                      ),
                    })
                  }
                  className="w-11 h-11 rounded-lg border border-[var(--line)] bg-[var(--surface)] grid place-items-center disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-alt)]/60 p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-[var(--ink)]">
                  Daily Time
                </div>
                <div className="text-[11px] text-[var(--mute)]">Minutes</div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Decrease daily minutes goal"
                  disabled={profile.goals.dailyMinutesTarget <= GOAL_LIMITS.dailyMinutes.min}
                  onClick={() =>
                    onUpdateGoals({
                      dailyMinutesTarget: stepGoalValue(
                        profile.goals.dailyMinutesTarget,
                        -1,
                        GOAL_LIMITS.dailyMinutes.min,
                        GOAL_LIMITS.dailyMinutes.max,
                        GOAL_LIMITS.dailyMinutes.step
                      ),
                    })
                  }
                  className="w-11 h-11 rounded-lg border border-[var(--line)] bg-[var(--surface)] grid place-items-center disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 text-center font-num text-sm font-bold text-[var(--ink)]">
                  {profile.goals.dailyMinutesTarget}
                </span>
                <button
                  type="button"
                  aria-label="Increase daily minutes goal"
                  disabled={profile.goals.dailyMinutesTarget >= GOAL_LIMITS.dailyMinutes.max}
                  onClick={() =>
                    onUpdateGoals({
                      dailyMinutesTarget: stepGoalValue(
                        profile.goals.dailyMinutesTarget,
                        1,
                        GOAL_LIMITS.dailyMinutes.min,
                        GOAL_LIMITS.dailyMinutes.max,
                        GOAL_LIMITS.dailyMinutes.step
                      ),
                    })
                  }
                  className="w-11 h-11 rounded-lg border border-[var(--line)] bg-[var(--surface)] grid place-items-center disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--line)] bg-[var(--surface-alt)]/60 p-3 flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-semibold text-[var(--ink)]">
                  Weekly Sums
                </div>
                <div className="text-[11px] text-[var(--mute)]">Mon–Sun</div>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  aria-label="Decrease weekly question goal"
                  disabled={profile.goals.weeklyQuestionTarget <= GOAL_LIMITS.weeklyQuestions.min}
                  onClick={() =>
                    onUpdateGoals({
                      weeklyQuestionTarget: stepGoalValue(
                        profile.goals.weeklyQuestionTarget,
                        -1,
                        GOAL_LIMITS.weeklyQuestions.min,
                        GOAL_LIMITS.weeklyQuestions.max,
                        GOAL_LIMITS.weeklyQuestions.step
                      ),
                    })
                  }
                  className="w-11 h-11 rounded-lg border border-[var(--line)] bg-[var(--surface)] grid place-items-center disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-8 text-center font-num text-sm font-bold text-[var(--ink)]">
                  {profile.goals.weeklyQuestionTarget}
                </span>
                <button
                  type="button"
                  aria-label="Increase weekly question goal"
                  disabled={profile.goals.weeklyQuestionTarget >= GOAL_LIMITS.weeklyQuestions.max}
                  onClick={() =>
                    onUpdateGoals({
                      weeklyQuestionTarget: stepGoalValue(
                        profile.goals.weeklyQuestionTarget,
                        1,
                        GOAL_LIMITS.weeklyQuestions.min,
                        GOAL_LIMITS.weeklyQuestions.max,
                        GOAL_LIMITS.weeklyQuestions.step
                      ),
                    })
                  }
                  className="w-11 h-11 rounded-lg border border-[var(--line)] bg-[var(--surface)] grid place-items-center disabled:opacity-40 disabled:pointer-events-none"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Audio & Feedback */}
        <section className="lg:col-span-6 cc-card rounded-2xl p-5 space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-base text-[var(--ink)]">
              Audio & Feedback
            </h2>
            <button
              type="button"
              onClick={() => sound.play('streak')}
              className="min-h-[44px] px-1 inline-flex items-center text-xs font-semibold text-[var(--accent)] hover:underline"
            >
              Test Sound
            </button>
          </div>

          {/* Sound Effects Toggle & Volume */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                {profile.audio.sfxEnabled ? (
                  <Volume2 className="w-4 h-4 text-[var(--ink)]" />
                ) : (
                  <VolumeX className="w-4 h-4 text-[var(--mute)]" />
                )}
                <div>
                  <div className="text-sm font-semibold text-[var(--ink)]">
                    Sound Effects
                  </div>
                  <div className="text-xs text-[var(--mute)]">
                    Key taps, carries, streaks, and timers
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Toggle sound effects"
                aria-checked={profile.audio.sfxEnabled}
                onClick={() => {
                  const next = !profile.audio.sfxEnabled;
                  onUpdateAudio({ sfxEnabled: next });
                  if (next) setTimeout(() => sound.play('tap'), 20);
                }}
                className="w-12 h-11 shrink-0 inline-flex items-center justify-center rounded-full"
              >
                <span
                  className={`flex items-center w-12 h-7 rounded-full p-1 transition-colors ${
                    profile.audio.sfxEnabled
                      ? 'bg-[var(--ink)]'
                      : 'bg-[var(--line)]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-[var(--surface)] transition-transform ${
                      profile.audio.sfxEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            </div>

            <div className="flex items-center gap-3 pl-6">
              <label
                htmlFor="sfx-vol"
                className="text-xs text-[var(--mute)] w-16 shrink-0"
              >
                Volume
              </label>
              <input
                id="sfx-vol"
                type="range"
                min={0}
                max={100}
                disabled={!profile.audio.sfxEnabled}
                value={Math.round(profile.audio.sfxVolume * 100)}
                onChange={(e) =>
                  onUpdateAudio({ sfxVolume: Number(e.target.value) / 100 })
                }
                className="w-full h-9 cursor-pointer accent-[var(--accent)]"
              />
              <span className="font-mono-num text-xs text-[var(--ink)] w-9 text-right">
                {Math.round(profile.audio.sfxVolume * 100)}%
              </span>
            </div>
          </div>

          {/* Ambient Music Toggle & Volume */}
          <div className="space-y-2.5 pt-4 border-t border-[var(--line)]">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Music
                  className={`w-4 h-4 ${
                    profile.audio.musicEnabled
                      ? 'text-[var(--ink)]'
                      : 'text-[var(--mute)]'
                  }`}
                />
                <div>
                  <div className="text-sm font-semibold text-[var(--ink)]">
                    Focus Ambient Pad
                  </div>
                  <div className="text-xs text-[var(--mute)]">
                    Soft synthesized background chords
                  </div>
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Toggle focus ambient pad"
                aria-checked={profile.audio.musicEnabled}
                onClick={() =>
                  onUpdateAudio({ musicEnabled: !profile.audio.musicEnabled })
                }
                className="w-12 h-11 shrink-0 inline-flex items-center justify-center rounded-full"
              >
                <span
                  className={`flex items-center w-12 h-7 rounded-full p-1 transition-colors ${
                    profile.audio.musicEnabled
                      ? 'bg-[var(--ink)]'
                      : 'bg-[var(--line)]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-[var(--surface)] transition-transform ${
                      profile.audio.musicEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            </div>

            <div className="flex items-center gap-3 pl-6">
              <label
                htmlFor="music-vol"
                className="text-xs text-[var(--mute)] w-16 shrink-0"
              >
                Volume
              </label>
              <input
                id="music-vol"
                type="range"
                min={0}
                max={100}
                disabled={!profile.audio.musicEnabled}
                value={Math.round(profile.audio.musicVolume * 100)}
                onChange={(e) =>
                  onUpdateAudio({ musicVolume: Number(e.target.value) / 100 })
                }
                className="w-full h-9 cursor-pointer accent-[var(--accent)]"
              />
              <span className="font-mono-num text-xs text-[var(--ink)] w-9 text-right">
                {Math.round(profile.audio.musicVolume * 100)}%
              </span>
            </div>
          </div>

          {/* Haptics & Reduced Motion */}
          <div className="space-y-3 pt-4 border-t border-[var(--line)]">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-[var(--ink)]">
                  Vibration Feedback
                </div>
                <div className="text-xs text-[var(--mute)]">
                  Subtle haptic pulse on supported mobile browsers
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Toggle vibration feedback"
                aria-checked={profile.audio.hapticsEnabled}
                onClick={() =>
                  onUpdateAudio({ hapticsEnabled: !profile.audio.hapticsEnabled })
                }
                className="w-12 h-11 shrink-0 inline-flex items-center justify-center rounded-full"
              >
                <span
                  className={`flex items-center w-12 h-7 rounded-full p-1 transition-colors ${
                    profile.audio.hapticsEnabled
                      ? 'bg-[var(--ink)]'
                      : 'bg-[var(--line)]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-[var(--surface)] transition-transform ${
                      profile.audio.hapticsEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <div className="text-sm font-semibold text-[var(--ink)]">
                  Reduced Motion
                </div>
                <div className="text-xs text-[var(--mute)]">
                  Minimize pop, shake, and line animations
                </div>
              </div>
              <button
                type="button"
                role="switch"
                aria-label="Toggle reduced motion"
                aria-checked={profile.cosmetics.reducedMotion}
                onClick={() =>
                  onUpdateCosmetics({
                    reducedMotion: !profile.cosmetics.reducedMotion,
                  })
                }
                className="w-12 h-11 shrink-0 inline-flex items-center justify-center rounded-full"
              >
                <span
                  className={`flex items-center w-12 h-7 rounded-full p-1 transition-colors ${
                    profile.cosmetics.reducedMotion
                      ? 'bg-[var(--ink)]'
                      : 'bg-[var(--line)]'
                  }`}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-[var(--surface)] transition-transform ${
                      profile.cosmetics.reducedMotion
                        ? 'translate-x-5'
                        : 'translate-x-0'
                    }`}
                  />
                </span>
              </button>
            </div>
          </div>
        </section>

        {/* Themes & Number Pad Customization (shared components) */}
        <section className="lg:col-span-6 space-y-5">
          <div className="cc-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-[var(--mute)]" />
              <h2 className="font-display font-bold text-base text-[var(--ink)]">
                Color Themes
              </h2>
            </div>
            <ThemePicker
              profile={profile}
              onEquipTheme={(theme: ThemeId) => onUpdateCosmetics({ theme })}
              testIdPrefix="settings-theme-picker"
            />
          </div>

          <div className="cc-card rounded-2xl p-5 space-y-3">
            <h2 className="font-display font-bold text-base text-[var(--ink)]">
              Number Pad Style
            </h2>
            <NumberPadPicker
              profile={profile}
              onEquipPad={(padStyle: PadStyleId) => onUpdateCosmetics({ padStyle })}
              testIdPrefix="settings-pad-picker"
            />
          </div>
        </section>
      </div>

      {/* Avatar Frames */}
      <section
        aria-label="Avatar frames"
        className="cc-card rounded-2xl p-5 space-y-4"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-[var(--accent)]" aria-hidden="true" />
              <h2 className="font-display font-bold text-base text-[var(--ink)]">
                Avatar Frames
              </h2>
            </div>
            <p className="text-xs text-[var(--mute)]">
              Purely cosmetic borders unlocked through genuine progress.
            </p>
          </div>
          <span className="text-xs font-mono-num font-semibold text-[var(--mute)]">
            {unlockedFramesCount} of {AVATAR_FRAMES.length} unlocked
          </span>
        </div>

        {/* Live Preview */}
        <div
          data-testid="avatar-frame-preview"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 py-3.5 border-y border-[var(--line)]"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="sm:hidden block shrink-0">
              <PlayerAvatar
                avatarId={profile.avatarId}
                frameId={previewFrame.id}
                size="lg"
                level={levelInfo.level}
                label={`Preview of ${previewFrame.name} frame`}
              />
            </span>
            <span className="hidden sm:block shrink-0">
              <PlayerAvatar
                avatarId={profile.avatarId}
                frameId={previewFrame.id}
                size="xl"
                level={levelInfo.level}
                label={`Preview of ${previewFrame.name} frame`}
              />
            </span>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                <span className="font-display text-sm sm:text-base font-bold text-[var(--ink)]">
                  {previewFrame.name}
                </span>
                <span
                  className={`text-xs font-semibold ${
                    previewEquipped
                      ? 'text-[var(--ok)]'
                      : previewUnlocked
                      ? 'text-[var(--accent)]'
                      : 'text-[var(--mute)]'
                  }`}
                >
                  {previewEquipped
                    ? 'Equipped'
                    : previewUnlocked
                    ? 'Unlocked'
                    : 'Locked'}
                </span>
              </div>
              <p className="text-xs text-[var(--mute)] leading-snug">
                {previewFrame.description}
              </p>
              <p className="text-xs text-[var(--ink)]/85 leading-snug pt-0.5">
                {previewUnlocked
                  ? previewFrame.unlockRequirement === 'Unlocked by default'
                    ? 'Default frame available to everyone.'
                    : `Requirement met: ${previewFrame.unlockRequirement}.`
                  : `Unlock: ${previewFrame.unlockRequirement}${
                      previewProgress ? ` · ${previewProgress.label}` : ''
                    }`}
              </p>
            </div>
          </div>

          {previewUnlocked && !previewEquipped && (
            <button
              type="button"
              onClick={() => {
                sound.play('tap');
                setPinnedPreviewFrameId(null);
                onUpdateCosmetics({ avatarFrame: previewFrame.id });
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] hover:opacity-95 transition-opacity text-xs font-semibold shrink-0 self-start sm:self-center"
            >
              Equip {previewFrame.name}
            </button>
          )}
        </div>

        {/* Shared Frame Collection */}
        <AvatarFramesPanel
          profile={profile}
          onEquipFrame={(avatarFrame) => {
            setPinnedPreviewFrameId(null);
            setPreviewFrameId(avatarFrame);
            onUpdateCosmetics({ avatarFrame });
          }}
          testIdPrefix="settings-frame-picker"
        />
      </section>

      {/* Install App & Updates */}
      <section
        aria-label="Install app"
        className="cc-card rounded-2xl p-5 space-y-3"
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display font-bold text-base text-[var(--ink)]">
              Install App
            </h2>
          </div>
          {pwa.isInstalled ? (
            <p className="text-xs text-[var(--mute)] leading-relaxed">
              CrossCount is installed on this device.
            </p>
          ) : pwa.isInstallable ? (
            <p className="text-xs text-[var(--mute)] leading-relaxed">
              Install CrossCount on your home screen for quick launch.
            </p>
          ) : pwa.isIOS ? (
            <p className="text-xs text-[var(--mute)] leading-relaxed">
              To install on iPhone or iPad, tap Share in Safari and choose Add to Home Screen.
            </p>
          ) : (
            <p className="text-xs text-[var(--mute)] leading-relaxed">
              To install in Chrome or another supported browser, open the browser menu and select Install app or Add to Home screen.
            </p>
          )}
          <p
            className={`text-xs leading-relaxed flex items-center gap-1.5 ${
              pwa.offlineReady ? 'text-[var(--ok)]' : 'text-[var(--mute)]'
            }`}
          >
            {pwa.offlineReady && (
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            )}
            <span>
              {pwa.offlineReady
                ? 'Ready for offline use on this device.'
                : 'Offline caching is not confirmed yet.'}
            </span>
          </p>
        </div>

        {pwa.isInstallable && !pwa.isInstalled && (
          <div>
            <button
              type="button"
              onClick={() => {
                sound.play('tap');
                void promptPWAInstall();
              }}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] hover:opacity-95 transition-opacity text-xs font-semibold inline-flex items-center justify-center gap-2"
            >
              <Smartphone className="w-4 h-4 shrink-0" />
              <span>Install CrossCount</span>
            </button>
          </div>
        )}

        {pwa.needRefresh && (
          <div className="border-t border-[var(--line)] pt-3 space-y-2.5">
            <p className="text-xs text-[var(--mute)] leading-relaxed">
              A newer version of CrossCount is ready. Reload when you finish playing to update.
            </p>
            <button
              type="button"
              disabled={pwa.isUpdating}
              onClick={() => {
                sound.play('tap');
                void applyPWAUpdate();
              }}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-alt)] disabled:opacity-60 disabled:cursor-not-allowed transition-colors text-xs font-semibold inline-flex items-center justify-center gap-2"
            >
              <RefreshCw
                className={`w-4 h-4 shrink-0 ${pwa.isUpdating ? 'animate-spin' : ''}`}
              />
              <span>{pwa.isUpdating ? 'Updating…' : 'Reload to Update'}</span>
            </button>
            {pwa.updateError && (
              <p role="alert" className="text-xs text-[var(--bad)] leading-relaxed">
                {pwa.updateError}
              </p>
            )}
          </div>
        )}
      </section>

      {/* Backup Progress */}
      <section
        aria-label="Backup progress"
        className="cc-card rounded-2xl p-5 space-y-4"
      >
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="font-display font-bold text-base text-[var(--ink)]">
              Backup Progress
            </h2>
          </div>
          <p className="text-xs text-[var(--mute)] leading-relaxed">
            CrossCount currently stores your progress locally on this device.
            Export a backup to protect your progress if browser data is cleared
            or you change devices.
          </p>
          <p className="text-xs text-[var(--mute)] leading-relaxed">
            Store your backup somewhere safe. Exporting a backup does not
            automatically sync progress between devices.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row flex-wrap gap-2.5">
          <button
            type="button"
            disabled={restorePhase !== 'idle'}
            onClick={handleDownloadBackup}
            className="min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] hover:opacity-95 disabled:opacity-60 disabled:cursor-not-allowed transition-opacity text-xs font-semibold inline-flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4 shrink-0" />
            <span>Download Backup</span>
          </button>
          <button
            type="button"
            disabled={restorePhase !== 'idle'}
            onClick={handleCopyBackup}
            className="min-h-[44px] px-4 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-alt)] disabled:opacity-60 disabled:cursor-not-allowed transition-colors text-xs font-semibold inline-flex items-center justify-center gap-2"
          >
            <Copy className="w-4 h-4 shrink-0" />
            <span>Copy Backup</span>
          </button>
          <button
            type="button"
            disabled={restorePhase !== 'idle'}
            onClick={handleTriggerRestorePicker}
            className="min-h-[44px] px-4 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--surface-alt)] disabled:opacity-60 disabled:cursor-not-allowed transition-colors text-xs font-semibold inline-flex items-center justify-center gap-2"
          >
            <Upload className="w-4 h-4 shrink-0" />
            <span>Restore Backup</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json,text/json"
            aria-label="Select CrossCount backup JSON file"
            onChange={handleBackupFileChange}
            className="hidden"
          />
        </div>

        {restorePhase === 'reading' && (
          <div
            role="status"
            aria-live="polite"
            className="rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-center gap-2 border border-[var(--line)] bg-[var(--surface-alt)] text-[var(--ink)]"
          >
            <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
            <span>Checking backup file…</span>
          </div>
        )}

        {pendingRestore && (
          <div
            aria-label="Backup restore preview"
            className="rounded-xl border border-[var(--line-strong)] bg-[var(--surface-alt)]/55 p-4 space-y-3.5"
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <FileJson className="w-4 h-4 text-[var(--accent)] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <h3 className="font-display font-bold text-sm text-[var(--ink)]">
                  Backup Preview
                </h3>
                <p className="text-xs text-[var(--mute)] truncate">
                  {pendingRestore.fileName}
                </p>
                <p className="text-xs text-[var(--mute)]">
                  Created {formatBackupTimestamp(pendingRestore.preview.exportedAt)}
                </p>
              </div>
            </div>

            <div className="rounded-lg border border-[var(--carry)]/35 bg-[var(--carry-soft)] text-[var(--carry)] px-3 py-2 text-xs font-medium flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Restoring this backup will replace your current CrossCount
                progress on this device.
              </span>
            </div>

            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-lg bg-[var(--surface)] border border-[var(--line)] px-3 py-2 min-w-0">
                <dt className="text-[11px] text-[var(--mute)]">Player</dt>
                <dd className="text-xs font-semibold text-[var(--ink)] truncate mt-0.5">
                  {pendingRestore.preview.displayName}
                </dd>
              </div>
              <div className="rounded-lg bg-[var(--surface)] border border-[var(--line)] px-3 py-2">
                <dt className="text-[11px] text-[var(--mute)]">Level</dt>
                <dd className="text-xs font-semibold text-[var(--ink)] font-mono-num mt-0.5">
                  Level {pendingRestore.preview.level}
                </dd>
              </div>
              <div className="rounded-lg bg-[var(--surface)] border border-[var(--line)] px-3 py-2">
                <dt className="text-[11px] text-[var(--mute)]">XP</dt>
                <dd className="text-xs font-semibold text-[var(--ink)] font-mono-num mt-0.5">
                  {pendingRestore.preview.xp.toLocaleString()}
                </dd>
              </div>
              <div className="rounded-lg bg-[var(--surface)] border border-[var(--line)] px-3 py-2">
                <dt className="text-[11px] text-[var(--mute)]">Total Sessions</dt>
                <dd className="text-xs font-semibold text-[var(--ink)] font-mono-num mt-0.5">
                  {pendingRestore.preview.totalSessions.toLocaleString()}
                </dd>
              </div>
              <div className="rounded-lg bg-[var(--surface)] border border-[var(--line)] px-3 py-2">
                <dt className="text-[11px] text-[var(--mute)]">Daily Streak</dt>
                <dd className="text-xs font-semibold text-[var(--ink)] font-mono-num mt-0.5">
                  {pendingRestore.preview.currentDailyStreak}d
                </dd>
              </div>
              <div className="rounded-lg bg-[var(--surface)] border border-[var(--line)] px-3 py-2">
                <dt className="text-[11px] text-[var(--mute)]">Longest Streak</dt>
                <dd className="text-xs font-semibold text-[var(--ink)] font-mono-num mt-0.5">
                  {pendingRestore.preview.longestDailyStreak}d
                </dd>
              </div>
              <div className="rounded-lg bg-[var(--surface)] border border-[var(--line)] px-3 py-2">
                <dt className="text-[11px] text-[var(--mute)]">Achievements</dt>
                <dd className="text-xs font-semibold text-[var(--ink)] font-mono-num mt-0.5">
                  {pendingRestore.preview.unlockedAchievementsCount}
                </dd>
              </div>
              <div className="rounded-lg bg-[var(--surface)] border border-[var(--line)] px-3 py-2">
                <dt className="text-[11px] text-[var(--mute)]">Mistakes</dt>
                <dd className="text-xs font-semibold text-[var(--ink)] font-mono-num mt-0.5">
                  {pendingRestore.preview.mistakeRecordsCount}
                </dd>
              </div>
            </dl>

            {pendingRestore.warnings.length > 0 && (
              <div className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2.5 space-y-1">
                <p className="text-[11px] font-semibold text-[var(--ink)]">
                  Notes
                </p>
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-[var(--mute)] leading-relaxed">
                  {pendingRestore.warnings.map((warning) => (
                    <li key={warning}>{warning}</li>
                  ))}
                </ul>
              </div>
            )}

            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2">
              <button
                type="button"
                disabled={restorePhase === 'restoring'}
                onClick={handleCancelRestore}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-alt)] disabled:opacity-60 transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={restorePhase === 'restoring'}
                onClick={() => {
                  sound.play('tap');
                  setConfirmRestoreOpen(true);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[var(--bad)] text-white text-xs font-semibold hover:opacity-95 disabled:opacity-60 transition-opacity"
              >
                Restore This Backup
              </button>
            </div>
          </div>
        )}

        {backupFeedback && (
          <div
            role={backupFeedback.tone === 'error' ? 'alert' : 'status'}
            aria-live="polite"
            className={`rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-start gap-2 border ${
              backupFeedback.tone === 'error'
                ? 'bg-[var(--bad-soft)] text-[var(--bad)] border-[var(--bad)]/25'
                : 'bg-[var(--ok-soft)] text-[var(--ok)] border-[var(--ok)]/25'
            }`}
          >
            {backupFeedback.tone === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 min-w-0">
              <p>{backupFeedback.message}</p>
              {backupFeedback.details && backupFeedback.details.length > 0 && (
                <ul className="list-disc pl-4 space-y-0.5 text-[11px] font-normal opacity-90">
                  {backupFeedback.details.map((detail) => (
                    <li key={detail}>{detail}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Data Reset */}
      <section className="cc-card rounded-2xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display font-bold text-sm text-[var(--ink)]">
            Local Save Data
          </h2>
          <p className="text-xs text-[var(--mute)]">
            All scores, achievements, and preferences are stored offline on this device.
          </p>
        </div>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="min-h-[44px] px-3.5 rounded-xl border border-[var(--line)] text-xs font-semibold text-[var(--bad)] hover:bg-[var(--bad-soft)] transition-colors inline-flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset Progress</span>
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="min-h-[44px] px-3 rounded-xl bg-[var(--surface-alt)] text-xs font-semibold text-[var(--ink)]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                setConfirmReset(false);
                onResetProgress();
              }}
              className="min-h-[44px] px-3.5 rounded-xl bg-[var(--bad)] text-white text-xs font-semibold"
            >
              Confirm Reset
            </button>
          </div>
        )}
      </section>
      {/* Explicit Restore Confirmation Dialog */}
      {confirmRestoreOpen && pendingRestore && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="restore-confirm-title"
          aria-describedby="restore-confirm-desc"
          onClick={(e) => {
            if (e.target === e.currentTarget && restorePhase !== 'restoring') {
              setConfirmRestoreOpen(false);
            }
          }}
        >
          <div className="w-full max-w-[380px] rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-6 shadow-xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[var(--bad-soft)] text-[var(--bad)] flex items-center justify-center">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2
                id="restore-confirm-title"
                className="font-display text-lg font-bold text-[var(--ink)]"
              >
                Confirm Restore
              </h2>
              <p
                id="restore-confirm-desc"
                className="text-sm text-[var(--mute)] leading-relaxed"
              >
                Are you sure? Your current progress will be replaced by the
                selected backup.
              </p>
            </div>
            <div className="rounded-xl bg-[var(--surface-alt)] px-3 py-2.5 text-xs text-[var(--ink)] space-y-0.5">
              <p className="font-semibold truncate">
                {pendingRestore.preview.displayName} · Level{' '}
                {pendingRestore.preview.level} ·{' '}
                {pendingRestore.preview.xp.toLocaleString()} XP
              </p>
              <p className="text-[var(--mute)]">
                Created {formatBackupTimestamp(pendingRestore.preview.exportedAt)}
              </p>
            </div>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={restorePhase === 'restoring'}
                onClick={() => {
                  sound.play('tap');
                  setConfirmRestoreOpen(false);
                }}
                className="min-h-[44px] px-4 rounded-xl bg-[var(--surface-alt)] text-xs font-semibold text-[var(--ink)] hover:opacity-90 disabled:opacity-60 transition-opacity"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={restorePhase === 'restoring'}
                onClick={handleConfirmRestore}
                className="min-h-[44px] px-4 rounded-xl bg-[var(--bad)] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 disabled:opacity-60 transition-opacity"
              >
                {restorePhase === 'restoring' ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    <span>Restoring…</span>
                  </>
                ) : (
                  <span>Restore Progress</span>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  HelpCircle,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {
  LEARNING_CATEGORIES,
  getTechniqueById,
  getTechniquesByCategory,
} from '../data/techniques';
import {
  MistakeRecord,
  PlayerProfile,
  TopicId,
} from '../types/game';
import {
  MASTERED_CONSECUTIVE_REQUIRED,
  computeRevisionDashboardSummary,
  getMistakeExplanation,
  isMistakeDue,
} from '../utils/mistakes';
import {
  applyDecimalInput,
  formatPercentageNumber,
  parseExactHundredths,
} from '../utils/math';
import { addDaysToKey, getTodayKey } from '../utils/progression';
import { sound } from '../utils/sound';
import { CompactNumericPad } from './NumberPad';
import {
  Card,
  EmptyState,
  IconTile,
  ProgressBar,
  SectionHeader,
  SegmentedControl,
  StatTile,
  UiTone,
} from './ui';

export interface RevisionScope {
  kind: 'due' | 'all' | 'category' | 'technique' | 'single';
  category?: TopicId;
  techniqueId?: string;
  mistakeId?: string;
  label?: string;
  launchId?: number;
}

export interface RevisionAttemptPayload {
  mistakeId: string;
  correct: boolean;
  submittedAnswer: string;
  timeSec: number;
}

export interface RevisionAttemptResult {
  xpAwarded: number;
  newlyMastered: boolean;
  updatedRecord: MistakeRecord | null;
}

interface MistakeNotebookScreenProps {
  profile: PlayerProfile;
  initialScope?: RevisionScope | null;
  onConsumeInitialScope?: () => void;
  onRecordRevisionAttempt: (payload: RevisionAttemptPayload) => RevisionAttemptResult;
  onFinishRevisionSession: (payload: { attempted: number; correct: number }) => void;
  onOpenTechniqueLesson?: (techniqueId: string) => void;
  onOpenLibrary?: () => void;
}

type NotebookTab = 'needs_review' | 'recent' | 'mastered' | 'all';
type SortMode = 'due' | 'recent' | 'most_missed';

const TOPIC_LABELS: Record<TopicId, string> = {
  multiplication: 'Multiplication',
  addition: 'Addition',
  subtraction: 'Subtraction',
  division: 'Division',
  percentages: 'Percentages',
};

const TOPIC_META: Record<TopicId, { symbol: string; tone: UiTone }> = {
  multiplication: { symbol: '×', tone: 'accent' },
  addition: { symbol: '+', tone: 'ok' },
  subtraction: { symbol: '−', tone: 'info' },
  division: { symbol: '÷', tone: 'carry' },
  percentages: { symbol: '%', tone: 'violet' },
};

const CATEGORY_FILTERS: Array<{ id: 'all' | TopicId; label: string }> = [
  { id: 'all', label: 'All Topics' },
  ...LEARNING_CATEGORIES.filter((c) =>
    getTechniquesByCategory(c.id).some((t) => t.status === 'available' && !t.hidden)
  ).map((c) => ({ id: c.id, label: c.name })),
];

function formatScheduleLabel(record: MistakeRecord, todayKey: string): {
  text: string;
  tone: 'due' | 'learning' | 'mastered';
} {
  if (record.status === 'mastered') {
    return {
      text: `Mastered · ${record.consecutiveCorrect}/${MASTERED_CONSECUTIVE_REQUIRED} streak`,
      tone: 'mastered',
    };
  }
  if (record.nextReviewDate <= todayKey) {
    return {
      text:
        record.status === 'needs_review'
          ? 'Needs review · Due today'
          : 'Scheduled · Due today',
      tone: 'due',
    };
  }
  return {
    text: `Learning · Next ${record.nextReviewDate}`,
    tone: 'learning',
  };
}

export const MistakeNotebookScreen: React.FC<MistakeNotebookScreenProps> = ({
  profile,
  initialScope = null,
  onConsumeInitialScope,
  onRecordRevisionAttempt,
  onFinishRevisionSession,
  onOpenTechniqueLesson,
  onOpenLibrary,
}) => {
  const todayKey = getTodayKey();
  const recentCutoff = useMemo(() => addDaysToKey(todayKey, -7), [todayKey]);

  const [activeTab, setActiveTab] = useState<NotebookTab>('needs_review');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TopicId>('all');
  const [sortMode, setSortMode] = useState<SortMode>('due');
  const [explainingId, setExplainingId] = useState<string | null>(null);

  // Active Revision Session state
  const [sessionQueue, setSessionQueue] = useState<MistakeRecord[] | null>(null);
  const [sessionLabel, setSessionLabel] = useState<string>('Smart Revision');
  const [sessionIdx, setSessionIdx] = useState<number>(0);
  const [inputVal, setInputVal] = useState<string>('');
  const [resolvedResult, setResolvedResult] = useState<{
    correct: boolean;
    submittedAnswer: string;
    xpAwarded: number;
    newlyMastered: boolean;
    updatedRecord: MistakeRecord | null;
  } | null>(null);
  const [sessionAttempted, setSessionAttempted] = useState<number>(0);
  const [sessionCorrect, setSessionCorrect] = useState<number>(0);
  const [sessionXp, setSessionXp] = useState<number>(0);
  const [sessionMastered, setSessionMastered] = useState<number>(0);
  const [sessionDone, setSessionDone] = useState<boolean>(false);
  const [elapsedDisplay, setElapsedDisplay] = useState<string>('0.0');
  const qAccumulatedMsRef = useRef<number>(0);
  const qStartRef = useRef<number | null>(null);
  const sessionReportedRef = useRef<boolean>(false);
  const sessionAttemptedRef = useRef<number>(0);
  const sessionCorrectRef = useRef<number>(0);
  const onFinishRevisionSessionRef = useRef(onFinishRevisionSession);
  onFinishRevisionSessionRef.current = onFinishRevisionSession;

  const getElapsedMs = useCallback(() => {
    return (
      qAccumulatedMsRef.current +
      (qStartRef.current !== null ? Math.max(0, Date.now() - qStartRef.current) : 0)
    );
  }, []);

  const pauseQuestionTimer = useCallback(() => {
    if (qStartRef.current !== null) {
      qAccumulatedMsRef.current += Math.max(0, Date.now() - qStartRef.current);
      qStartRef.current = null;
    }
  }, []);

  const resumeQuestionTimer = useCallback(() => {
    if (qStartRef.current === null) {
      qStartRef.current = Date.now();
    }
  }, []);

  const resetQuestionTimer = useCallback((startRunning: boolean) => {
    qAccumulatedMsRef.current = 0;
    qStartRef.current = startRunning ? Date.now() : null;
    setElapsedDisplay('0.0');
  }, []);

  const flushRevisionSession = useCallback(() => {
    if (sessionAttemptedRef.current > 0 && !sessionReportedRef.current) {
      sessionReportedRef.current = true;
      onFinishRevisionSessionRef.current({
        attempted: sessionAttemptedRef.current,
        correct: sessionCorrectRef.current,
      });
    }
  }, []);

  useEffect(() => {
    return () => {
      flushRevisionSession();
    };
  }, [flushRevisionSession]);

  const summary = useMemo(
    () => computeRevisionDashboardSummary(profile.recentMistakes, profile.revisionStats, todayKey),
    [profile.recentMistakes, profile.revisionStats, todayKey]
  );

  const dueMistakes = useMemo(() => {
    return profile.recentMistakes
      .filter((m) => isMistakeDue(m, todayKey))
      .sort((a, b) => {
        if (a.nextReviewDate !== b.nextReviewDate) {
          return a.nextReviewDate.localeCompare(b.nextReviewDate);
        }
        return b.encounterCount - a.encounterCount || b.timestamp - a.timestamp;
      });
  }, [profile.recentMistakes, todayKey]);

  const startRevisionQueue = useCallback(
    (records: MistakeRecord[], label: string) => {
      if (records.length === 0) return;
      flushRevisionSession();
      sound.play('tap');
      setExplainingId(null);
      setSessionQueue(records);
      setSessionLabel(label);
      setSessionIdx(0);
      setInputVal('');
      setResolvedResult(null);
      setSessionAttempted(0);
      setSessionCorrect(0);
      setSessionXp(0);
      setSessionMastered(0);
      setSessionDone(false);
      sessionAttemptedRef.current = 0;
      sessionCorrectRef.current = 0;
      sessionReportedRef.current = false;
      resetQuestionTimer(!document.hidden);
    },
    [flushRevisionSession, resetQuestionTimer]
  );

  // Handle deep-linked revision launch (e.g., Dashboard "Review Now")
  const consumedLaunchRef = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!initialScope) return;
    if (
      initialScope.launchId !== undefined &&
      consumedLaunchRef.current === initialScope.launchId
    ) {
      return;
    }
    consumedLaunchRef.current = initialScope.launchId;

    let queue: MistakeRecord[] = [];
    let label = initialScope.label ?? 'Smart Revision';

    if (initialScope.kind === 'due') {
      queue =
        dueMistakes.length > 0
          ? dueMistakes
          : profile.recentMistakes.filter((m) => m.status !== 'mastered');
      label = initialScope.label ?? 'Due Review Queue';
    } else if (initialScope.kind === 'category' && initialScope.category) {
      queue = profile.recentMistakes.filter(
        (m) => m.category === initialScope.category && m.status !== 'mastered'
      );
      label = `${TOPIC_LABELS[initialScope.category]} Revision`;
    } else if (initialScope.kind === 'technique' && initialScope.techniqueId) {
      queue = profile.recentMistakes.filter(
        (m) => m.techniqueId === initialScope.techniqueId && m.status !== 'mastered'
      );
      const t = getTechniqueById(initialScope.techniqueId);
      label = t ? `${t.name} Revision` : 'Technique Revision';
    } else if (initialScope.kind === 'single' && initialScope.mistakeId) {
      queue = profile.recentMistakes.filter((m) => m.id === initialScope.mistakeId);
      label = 'Targeted Practice';
    } else if (initialScope.kind === 'all') {
      queue = profile.recentMistakes.filter((m) => m.status !== 'mastered');
      label = 'All Unresolved Mistakes';
    }

    if (queue.length > 0) {
      startRevisionQueue(queue, label);
    }
    onConsumeInitialScope?.();
  }, [
    dueMistakes,
    initialScope,
    onConsumeInitialScope,
    profile.recentMistakes,
    startRevisionQueue,
  ]);

  // Live timer while answering a revision question (paused when tab is hidden)
  useEffect(() => {
    const shouldRun = Boolean(sessionQueue) && !sessionDone && !resolvedResult;
    if (!shouldRun) {
      pauseQuestionTimer();
      return;
    }

    const syncVisibility = () => {
      if (document.hidden) {
        pauseQuestionTimer();
      } else {
        resumeQuestionTimer();
      }
      setElapsedDisplay((getElapsedMs() / 1000).toFixed(1));
    };

    syncVisibility();
    const id = window.setInterval(() => {
      if (!document.hidden) {
        setElapsedDisplay((getElapsedMs() / 1000).toFixed(1));
      }
    }, 100);
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', syncVisibility);
      pauseQuestionTimer();
    };
  }, [
    getElapsedMs,
    pauseQuestionTimer,
    resolvedResult,
    resumeQuestionTimer,
    sessionDone,
    sessionQueue,
  ]);

  const currentQuestionRecord = sessionQueue ? sessionQueue[sessionIdx] : undefined;
  const isPctRecord = currentQuestionRecord?.category === 'percentages';

  const handleRevisionDigit = useCallback(
    (d: string) => {
      if (!sessionQueue || sessionDone || resolvedResult) return;
      if (isPctRecord) {
        if (!/^[0-9.]$/.test(d)) return;
        setInputVal((prev) => {
          const next = applyDecimalInput(prev, d, 7);
          if (next === null) return prev;
          if (d === '.') sound.play('tap');
          else sound.play('digit', Number(d));
          return next;
        });
        return;
      }
      if (!/^[0-9]$/.test(d)) return;
      sound.play('digit', Number(d));
      setInputVal((prev) => (prev.length < 7 ? prev + d : prev));
    },
    [isPctRecord, resolvedResult, sessionDone, sessionQueue]
  );

  const handleRevisionSubmit = useCallback(() => {
    if (!sessionQueue || sessionDone || !currentQuestionRecord) return;

    if (resolvedResult) {
      sound.play('tap');
      const nextIdx = sessionIdx + 1;
      if (nextIdx >= sessionQueue.length) {
        flushRevisionSession();
        pauseQuestionTimer();
        setSessionDone(true);
        return;
      }
      setSessionIdx(nextIdx);
      setInputVal('');
      setResolvedResult(null);
      resetQuestionTimer(!document.hidden);
      return;
    }

    const trimmed = inputVal.trim();
    if (!trimmed) return;
    const isRight = isPctRecord
      ? parseExactHundredths(trimmed) === Math.round(currentQuestionRecord.correctAnswer * 100)
      : Number.isFinite(Number(trimmed)) && Number(trimmed) === currentQuestionRecord.correctAnswer;
    const elapsedSec = Math.max(0.3, getElapsedMs() / 1000);
    pauseQuestionTimer();

    const res = onRecordRevisionAttempt({
      mistakeId: currentQuestionRecord.id,
      correct: isRight,
      submittedAnswer: trimmed,
      timeSec: elapsedSec,
    });

    sound.play(isRight ? 'correct' : 'incorrect');
    sessionAttemptedRef.current += 1;
    if (isRight) sessionCorrectRef.current += 1;
    setSessionAttempted(sessionAttemptedRef.current);
    if (isRight) setSessionCorrect(sessionCorrectRef.current);
    if (res.xpAwarded > 0) setSessionXp((xp) => xp + res.xpAwarded);
    if (res.newlyMastered) setSessionMastered((m) => m + 1);

    setResolvedResult({
      correct: isRight,
      submittedAnswer: trimmed,
      xpAwarded: res.xpAwarded,
      newlyMastered: res.newlyMastered,
      updatedRecord: res.updatedRecord,
    });
  }, [
    currentQuestionRecord,
    flushRevisionSession,
    getElapsedMs,
    inputVal,
    isPctRecord,
    onRecordRevisionAttempt,
    pauseQuestionTimer,
    resetQuestionTimer,
    resolvedResult,
    sessionDone,
    sessionIdx,
    sessionQueue,
  ]);

  const handleExitRevision = useCallback(() => {
    sound.play('tap');
    pauseQuestionTimer();
    flushRevisionSession();
    sessionAttemptedRef.current = 0;
    sessionCorrectRef.current = 0;
    setSessionQueue(null);
    setSessionDone(false);
    setResolvedResult(null);
  }, [flushRevisionSession, pauseQuestionTimer]);

  // Keyboard shortcuts during revision mode
  useEffect(() => {
    if (!sessionQueue || sessionDone) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      if (/^[0-9]$/.test(e.key) || (e.key === '.' && isPctRecord)) {
        if (e.repeat) return;
        e.preventDefault();
        handleRevisionDigit(e.key);
      } else if (e.key === 'Backspace' && !resolvedResult) {
        e.preventDefault();
        sound.play('tap');
        setInputVal((prev) => prev.slice(0, -1));
      } else if (e.key === 'Enter') {
        if (e.repeat) return;
        e.preventDefault();
        handleRevisionSubmit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleRevisionDigit, handleRevisionSubmit, isPctRecord, resolvedResult, sessionDone, sessionQueue]);

  // Tab counts & filtered notebook list
  const tabCounts = useMemo(() => {
    let needsReview = 0;
    let recent = 0;
    let mastered = 0;
    for (const m of profile.recentMistakes) {
      if (m.status !== 'mastered') needsReview += 1;
      if (m.status === 'mastered') mastered += 1;
      if (m.date >= recentCutoff && m.status !== 'mastered') recent += 1;
    }
    return {
      needsReview,
      recent,
      mastered,
      all: profile.recentMistakes.length,
    };
  }, [profile.recentMistakes, recentCutoff]);

  const filteredRecords = useMemo(() => {
    const base = profile.recentMistakes.filter((m) => {
      if (categoryFilter !== 'all' && m.category !== categoryFilter) return false;
      if (activeTab === 'needs_review') return m.status !== 'mastered';
      if (activeTab === 'recent') return m.date >= recentCutoff && m.status !== 'mastered';
      if (activeTab === 'mastered') return m.status === 'mastered';
      return true;
    });

    return [...base].sort((a, b) => {
      if (sortMode === 'due') {
        const aDue = isMistakeDue(a, todayKey) ? 0 : a.status === 'mastered' ? 2 : 1;
        const bDue = isMistakeDue(b, todayKey) ? 0 : b.status === 'mastered' ? 2 : 1;
        if (aDue !== bDue) return aDue - bDue;
        if (a.nextReviewDate !== b.nextReviewDate) {
          return a.nextReviewDate.localeCompare(b.nextReviewDate);
        }
        return b.encounterCount - a.encounterCount || b.timestamp - a.timestamp;
      }
      if (sortMode === 'most_missed') {
        return b.encounterCount - a.encounterCount || b.timestamp - a.timestamp;
      }
      return b.timestamp - a.timestamp;
    });
  }, [activeTab, categoryFilter, profile.recentMistakes, recentCutoff, sortMode, todayKey]);

  // ===========================================================================
  // RENDER: ACTIVE REVISION MODE OR SUMMARY
  // ===========================================================================
  if (sessionQueue) {
    if (sessionDone) {
      const acc =
        sessionAttempted > 0
          ? Math.round((sessionCorrect / sessionAttempted) * 100)
          : 0;
      const remainingDue = profile.recentMistakes.filter((m) =>
        isMistakeDue(m, todayKey)
      );

      return (
        <div className="space-y-5 pb-6 max-w-xl mx-auto">
          <Card variant="hero" padding="lg" className="space-y-5 animate-badge-pop">
            <div className="flex items-start gap-3">
              <IconTile tone="ok" size="lg">
                <Trophy className="w-6 h-6" />
              </IconTile>
              <div>
                <h1 className="font-display text-xl font-bold text-[var(--ink)]">
                  Revision Session Complete
                </h1>
                <p className="text-sm text-[var(--mute)] mt-0.5">
                  {sessionLabel} · Spaced review schedules updated separately from normal practice accuracy.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <StatTile compact label="Attempted" value={sessionAttempted} />
              <StatTile compact label="Correct" value={sessionCorrect} tone="ok" />
              <StatTile compact label="Accuracy" value={`${acc}%`} />
              <StatTile compact label="Revision XP" value={`+${sessionXp}`} tone="accent" />
            </div>

            {sessionMastered > 0 && (
              <div className="rounded-xl bg-[var(--ok-soft)] border border-[var(--ok)]/30 px-4 py-3 flex items-center gap-2.5 text-sm font-semibold text-[var(--ok)]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>
                  {sessionMastered}{' '}
                  {sessionMastered === 1 ? 'mistake moved' : 'mistakes moved'} to Mastered!
                </span>
              </div>
            )}

            <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleExitRevision}
                className="min-h-[44px] px-5 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
              >
                <BookOpen className="w-4 h-4" />
                <span>Back to Mistake Notebook</span>
              </button>

              {remainingDue.length > 0 && (
                <button
                  type="button"
                  onClick={() => startRevisionQueue(remainingDue, 'Remaining Due Queue')}
                  className="min-h-[44px] px-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] inline-flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Review Remaining Due ({remainingDue.length})</span>
                </button>
              )}
            </div>
          </Card>
        </div>
      );
    }

    if (currentQuestionRecord) {
      const explanation = getMistakeExplanation(currentQuestionRecord);
      const scheduleAfter = resolvedResult?.updatedRecord
        ? formatScheduleLabel(resolvedResult.updatedRecord, todayKey)
        : null;
      const meta = TOPIC_META[currentQuestionRecord.category];

      return (
        <div className="space-y-4 pb-6 max-w-xl mx-auto">
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={handleExitRevision}
              className="min-h-[44px] px-3 -ml-2 rounded-xl inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--mute)] hover:text-[var(--ink)] hover:bg-[var(--surface-alt)] transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Mistake Notebook</span>
            </button>

            <div className="text-xs font-num text-[var(--mute)]">
              Q <b className="text-[var(--ink)]">{sessionIdx + 1}</b>/{sessionQueue.length} ·{' '}
              <b className="text-[var(--ink)]">{elapsedDisplay}</b>s
            </div>
          </div>

          <ProgressBar
            value={sessionIdx + (resolvedResult ? 1 : 0)}
            max={Math.max(1, sessionQueue.length)}
            tone="accent"
            size="sm"
            ariaLabel={`Revision progress: question ${sessionIdx + 1} of ${sessionQueue.length}`}
          />

          <Card variant="featured" padding="lg" className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--mute)]">
              <div className="flex items-center gap-2 min-w-0">
                <IconTile tone={meta.tone} size="xs">
                  <span className="font-num font-bold" aria-hidden="true">
                    {meta.symbol}
                  </span>
                </IconTile>
                <span className="font-semibold text-[var(--ink)] truncate">{sessionLabel}</span>
              </div>
              <span className="truncate">
                {TOPIC_LABELS[currentQuestionRecord.category]} · {explanation.techniqueName}
              </span>
            </div>

            <div className="text-center py-2 space-y-1">
              <div className="text-xs text-[var(--mute)] font-num">
                Streak {currentQuestionRecord.consecutiveCorrect}/
                {MASTERED_CONSECUTIVE_REQUIRED} · Missed {currentQuestionRecord.encounterCount}×
              </div>
              <div className="font-num text-4xl sm:text-5xl font-bold text-[var(--ink)] tracking-tight">
                {currentQuestionRecord.questionPrompt}
              </div>
            </div>

            <div className="max-w-sm mx-auto space-y-3">
              <div
                className={`h-14 rounded-xl border px-4 flex items-center justify-between font-num text-2xl font-bold transition-colors ${
                  resolvedResult
                    ? resolvedResult.correct
                      ? 'border-[var(--ok)] bg-[var(--ok-soft)] text-[var(--ok)]'
                      : 'border-[var(--bad)] bg-[var(--bad-soft)] text-[var(--bad)]'
                    : 'border-[var(--line-strong)] bg-[var(--surface-alt)] text-[var(--ink)]'
                }`}
              >
                <span>
                  {resolvedResult
                    ? resolvedResult.correct
                      ? isPctRecord
                        ? formatPercentageNumber(currentQuestionRecord.correctAnswer)
                        : currentQuestionRecord.correctAnswer
                      : resolvedResult.submittedAnswer
                    : inputVal || '?'}
                </span>

                {resolvedResult && (
                  <span className="text-xs font-sans font-semibold inline-flex items-center gap-1">
                    {resolvedResult.correct ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>
                          {resolvedResult.xpAwarded > 0
                            ? `+${resolvedResult.xpAwarded} XP`
                            : 'Correct'}
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="w-4 h-4" />
                        <span>
                          Ans:{' '}
                          {isPctRecord
                            ? formatPercentageNumber(currentQuestionRecord.correctAnswer)
                            : currentQuestionRecord.correctAnswer}
                        </span>
                      </>
                    )}
                  </span>
                )}
              </div>

              {!resolvedResult ? (
                <CompactNumericPad
                  padStyle={profile.cosmetics.padStyle}
                  allowDecimal={isPctRecord}
                  onDigit={handleRevisionDigit}
                  onDelete={() => {
                    sound.play('tap');
                    setInputVal((prev) => prev.slice(0, -1));
                  }}
                  onSubmit={handleRevisionSubmit}
                  submitDisabled={!inputVal}
                  submitLabel="Check"
                />
              ) : (
                <div className="space-y-4">
                  <div
                    className={`rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2 ${
                      resolvedResult.correct
                        ? 'bg-[var(--ok-soft)] border-[var(--ok)]/30 text-[var(--ok)]'
                        : 'bg-[var(--bad-soft)] border-[var(--bad)]/30 text-[var(--bad)]'
                    }`}
                  >
                    <span className="font-semibold">
                      {resolvedResult.newlyMastered
                        ? 'Moved to Mastered!'
                        : resolvedResult.correct
                        ? scheduleAfter?.text ?? 'Schedule updated'
                        : 'Streak reset · Due again today'}
                    </span>
                    {resolvedResult.correct && resolvedResult.xpAwarded === 0 && (
                      <span className="text-[11px] text-[var(--mute)]">
                        {currentQuestionRecord.lastXpAwardedDate === todayKey
                          ? 'XP already awarded today'
                          : 'Early review (no extra XP)'}
                      </span>
                    )}
                  </div>

                  <div className="rounded-xl bg-[var(--surface-alt)] border border-[var(--line)] p-4 space-y-2">
                    <div className="text-xs font-bold text-[var(--ink)]">
                      {explanation.techniqueName} ({currentQuestionRecord.questionPrompt} ={' '}
                      {isPctRecord
                        ? formatPercentageNumber(currentQuestionRecord.correctAnswer)
                        : currentQuestionRecord.correctAnswer})
                    </div>
                    <ol className="space-y-1.5 text-xs text-[var(--mute)] list-decimal pl-4">
                      {explanation.steps.map((s, idx) => (
                        <li key={idx} className="leading-relaxed">
                          {s}
                        </li>
                      ))}
                    </ol>
                  </div>

                  <button
                    type="button"
                    onClick={handleRevisionSubmit}
                    className="w-full min-h-[48px] rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <span>
                      {sessionIdx + 1 >= sessionQueue.length
                        ? 'View Revision Summary'
                        : 'Next Question'}
                    </span>
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </Card>
        </div>
      );
    }
  }

  // ===========================================================================
  // RENDER: MISTAKE NOTEBOOK DIRECTORY & INLINE EXPLANATIONS
  // ===========================================================================
  const filteredUnresolved = filteredRecords.filter((m) => m.status !== 'mastered');
  const practiceTargetQueue =
    filteredUnresolved.length > 0 ? filteredUnresolved : filteredRecords;
  const totalTracked = Math.max(profile.recentMistakes.length, summary.totalTracked);
  const masteryPct =
    totalTracked > 0 ? Math.round((summary.masteredCount / totalTracked) * 100) : 0;

  return (
    <div className="space-y-5 pb-4">
      {/* Header */}
      <div>
        <h1 className="font-display text-2xl font-bold text-[var(--ink)] tracking-tight">
          Mistake Notebook
        </h1>
        <p className="text-sm text-[var(--mute)] mt-0.5">
          Review missed questions with step-by-step explanations and spaced repetition until mastered.
        </p>
      </div>

      {/* Prominent Review Due Now Hero Card */}
      <Card
        variant={dueMistakes.length > 0 ? 'hero' : 'default'}
        padding="lg"
        className="space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <IconTile tone={dueMistakes.length > 0 ? 'carry' : 'ok'} size="lg">
              {dueMistakes.length > 0 ? (
                <CalendarClock className="w-6 h-6" />
              ) : (
                <CheckCircle2 className="w-6 h-6" />
              )}
            </IconTile>
            <div className="min-w-0">
              <div className="text-[11px] font-bold uppercase tracking-wider text-[var(--mute)]">
                {dueMistakes.length > 0 ? 'Ready for Revision' : 'Spaced Repetition'}
              </div>
              <h2 className="font-display text-lg sm:text-xl font-bold text-[var(--ink)] leading-snug mt-0.5">
                {dueMistakes.length > 0
                  ? `${dueMistakes.length} ${dueMistakes.length === 1 ? 'question' : 'questions'} due for review`
                  : totalTracked === 0
                  ? 'Clean slate — zero mistakes saved'
                  : 'All caught up for today'}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--mute)] mt-0.5">
                {dueMistakes.length > 0
                  ? `Answer correctly on ${MASTERED_CONSECUTIVE_REQUIRED} scheduled reviews to mark each mastered.`
                  : totalTracked === 0
                  ? 'Missed questions from Practice, Race, Daily 5, and Learn appear here automatically.'
                  : `${summary.masteredCount} of ${totalTracked} tracked mistakes mastered so far.`}
              </p>
            </div>
          </div>

          <div className="shrink-0">
            {dueMistakes.length > 0 ? (
              <button
                type="button"
                onClick={() => startRevisionQueue(dueMistakes, 'Due Today Review')}
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform whitespace-nowrap"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Review Due Now ({dueMistakes.length})</span>
              </button>
            ) : practiceTargetQueue.length > 0 ? (
              <button
                type="button"
                onClick={() =>
                  startRevisionQueue(practiceTargetQueue, 'Filtered Practice Review')
                }
                className="w-full sm:w-auto min-h-[44px] px-4 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] text-sm font-semibold text-[var(--ink)] hover:bg-[var(--surface-alt)] inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Practise Filtered ({practiceTargetQueue.length})</span>
              </button>
            ) : onOpenLibrary ? (
              <button
                type="button"
                onClick={() => {
                  sound.play('tap');
                  onOpenLibrary();
                }}
                className="w-full sm:w-auto min-h-[44px] px-5 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <BookOpen className="w-4 h-4" />
                <span>Explore Learn</span>
              </button>
            ) : null}
          </div>
        </div>

        {totalTracked > 0 && (
          <ProgressBar
            value={summary.masteredCount}
            max={Math.max(1, totalTracked)}
            tone="ok"
            size="sm"
            label="Mastery progress"
            valueLabel={`${summary.masteredCount}/${totalTracked} mastered · ${masteryPct}%`}
            ariaLabel={`Mistake notebook mastery: ${summary.masteredCount} of ${totalTracked}`}
          />
        )}
      </Card>

      {/* Summary 4 StatTiles */}
      <section aria-label="Revision summary" className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <StatTile compact label="Needs Review" value={summary.needsReviewCount} />
        <StatTile
          compact
          label="Due Today"
          value={summary.dueTodayCount}
          tone={summary.dueTodayCount > 0 ? 'carry' : 'neutral'}
        />
        <StatTile
          compact
          label="Mastered"
          value={summary.masteredCount}
          tone={summary.masteredCount > 0 ? 'ok' : 'neutral'}
        />
        <StatTile
          compact
          label="Revision Accuracy"
          value={
            summary.revisionAccuracyPct !== null ? `${summary.revisionAccuracyPct}%` : '—'
          }
          tone={summary.revisionAccuracyPct !== null ? 'info' : 'neutral'}
        />
      </section>

      {/* Notebook Filter Bar */}
      <Card as="section" padding="md" className="space-y-3">
        <SegmentedControl
          twoRowOnMobile
          ariaLabel="Mistake status filter"
          value={activeTab}
          onChange={(next) => {
            sound.play('tap');
            setActiveTab(next);
          }}
          options={[
            { value: 'needs_review', label: `Needs Review (${tabCounts.needsReview})` },
            { value: 'recent', label: `Recent (${tabCounts.recent})` },
            { value: 'mastered', label: `Mastered (${tabCounts.mastered})` },
            { value: 'all', label: `All (${tabCounts.all})` },
          ]}
        />

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-1.5">
            {CATEGORY_FILTERS.map((cat) => {
              const active = categoryFilter === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => {
                    sound.play('tap');
                    setCategoryFilter(cat.id);
                  }}
                  className={`min-h-[44px] px-3 rounded-lg border text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-[var(--ink)] text-[var(--surface)] border-[var(--ink)]'
                      : 'bg-[var(--surface-alt)] text-[var(--mute)] border-[var(--line)] hover:text-[var(--ink)]'
                  }`}
                >
                  {cat.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <label htmlFor="mistake-sort" className="text-[var(--mute)]">
              Sort:
            </label>
            <select
              id="mistake-sort"
              aria-label="Sort mistakes"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SortMode)}
              className="min-h-[44px] rounded-lg border border-[var(--line)] bg-[var(--surface-alt)] px-2.5 text-xs font-semibold text-[var(--ink)]"
            >
              <option value="due">Due First</option>
              <option value="recent">Most Recent</option>
              <option value="most_missed">Most Missed</option>
            </select>
          </div>
        </div>
      </Card>

      {/* Mistake Cards List or Empty State */}
      {profile.recentMistakes.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="w-5 h-5" />}
          iconTone="ok"
          title="Clean slate — no mistakes recorded yet"
          description="Whenever you miss a problem in Crosswise Practice, Race, Daily Challenges, or the Learning Library, it will be saved here with a clear explanation and a spaced review schedule."
          actionLabel={onOpenLibrary ? 'Explore Learning Library' : undefined}
          onAction={
            onOpenLibrary
              ? () => {
                  sound.play('tap');
                  onOpenLibrary();
                }
              : undefined
          }
        />
      ) : filteredRecords.length === 0 ? (
        <EmptyState
          icon={<CalendarClock className="w-5 h-5" />}
          title="Nothing in this view right now"
          description={
            activeTab === 'mastered'
              ? `Answer a missed question correctly on ${MASTERED_CONSECUTIVE_REQUIRED} scheduled reviews to earn Mastered status.`
              : 'All clear for this filter! Switch tabs or view All Mistakes to inspect your full history.'
          }
        />
      ) : (
        <section aria-label="Saved mistakes" className="space-y-3">
          {filteredRecords.map((rec) => {
            const tech = rec.techniqueId ? getTechniqueById(rec.techniqueId) : undefined;
            const schedule = formatScheduleLabel(rec, todayKey);
            const dueNow = isMistakeDue(rec, todayKey);
            const isExpanded = explainingId === rec.id;
            const meta = TOPIC_META[rec.category];
            const streakTone: UiTone =
              schedule.tone === 'mastered'
                ? 'ok'
                : schedule.tone === 'due'
                ? 'carry'
                : 'info';
            const exp = isExpanded ? getMistakeExplanation(rec) : null;

            return (
              <Card
                key={rec.id}
                padding="md"
                className={`space-y-3 transition-colors ${
                  isExpanded ? 'border-[var(--accent)]/60' : ''
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <IconTile tone={meta.tone} size="md" className="mt-0.5">
                      <span className="font-num font-bold text-base" aria-hidden="true">
                        {meta.symbol}
                      </span>
                    </IconTile>

                    <div className="space-y-1.5 min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-num text-xl font-bold text-[var(--ink)]">
                          {rec.questionPrompt}
                        </span>
                        <span className="font-num text-sm font-semibold text-[var(--ok)]">
                          ={' '}
                          {rec.category === 'percentages'
                            ? formatPercentageNumber(rec.correctAnswer)
                            : rec.correctAnswer}
                        </span>
                        {rec.lastUserAnswer && (
                          <span className="text-xs font-num text-[var(--bad)]">
                            · Your miss: {rec.lastUserAnswer}
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-[var(--mute)] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span>{TOPIC_LABELS[rec.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span>{tech?.name ?? 'Standard Method'}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-num">Missed {rec.encounterCount}×</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-num">Last {rec.date}</span>
                      </div>

                      <div className="pt-0.5 max-w-sm space-y-1">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span
                            className={`font-semibold ${
                              schedule.tone === 'mastered'
                                ? 'text-[var(--ok)]'
                                : schedule.tone === 'due'
                                ? 'text-[var(--carry)]'
                                : 'text-[var(--mute)]'
                            }`}
                          >
                            {schedule.text}
                          </span>
                          <span className="font-num text-[11px] text-[var(--mute)] shrink-0">
                            {rec.consecutiveCorrect}/{MASTERED_CONSECUTIVE_REQUIRED}
                          </span>
                        </div>
                        <ProgressBar
                          value={rec.consecutiveCorrect}
                          max={MASTERED_CONSECUTIVE_REQUIRED}
                          tone={streakTone}
                          size="xs"
                          ariaLabel={`Review streak ${rec.consecutiveCorrect} of ${MASTERED_CONSECUTIVE_REQUIRED}`}
                        />
                        {rec.revisionAttempts > 0 && (
                          <div className="text-[11px] font-num text-[var(--mute)]">
                            {rec.revisionCorrect}/{rec.revisionAttempts} reviewed right
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 sm:pl-2">
                    <button
                      type="button"
                      aria-expanded={isExpanded}
                      onClick={() => {
                        sound.play('tap');
                        setExplainingId((prev) => (prev === rec.id ? null : rec.id));
                      }}
                      className={`min-h-[44px] flex-1 sm:flex-initial px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                        isExpanded
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--ink)]'
                          : 'border-[var(--line)] bg-[var(--surface-alt)] text-[var(--ink)] hover:border-[var(--line-strong)]'
                      }`}
                    >
                      <HelpCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Explain</span>
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => startRevisionQueue([rec], 'Targeted Review')}
                      className={`min-h-[44px] flex-1 sm:flex-initial px-3.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                        dueNow
                          ? 'bg-[var(--accent)] text-[var(--on-accent)]'
                          : 'border border-[var(--line)] bg-[var(--surface)] text-[var(--ink)] hover:border-[var(--line-strong)]'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span>{dueNow ? 'Review' : 'Practise'}</span>
                    </button>
                  </div>
                </div>

                {/* Inline Expandable Explanation */}
                {isExpanded && exp && (
                  <div
                    role="region"
                    aria-label={`Explanation for ${rec.questionPrompt}`}
                    className="pt-3 border-t border-[var(--line)] space-y-3"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                      <div className="rounded-xl bg-[var(--surface-alt)] px-3.5 py-2.5">
                        <span className="text-[var(--mute)]">Previous answer</span>
                        <div className="font-num font-bold text-sm text-[var(--bad)] mt-0.5">
                          {rec.lastUserAnswer ?? 'Revealed / Skipped'}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[var(--surface-alt)] px-3.5 py-2.5">
                        <span className="text-[var(--mute)]">History</span>
                        <div className="font-num font-bold text-sm text-[var(--ink)] mt-0.5">
                          Missed {rec.encounterCount}× · First {rec.firstDate}
                        </div>
                      </div>
                      <div className="rounded-xl bg-[var(--surface-alt)] px-3.5 py-2.5">
                        <span className="text-[var(--mute)]">Schedule</span>
                        <div className="font-semibold text-sm text-[var(--ink)] mt-0.5">
                          {schedule.text}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[var(--surface-alt)]/75 border border-[var(--line)] p-4 space-y-2">
                      <SectionHeader
                        title={`Step-by-step (${exp.techniqueName})`}
                        subtitle={`${rec.questionPrompt} = ${
                          rec.category === 'percentages'
                            ? formatPercentageNumber(rec.correctAnswer)
                            : rec.correctAnswer
                        }`}
                      />
                      <ol className="space-y-1.5 text-xs sm:text-sm text-[var(--mute)] list-decimal pl-4 pt-1">
                        {exp.steps.map((line, i) => (
                          <li key={i} className="leading-relaxed">
                            {line}
                          </li>
                        ))}
                      </ol>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={() => startRevisionQueue([rec], 'Single Question Review')}
                        className="min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Practise This Question</span>
                      </button>

                      {tech &&
                        !tech.hidden &&
                        tech.status === 'available' &&
                        onOpenTechniqueLesson && (
                          <button
                            type="button"
                            onClick={() => {
                              sound.play('tap');
                              onOpenTechniqueLesson(tech.id);
                            }}
                            className="min-h-[44px] px-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] inline-flex items-center gap-1.5"
                          >
                            <BookOpen className="w-3.5 h-3.5" />
                            <span>Open {tech.name} Lesson</span>
                          </button>
                        )}
                    </div>
                  </div>
                )}
              </Card>
            );
          })}
        </section>
      )}
    </div>
  );
};

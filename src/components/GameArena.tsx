import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Check,
  Flame,
  Minus,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Timer,
  Trophy,
  X,
} from 'lucide-react';
import {
  TechniqueDef,
  getTechniqueById,
  getTechniquesByCategory,
} from '../data/techniques';
import {
  DailyFiveCompletion,
  Difficulty,
  PadStyleId,
  PlayMode,
  PlayableOperation,
  RotatingChallengeDef,
  TechniqueProgress,
  TopicId,
} from '../types/game';
import {
  DIFFICULTY_LABELS,
  FIRST_ADD_LESSONS,
  FIRST_DIV_LESSONS,
  FIRST_LESSONS,
  FIRST_PCT_LESSONS,
  FIRST_SUB_LESSONS,
  applyDecimalInput,
  buildDivisionSteps,
  buildPercentageSteps,
  canonicalMulKey,
  canonicalPctKey,
  formatHundredths,
  getDivisionStepParts,
  getLinearStepParts,
  getPercentageStepParts,
  getStepParts,
  parseExactHundredths,
  pctAmountHundredths,
  pctAmountToNumber,
  pickQuestion,
  pickSeededQuestions,
  validateDivisionAnswer,
  validateDivisionStepDigit,
  validatePercentageAnswer,
  validatePercentageStepValue,
} from '../utils/math';
import {
  DailyChallengeConfig,
  getDailyChallengeForDate,
  getTodayKey,
} from '../utils/progression';
import {
  CROSSWISE_LESSON_CANONICAL_KEYS,
  TechniqueQuestion,
  explainQuestionForTechnique,
  generateTechniqueQuestion,
} from '../utils/techniquePractice';
import {
  CURRENT_DAILY_FIVE_VERSION,
  DAILY_FIVE_COUNT,
  DailyFiveQuestion,
  DailyFiveVersion,
  clearDailyFiveDraft,
  generateDailyFiveSet,
  loadDailyFiveDraft,
  saveDailyFiveDraft,
} from '../utils/dailyFive';
import {
  MIN_PRACTICE_SHARE_ATTEMPTS,
  SharePayload,
  buildDailyFiveSharePayload,
  buildPracticeSharePayload,
  buildRaceSharePayload,
} from '../utils/share';
import { sound } from '../utils/sound';
import { CrosswiseBoard } from './CrosswiseBoard';
import { NumberPad } from './NumberPad';
import { OperationBoard } from './OperationBoard';
import { DivisionBoard } from './DivisionBoard';
import { PercentageBoard } from './PercentageBoard';
import { ShareResultActions } from './ShareResultActions';
import type {
  TechniqueAttemptPayload,
  TechniqueSessionFinishPayload,
} from './TechniqueLessonView';

const TechniqueLessonView = lazy(() =>
  import('./TechniqueLessonView').then((m) => ({ default: m.TechniqueLessonView }))
);

export interface QuestionOutcome {
  mode: PlayMode;
  difficulty: Difficulty;
  correct: boolean;
  guidedUsed: boolean;
  isRecovery?: boolean;
  timeSec: number;
  streakAfter: number;
  challengeId?: string;
  a?: number;
  b?: number;
  questionKey?: string;
  questionPrompt?: string;
  correctAnswer?: number;
  userAnswer?: string;
  techniqueId?: string;
  topic?: TopicId;
  lessonCompletedNow?: boolean;
}

export interface SessionSummaryPayload {
  mode: PlayMode;
  topic?: TopicId;
  difficulty: Difficulty;
  attempted: number;
  correct: number;
  avgTimeSec: number | null;
  bestTimeSec: number | null;
  raceScore?: number;
  dailyCompleted?: boolean;
  dailyPerfect?: boolean;
  dailyTimeSec?: number;
  dailyFiveCompleted?: boolean;
  dailyFiveTimeSec?: number;
  dailyFiveResults?: boolean[];
  dailyFiveDifficulty?: Difficulty;
  dailyFiveIsReplay?: boolean;
  dailyFiveVersion?: DailyFiveVersion;
  challengeCompletedId?: string;
  challengeXpReward?: number;
  abortedEarly?: boolean;
}

interface GameArenaProps {
  initialMode: PlayMode;
  initialOperation: PlayableOperation;
  initialDifficulty: Difficulty;
  initialStreak: number;
  learnLessonsByOperation: Record<PlayableOperation, number>;
  bestRaceByOpAndDiff: Record<PlayableOperation, Record<Difficulty, number>>;
  fastestByOpAndDiff: Record<PlayableOperation, Record<Difficulty, number | null>>;
  dailyAlreadyDone: boolean;
  dailyFiveDifficulty?: Difficulty;
  dailyFiveOriginalResult?: DailyFiveCompletion;
  rotatingChallenge?: RotatingChallengeDef;
  padStyle: PadStyleId;
  techniqueProgress: Record<string, TechniqueProgress>;
  onMarkTechniqueStarted: (techniqueId: string) => void;
  onRecordTechniqueAttempt: (payload: TechniqueAttemptPayload) => { xpGained: number };
  onFinishTechniqueSet: (payload: TechniqueSessionFinishPayload) => {
    xpGained: number;
    newlyCompleted: boolean;
    newlyMastered: boolean;
  };
  onOpenLearnLibrary: (category: TopicId, techniqueId?: string) => void;
  onExit: () => void;
  onOperationChange: (op: PlayableOperation) => void;
  onDifficultyChange: (d: Difficulty) => void;
  onQuestionResult: (outcome: QuestionOutcome) => {
    xpGained: number;
    isNewFastest: boolean;
    streakMilestone: number | null;
  };
  onSessionFinish: (summary: SessionSummaryPayload) => {
    xpGained: number;
    isNewRecord: boolean;
    rewardAlreadyClaimed?: boolean;
  };
}

type ArenaPhase = 'intro' | 'countdown' | 'playing' | 'summary';

function getMonotonicNow(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

const OPERATION_OPTIONS: Array<{
  id: PlayableOperation;
  symbol: string;
  shortLabel: string;
  label: string;
}> = [
  { id: 'multiplication', symbol: '×', shortLabel: 'Multiply', label: 'Multiplication' },
  { id: 'addition', symbol: '+', shortLabel: 'Add', label: 'Addition' },
  { id: 'subtraction', symbol: '−', shortLabel: 'Subtract', label: 'Subtraction' },
  { id: 'division', symbol: '÷', shortLabel: 'Divide', label: 'Division' },
  { id: 'percentages', symbol: '%', shortLabel: 'Percent', label: 'Percentages' },
];

interface ActiveTechQuestionState {
  technique: TechniqueDef;
  question: TechniqueQuestion;
}

export const GameArena: React.FC<GameArenaProps> = ({
  initialMode,
  initialOperation,
  initialDifficulty,
  initialStreak,
  learnLessonsByOperation,
  bestRaceByOpAndDiff,
  fastestByOpAndDiff,
  dailyAlreadyDone,
  dailyFiveDifficulty,
  dailyFiveOriginalResult,
  rotatingChallenge,
  padStyle,
  techniqueProgress,
  onMarkTechniqueStarted,
  onRecordTechniqueAttempt,
  onFinishTechniqueSet,
  onOpenLearnLibrary,
  onExit,
  onOperationChange,
  onDifficultyChange,
  onQuestionResult,
  onSessionFinish,
}) => {
  const [todayKey] = useState<string>(() => getTodayKey());
  const dailyConfig: DailyChallengeConfig = getDailyChallengeForDate(todayKey);

  // Bootstrap Daily 5 deterministically once per mount (skip intro and resume draft when present)
  const [dailyFiveBootstrap] = useState<{
    isReplay: boolean;
    baseDifficulty: Difficulty;
    version: DailyFiveVersion;
    questions: DailyFiveQuestion[];
    results: Array<boolean | null>;
    startIdx: number;
    elapsedSec: number;
    xpEarned: number;
  } | null>(() => {
    if (initialMode !== 'daily5') return null;
    const isReplay = Boolean(dailyFiveOriginalResult);
    const draft = isReplay ? null : loadDailyFiveDraft(todayKey);
    const baseDifficulty: Difficulty =
      dailyFiveOriginalResult?.difficulty ??
      draft?.difficulty ??
      dailyFiveDifficulty ??
      initialDifficulty;
    const version: DailyFiveVersion =
      dailyFiveOriginalResult
        ? (dailyFiveOriginalResult.version ?? 1)
        : draft
        ? (draft.version ?? 1)
        : CURRENT_DAILY_FIVE_VERSION;
    const questions = generateDailyFiveSet(todayKey, baseDifficulty, version);
    const results: Array<boolean | null> = draft
      ? [...draft.results]
      : Array.from({ length: DAILY_FIVE_COUNT }, () => null);
    const firstOpen = results.findIndex((r) => r === null);
    const startIdx = firstOpen >= 0 ? firstOpen : 0;
    const elapsedSec = draft?.elapsedSec ?? 0;
    const xpEarned = draft?.xpEarned ?? 0;
    return {
      isReplay,
      baseDifficulty,
      version,
      questions,
      results,
      startIdx,
      elapsedSec,
      xpEarned,
    };
  });

  useEffect(() => {
    if (initialMode === 'daily5' && dailyFiveOriginalResult) {
      clearDailyFiveDraft();
    }
  }, [initialMode, dailyFiveOriginalResult]);

  const isFixedChallengeMode =
    initialMode === 'daily' ||
    initialMode === 'challenge' ||
    initialMode === 'daily5';

  const firstDailyFiveQuestion = dailyFiveBootstrap
    ? dailyFiveBootstrap.questions[dailyFiveBootstrap.startIdx]
    : null;

  const resolvedInitialOp: PlayableOperation = firstDailyFiveQuestion
    ? firstDailyFiveQuestion.operation
    : isFixedChallengeMode
    ? 'multiplication'
    : initialOperation;

  const [operation, setOperation] = useState<PlayableOperation>(resolvedInitialOp);
  const [mode, setMode] = useState<PlayMode>(initialMode);
  const [difficulty, setDifficulty] = useState<Difficulty>(() => {
    if (firstDailyFiveQuestion) return firstDailyFiveQuestion.difficulty;
    if (initialMode === 'daily') return dailyConfig.difficulty;
    if (initialMode === 'challenge' && rotatingChallenge) return rotatingChallenge.difficulty;
    return initialDifficulty;
  });

  const [phase, setPhase] = useState<ArenaPhase>(() =>
    initialMode === 'learn' ||
    initialMode === 'practice' ||
    initialMode === 'daily5'
      ? 'playing'
      : 'intro'
  );
  const [countdownVal, setCountdownVal] = useState<number>(3);

  // Classic Crosswise multiplication recent-question window (canonical keys, FIFO max 16)
  const recentMulKeysRef = useRef<Set<string>>(new Set());
  const recordMulPair = useCallback((p: [number, number]) => {
    const canon = canonicalMulKey(p[0], p[1]);
    recentMulKeysRef.current.add(canon);
    if (recentMulKeysRef.current.size > 16) {
      const oldest = recentMulKeysRef.current.values().next().value;
      if (oldest) recentMulKeysRef.current.delete(oldest);
    }
  }, []);
  const pickNextMulPair = useCallback(
    (
      level: Difficulty,
      prevA?: number,
      prevB?: number,
      excludeLessonExamples = false
    ): [number, number] => {
      let exclude: ReadonlySet<string> = recentMulKeysRef.current;
      if (excludeLessonExamples && recentMulKeysRef.current.size === 0) {
        exclude = CROSSWISE_LESSON_CANONICAL_KEYS;
      }
      const next = pickQuestion(level, prevA, prevB, exclude);
      recordMulPair(next);
      return next;
    },
    [recordMulPair]
  );

  // Classic Crosswise multiplication state
  const [pair, setPair] = useState<[number, number]>(() => {
    if (firstDailyFiveQuestion && firstDailyFiveQuestion.operation === 'multiplication') {
      return [firstDailyFiveQuestion.a, firstDailyFiveQuestion.b];
    }
    if (
      initialMode === 'learn' &&
      learnLessonsByOperation.multiplication < FIRST_LESSONS.length
    ) {
      return FIRST_LESSONS[learnLessonsByOperation.multiplication];
    }
    const targetDiff =
      initialMode === 'daily'
        ? dailyConfig.difficulty
        : initialMode === 'challenge' && rotatingChallenge
        ? rotatingChallenge.difficulty
        : initialDifficulty;
    const picked = pickQuestion(
      targetDiff,
      undefined,
      undefined,
      initialMode === 'practice' ? CROSSWISE_LESSON_CANONICAL_KEYS : undefined
    );
    if (resolvedInitialOp === 'multiplication' && (initialMode === 'practice' || initialMode === 'learn')) {
      recentMulKeysRef.current.add(canonicalMulKey(picked[0], picked[1]));
    }
    return picked;
  });
  const [guided, setGuided] = useState<boolean>(initialMode === 'learn');
  const [step, setStep] = useState<number>(0);
  const [carry, setCarry] = useState<number>(0);
  const [practiceCarry, setPracticeCarry] = useState<number>(0);
  const [out, setOut] = useState<string>('');
  const [buf, setBuf] = useState<string>('');
  const [misses, setMisses] = useState<number>(0);
  const [locked, setLocked] = useState<boolean>(false);
  const [slotStatus, setSlotStatus] = useState<'idle' | 'ok' | 'bad'>('idle');
  const [shakeTarget, setShakeTarget] = useState<'none' | 'eq' | 'slots'>('none');
  const [feedback, setFeedback] = useState<{
    text: string;
    tone: 'neutral' | 'ok' | 'bad' | 'carry';
  }>({ text: '', tone: 'neutral' });
  const [floatingChip, setFloatingChip] = useState<{
    id: number;
    text: string;
    tone: 'xp' | 'streak' | 'record';
  } | null>(null);

  const [opLearnCount, setOpLearnCount] = useState<Record<PlayableOperation, number>>({
    multiplication: learnLessonsByOperation.multiplication,
    addition: learnLessonsByOperation.addition,
    subtraction: learnLessonsByOperation.subtraction,
    division: learnLessonsByOperation.division,
    percentages: learnLessonsByOperation.percentages,
  });
  const [streak, setStreak] = useState<number>(initialStreak);
  const [lastSolveStr, setLastSolveStr] = useState<string | null>(null);
  const [elapsedDisplay, setElapsedDisplay] = useState<string>('0.0');

  // Optional full lesson guide view (opened from "Guide" in Learn mode)
  const [showLessonGuide, setShowLessonGuide] = useState<boolean>(false);

  // Addition / Subtraction question state
  const recentTechKeysRef = useRef<Set<string>>(new Set());

  const buildOperationQuestion = useCallback(
    (
      op: PlayableOperation,
      diff: Difficulty,
      forcedPair?: [number, number]
    ): ActiveTechQuestionState | null => {
      if (op === 'multiplication') return null;
      const chosen = getTechniquesByCategory(op).find(
        (t) => t.status === 'available'
      );
      if (!chosen) return null;

      if (forcedPair) {
        const [a, b] = forcedPair;
        if (op === 'percentages') {
          const key = canonicalPctKey(a, b);
          const q: TechniqueQuestion = {
            id: `${Date.now()}-${Math.random()}`,
            key,
            prompt: `${a}% of ${b}`,
            operands: [a, b],
            correctAnswer: pctAmountToNumber(a, b),
            explanationSteps: explainQuestionForTechnique(chosen.id, [a, b]) ?? [],
          };
          recentTechKeysRef.current.add(key);
          return { technique: chosen, question: q };
        }
        const symbol = op === 'addition' ? '+' : op === 'subtraction' ? '−' : '÷';
        const sep = op === 'addition' ? '+' : op === 'subtraction' ? '-' : '/';
        const key = `${a}${sep}${b}`;
        const q: TechniqueQuestion = {
          id: `${Date.now()}-${Math.random()}`,
          key,
          prompt: `${a} ${symbol} ${b}`,
          operands: [a, b],
          correctAnswer:
            op === 'addition' ? a + b : op === 'subtraction' ? a - b : a / b,
          explanationSteps: explainQuestionForTechnique(chosen.id, [a, b]) ?? [],
        };
        recentTechKeysRef.current.add(key);
        return { technique: chosen, question: q };
      }

      const q = generateTechniqueQuestion(
        chosen,
        diff,
        recentTechKeysRef.current
      );
      if (!q) return null;
      recentTechKeysRef.current.add(q.key);
      if (recentTechKeysRef.current.size > 18) {
        const first = recentTechKeysRef.current.values().next().value;
        if (first) recentTechKeysRef.current.delete(first);
      }
      return { technique: chosen, question: q };
    },
    []
  );

  const [activeTechQuestion, setActiveTechQuestion] =
    useState<ActiveTechQuestionState | null>(() => {
      if (firstDailyFiveQuestion && firstDailyFiveQuestion.operation !== 'multiplication') {
        return buildOperationQuestion(
          firstDailyFiveQuestion.operation,
          firstDailyFiveQuestion.difficulty,
          [firstDailyFiveQuestion.a, firstDailyFiveQuestion.b]
        );
      }
      if (
        !isFixedChallengeMode &&
        resolvedInitialOp !== 'multiplication' &&
        (initialMode === 'practice' || initialMode === 'learn')
      ) {
        if (initialMode === 'learn') {
          const starters =
            resolvedInitialOp === 'addition'
              ? FIRST_ADD_LESSONS
              : resolvedInitialOp === 'subtraction'
              ? FIRST_SUB_LESSONS
              : resolvedInitialOp === 'division'
              ? FIRST_DIV_LESSONS
              : FIRST_PCT_LESSONS;
          const idx = learnLessonsByOperation[resolvedInitialOp];
          if (idx < starters.length) {
            return buildOperationQuestion(
              resolvedInitialOp,
              initialDifficulty,
              starters[idx]
            );
          }
        }
        return buildOperationQuestion(resolvedInitialOp, initialDifficulty);
      }
      return null;
    });

  // Race state
  const [raceScore, setRaceScore] = useState<number>(0);
  const [raceWrong, setRaceWrong] = useState<number>(0);
  const [raceLeftMs, setRaceLeftMs] = useState<number>(60000);
  const [racePaused, setRacePaused] = useState<boolean>(false);
  const raceEndRef = useRef<number>(0);
  const raceScoreRef = useRef<number>(0);
  const raceWrongRef = useRef<number>(0);
  const raceQuestionXpRef = useRef<number>(0);
  const raceFinishedRef = useRef<boolean>(false);
  const racePausedRef = useRef<boolean>(false);
  const racePauseStartRef = useRef<number | null>(null);
  const racePausedRemainingMsRef = useRef<number>(60000);
  const racePausedPhaseRef = useRef<'countdown' | 'playing' | null>(null);
  const raceCountdownStepRef = useRef<number>(3);
  const racePendingAdvanceRef = useRef<boolean>(false);

  // Fixed-set (Daily / Rotating Challenge / Daily 5) state
  const [questionQueue, setQuestionQueue] = useState<Array<[number, number]>>([]);
  const [queueIdx, setQueueIdx] = useState<number>(() =>
    dailyFiveBootstrap ? dailyFiveBootstrap.startIdx : 0
  );
  const [setCorrect, setSetCorrect] = useState<number>(() =>
    dailyFiveBootstrap ? dailyFiveBootstrap.results.filter((r) => r === true).length : 0
  );
  const [setErrors, setSetErrors] = useState<number>(() =>
    dailyFiveBootstrap ? dailyFiveBootstrap.results.filter((r) => r === false).length : 0
  );
  const [setElapsedSec, setSetElapsedSec] = useState<number>(() =>
    dailyFiveBootstrap ? dailyFiveBootstrap.elapsedSec : 0
  );
  const setStartRef = useRef<number>(0);
  const fixedSetFinishedRef = useRef<boolean>(false);

  // Daily 5 state
  const dailyFiveQueueRef = useRef<DailyFiveQuestion[]>(
    dailyFiveBootstrap ? dailyFiveBootstrap.questions : []
  );
  const dailyFiveBaseDiffRef = useRef<Difficulty>(
    dailyFiveBootstrap ? dailyFiveBootstrap.baseDifficulty : initialDifficulty
  );
  const dailyFiveVersionRef = useRef<DailyFiveVersion>(
    dailyFiveBootstrap ? dailyFiveBootstrap.version : CURRENT_DAILY_FIVE_VERSION
  );
  const [dailyFiveIsReplay, setDailyFiveIsReplay] = useState<boolean>(() =>
    Boolean(dailyFiveBootstrap?.isReplay)
  );
  const dailyFiveIsReplayRef = useRef<boolean>(Boolean(dailyFiveBootstrap?.isReplay));
  const dailyFiveOriginalRef = useRef<DailyFiveCompletion | undefined>(
    dailyFiveOriginalResult
  );
  const [dailyFiveResults, setDailyFiveResults] = useState<Array<boolean | null>>(() =>
    dailyFiveBootstrap
      ? dailyFiveBootstrap.results
      : Array.from({ length: DAILY_FIVE_COUNT }, () => null)
  );
  const dailyFiveResultsRef = useRef<Array<boolean | null>>(
    dailyFiveBootstrap
      ? [...dailyFiveBootstrap.results]
      : Array.from({ length: DAILY_FIVE_COUNT }, () => null)
  );
  const dailyFiveQuestionXpRef = useRef<number>(
    dailyFiveBootstrap ? dailyFiveBootstrap.xpEarned : 0
  );
  const dailyFiveElapsedBaseRef = useRef<number>(
    dailyFiveBootstrap ? dailyFiveBootstrap.elapsedSec * 1000 : 0
  );
  const dailyFiveTimerStartRef = useRef<number | null>(
    dailyFiveBootstrap && !document.hidden ? Date.now() : null
  );
  const dailyFivePendingFinalRef = useRef<{
    results: boolean[];
    elapsedSec: number;
  } | null>(null);

  // Session stats accumulator
  const sessionAttemptedRef = useRef<number>(0);
  const sessionCorrectRef = useRef<number>(0);
  const sessionTimesRef = useRef<number[]>([]);
  const practiceQuestionXpRef = useRef<number>(0);
  const [practiceAttempted, setPracticeAttempted] = useState<number>(0);
  const isRecoveryRef = useRef<boolean>(false);
  const hintUsedRef = useRef<boolean>(false);
  const qAccumulatedMsRef = useRef<number>(0);
  const qStartRef = useRef<number | null>(
    (initialMode === 'learn' ||
      initialMode === 'practice' ||
      initialMode === 'daily5') &&
      !document.hidden
      ? Date.now()
      : null
  );
  const timeoutRef = useRef<number | null>(null);
  const countdownTimerRef = useRef<number | null>(null);
  const chipTimerRef = useRef<number | null>(null);
  const shakeTimerRef = useRef<number | null>(null);

  const [summaryData, setSummaryData] = useState<{
    headline: string;
    subline: string;
    passed: boolean;
    accuracy: number;
    avgTime: string;
    xpEarned: number;
    isNewRecord: boolean;
    rewardAlreadyClaimed?: boolean;
    dailyFiveCorrect?: number;
    dailyFiveTime?: string;
    dailyFiveResults?: boolean[];
    dailyFiveIsReplay?: boolean;
    dailyFiveOriginalScore?: number;
    sharePayload?: SharePayload | null;
    shareUnavailableHint?: string;
  } | null>(null);

  const stateRef = useRef({
    operation,
    mode,
    difficulty,
    phase,
    pair,
    guided,
    step,
    carry,
    out,
    buf,
    misses,
    locked,
    streak,
    opLearnCount,
    questionQueue,
    queueIdx,
    setCorrect,
    setErrors,
    activeTechQuestion,
    showLessonGuide,
  });
  stateRef.current = {
    operation,
    mode,
    difficulty,
    phase,
    pair,
    guided,
    step,
    carry,
    out,
    buf,
    misses,
    locked,
    streak,
    opLearnCount,
    questionQueue,
    queueIdx,
    setCorrect,
    setErrors,
    activeTechQuestion,
    showLessonGuide,
  };

  const isEmbeddedLesson = mode === 'learn' && showLessonGuide;

  const clearTimers = useCallback(() => {
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (countdownTimerRef.current !== null) {
      clearTimeout(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (chipTimerRef.current !== null) {
      clearTimeout(chipTimerRef.current);
      chipTimerRef.current = null;
    }
    if (shakeTimerRef.current !== null) {
      clearTimeout(shakeTimerRef.current);
      shakeTimerRef.current = null;
    }
  }, []);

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

  const getDailyFiveElapsedMs = useCallback(() => {
    return (
      dailyFiveElapsedBaseRef.current +
      (dailyFiveTimerStartRef.current !== null
        ? Math.max(0, Date.now() - dailyFiveTimerStartRef.current)
        : 0)
    );
  }, []);

  const pauseDailyFiveTimer = useCallback(() => {
    if (dailyFiveTimerStartRef.current !== null) {
      dailyFiveElapsedBaseRef.current += Math.max(
        0,
        Date.now() - dailyFiveTimerStartRef.current
      );
      dailyFiveTimerStartRef.current = null;
    }
  }, []);

  const resumeDailyFiveTimer = useCallback(() => {
    if (dailyFiveTimerStartRef.current === null) {
      dailyFiveTimerStartRef.current = Date.now();
    }
  }, []);

  const finalizeDailyFive = useCallback(
    (finalResults: boolean[], elapsedSeconds: number, silent = false) => {
      if (fixedSetFinishedRef.current) return;
      fixedSetFinishedRef.current = true;
      dailyFivePendingFinalRef.current = null;
      clearTimers();
      pauseQuestionTimer();
      pauseDailyFiveTimer();
      clearDailyFiveDraft();

      const correct = finalResults.filter(Boolean).length;
      const accuracy = Math.round((correct / DAILY_FIVE_COUNT) * 100);
      const roundedElapsed = Math.max(0.2, Math.round(elapsedSeconds * 10) / 10);
      const isReplay = dailyFiveIsReplayRef.current;
      const times = sessionTimesRef.current;
      const avg =
        times.length > 0
          ? Number((times.reduce((a, b) => a + b, 0) / times.length).toFixed(2))
          : null;
      const best = times.length > 0 ? Number(Math.min(...times).toFixed(2)) : null;

      onSessionFinish({
        mode: 'daily5',
        topic: undefined,
        difficulty: dailyFiveBaseDiffRef.current,
        attempted: DAILY_FIVE_COUNT,
        correct,
        avgTimeSec: avg,
        bestTimeSec: best,
        dailyFiveCompleted: true,
        dailyFiveTimeSec: roundedElapsed,
        dailyFiveResults: finalResults,
        dailyFiveDifficulty: dailyFiveBaseDiffRef.current,
        dailyFiveIsReplay: isReplay,
        dailyFiveVersion: dailyFiveVersionRef.current,
      });

      if (!isReplay && !dailyFiveOriginalRef.current) {
        dailyFiveOriginalRef.current = {
          date: todayKey,
          difficulty: dailyFiveBaseDiffRef.current,
          score: correct,
          total: DAILY_FIVE_COUNT,
          timeSec: roundedElapsed,
          results: finalResults,
          version: dailyFiveVersionRef.current,
        };
      }

      if (silent) return;

      stateRef.current.phase = 'summary';
      stateRef.current.locked = true;
      setPhase('summary');
      setLocked(true);
      setSetElapsedSec(roundedElapsed);
      sound.play(correct >= 3 ? 'dailyClaim' : 'correct');

      const subline =
        correct === DAILY_FIVE_COUNT
          ? 'Clean sweep — every single one solved.'
          : correct === 4
          ? 'Strong finish — 4 out of 5 correct.'
          : correct === 3
          ? 'Nice work — 3 out of 5 correct.'
          : 'All 5 completed — solid warm-up practice.';

      setSummaryData({
        headline: `${correct} / ${DAILY_FIVE_COUNT}`,
        subline,
        passed: correct >= 3,
        accuracy,
        avgTime: avg !== null ? `${avg.toFixed(1)}s` : '—',
        xpEarned: isReplay ? 0 : dailyFiveQuestionXpRef.current,
        isNewRecord: !isReplay && correct === DAILY_FIVE_COUNT,
        dailyFiveCorrect: correct,
        dailyFiveTime: `${roundedElapsed.toFixed(1)}s`,
        dailyFiveResults: finalResults,
        dailyFiveIsReplay: isReplay,
        dailyFiveOriginalScore: dailyFiveOriginalRef.current?.score,
        sharePayload: buildDailyFiveSharePayload({
          dateKey: todayKey,
          score: correct,
          total: DAILY_FIVE_COUNT,
          timeSec: roundedElapsed,
          isReplay,
        }),
      });
    },
    [clearTimers, onSessionFinish, pauseDailyFiveTimer, pauseQuestionTimer, todayKey]
  );

  const flushSessionIfNeeded = useCallback(() => {
    const curMode = stateRef.current.mode;

    if (curMode === 'daily5') {
      if (!fixedSetFinishedRef.current && dailyFivePendingFinalRef.current) {
        const pending = dailyFivePendingFinalRef.current;
        finalizeDailyFive(pending.results, pending.elapsedSec, true);
        return;
      }
      if (!fixedSetFinishedRef.current && !dailyFiveIsReplayRef.current) {
        const answered = dailyFiveResultsRef.current.some((r) => r !== null);
        if (answered) {
          pauseDailyFiveTimer();
          saveDailyFiveDraft({
            date: todayKey,
            difficulty: dailyFiveBaseDiffRef.current,
            results: [...dailyFiveResultsRef.current],
            elapsedSec: Math.round((getDailyFiveElapsedMs() / 1000) * 10) / 10,
            xpEarned: dailyFiveQuestionXpRef.current,
            version: dailyFiveVersionRef.current,
          });
        }
      }
      return;
    }

    if (curMode === 'race') {
      if (!raceFinishedRef.current && stateRef.current.phase === 'playing') {
        const score = raceScoreRef.current;
        const wrong = raceWrongRef.current;
        const total = score + wrong;
        raceFinishedRef.current = true;
        if (total > 0) {
          const times = sessionTimesRef.current;
          const avg =
            times.length > 0
              ? Number((times.reduce((a, b) => a + b, 0) / times.length).toFixed(2))
              : null;
          const best = times.length > 0 ? Number(Math.min(...times).toFixed(2)) : null;
          onSessionFinish({
            mode: 'race',
            topic: stateRef.current.operation,
            difficulty: stateRef.current.difficulty,
            attempted: total,
            correct: score,
            avgTimeSec: avg,
            bestTimeSec: best,
            raceScore: score,
            abortedEarly: true,
          });
        }
        raceScoreRef.current = 0;
        raceWrongRef.current = 0;
        sessionAttemptedRef.current = 0;
        sessionCorrectRef.current = 0;
        sessionTimesRef.current = [];
      }
      return;
    }

    if (
      (curMode === 'daily' || curMode === 'challenge') &&
      !fixedSetFinishedRef.current &&
      stateRef.current.phase === 'playing' &&
      sessionAttemptedRef.current > 0
    ) {
      fixedSetFinishedRef.current = true;
      const times = sessionTimesRef.current;
      const avg =
        times.length > 0
          ? Number((times.reduce((a, b) => a + b, 0) / times.length).toFixed(2))
          : null;
      const best = times.length > 0 ? Number(Math.min(...times).toFixed(2)) : null;
      onSessionFinish({
        mode: curMode,
        topic: 'multiplication',
        difficulty: stateRef.current.difficulty,
        attempted: sessionAttemptedRef.current,
        correct: sessionCorrectRef.current,
        avgTimeSec: avg,
        bestTimeSec: best,
        abortedEarly: true,
      });
      sessionAttemptedRef.current = 0;
      sessionCorrectRef.current = 0;
      sessionTimesRef.current = [];
      return;
    }

    if (
      (curMode === 'learn' || curMode === 'practice') &&
      sessionAttemptedRef.current > 0
    ) {
      const times = sessionTimesRef.current;
      const avg =
        times.length > 0
          ? Number((times.reduce((a, b) => a + b, 0) / times.length).toFixed(2))
          : null;
      const best = times.length > 0 ? Number(Math.min(...times).toFixed(2)) : null;
      onSessionFinish({
        mode: curMode,
        topic: stateRef.current.operation,
        difficulty: stateRef.current.difficulty,
        attempted: sessionAttemptedRef.current,
        correct: sessionCorrectRef.current,
        avgTimeSec: avg,
        bestTimeSec: best,
      });
      sessionAttemptedRef.current = 0;
      sessionCorrectRef.current = 0;
      sessionTimesRef.current = [];
      practiceQuestionXpRef.current = 0;
    }
  }, [
    finalizeDailyFive,
    getDailyFiveElapsedMs,
    onSessionFinish,
    pauseDailyFiveTimer,
    todayKey,
  ]);

  useEffect(() => {
    return () => {
      clearTimers();
      flushSessionIfNeeded();
    };
  }, [clearTimers, flushSessionIfNeeded]);

  const showFloatingChip = useCallback(
    (text: string, tone: 'xp' | 'streak' | 'record') => {
      if (chipTimerRef.current !== null) clearTimeout(chipTimerRef.current);
      setFloatingChip({ id: Date.now() + Math.random(), text, tone });
      chipTimerRef.current = window.setTimeout(() => {
        setFloatingChip(null);
      }, 1250);
    },
    []
  );

  const triggerShake = useCallback((target: 'eq' | 'slots') => {
    if (shakeTimerRef.current !== null) clearTimeout(shakeTimerRef.current);
    setShakeTarget('none');
    requestAnimationFrame(() => {
      setShakeTarget(target);
      shakeTimerRef.current = window.setTimeout(() => setShakeTarget('none'), 280);
    });
  }, []);

  const loadQuestion = useCallback(
    (targetPair: [number, number], isGuided: boolean, isRecovery = false) => {
      if (timeoutRef.current !== null) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      isRecoveryRef.current = isRecovery;
      hintUsedRef.current = false;
      stateRef.current.activeTechQuestion = null;
      stateRef.current.pair = targetPair;
      stateRef.current.guided = isGuided;
      stateRef.current.step = 0;
      stateRef.current.carry = 0;
      stateRef.current.out = '';
      stateRef.current.buf = '';
      stateRef.current.misses = 0;
      stateRef.current.locked = false;
      setActiveTechQuestion(null);
      setPair(targetPair);
      setGuided(isGuided);
      setStep(0);
      setCarry(0);
      setPracticeCarry(0);
      setOut('');
      setBuf('');
      setMisses(0);
      setLocked(false);
      setSlotStatus('idle');
      setFeedback({ text: '', tone: 'neutral' });
      const canRun =
        stateRef.current.phase === 'playing' &&
        !(stateRef.current.mode === 'learn' && stateRef.current.showLessonGuide) &&
        !document.hidden;
      resetQuestionTimer(canRun);
    },
    [resetQuestionTimer]
  );

  const loadOperationQuestion = useCallback(
    (
      op: PlayableOperation,
      diff: Difficulty,
      isGuided: boolean,
      reuseOrPair?: ActiveTechQuestionState | [number, number],
      isRecovery = false
    ) => {
      if (timeoutRef.current !== null) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
      isRecoveryRef.current = isRecovery;
      hintUsedRef.current = false;
      const next =
        reuseOrPair && !Array.isArray(reuseOrPair)
          ? reuseOrPair
          : buildOperationQuestion(
              op,
              diff,
              Array.isArray(reuseOrPair) ? reuseOrPair : undefined
            );
      stateRef.current.activeTechQuestion = next;
      stateRef.current.guided = isGuided;
      stateRef.current.step = 0;
      stateRef.current.carry = 0;
      stateRef.current.out = '';
      stateRef.current.buf = '';
      stateRef.current.misses = 0;
      stateRef.current.locked = false;
      setActiveTechQuestion(next);
      setGuided(isGuided);
      setStep(0);
      setCarry(0);
      setPracticeCarry(0);
      setOut('');
      setBuf('');
      setMisses(0);
      setLocked(false);
      setSlotStatus('idle');
      setFeedback({ text: '', tone: 'neutral' });
      const canRun =
        stateRef.current.phase === 'playing' &&
        !(stateRef.current.mode === 'learn' && stateRef.current.showLessonGuide) &&
        !document.hidden;
      resetQuestionTimer(canRun);
    },
    [buildOperationQuestion, resetQuestionTimer]
  );

  const loadDailyFiveQuestion = useCallback(
    (q: DailyFiveQuestion) => {
      stateRef.current.operation = q.operation;
      stateRef.current.difficulty = q.difficulty;
      setOperation(q.operation);
      setDifficulty(q.difficulty);
      if (q.operation === 'multiplication') {
        loadQuestion([q.a, q.b], false);
      } else {
        loadOperationQuestion(q.operation, q.difficulty, false, [q.a, q.b]);
      }
    },
    [loadOperationQuestion, loadQuestion]
  );

  const advanceDailyFive = useCallback(
    (right: boolean, nextStreak: number, promptText: string, answerText: string) => {
      const cur = stateRef.current;
      stateRef.current.streak = nextStreak;
      setStreak(nextStreak);

      const nextCorrect = right ? cur.setCorrect + 1 : cur.setCorrect;
      const nextErrors = right ? cur.setErrors : cur.setErrors + 1;
      stateRef.current.setCorrect = nextCorrect;
      stateRef.current.setErrors = nextErrors;
      setSetCorrect(nextCorrect);
      setSetErrors(nextErrors);

      const nextResults = [...dailyFiveResultsRef.current];
      nextResults[cur.queueIdx] = right;
      dailyFiveResultsRef.current = nextResults;
      setDailyFiveResults(nextResults);

      setFeedback({
        text: right ? `${promptText} = ${answerText} ✓` : `${promptText} = ${answerText}`,
        tone: right ? 'ok' : 'bad',
      });

      const elapsedSec = Math.max(
        0.2,
        Math.round((getDailyFiveElapsedMs() / 1000) * 10) / 10
      );
      const nextIdx = cur.queueIdx + 1;

      if (!dailyFiveIsReplayRef.current && nextIdx < DAILY_FIVE_COUNT) {
        saveDailyFiveDraft({
          date: todayKey,
          difficulty: dailyFiveBaseDiffRef.current,
          results: nextResults,
          elapsedSec,
          xpEarned: dailyFiveQuestionXpRef.current,
          version: dailyFiveVersionRef.current,
        });
      }

      if (nextIdx >= DAILY_FIVE_COUNT) {
        const finalResults = nextResults.map((r) => Boolean(r));
        dailyFivePendingFinalRef.current = { results: finalResults, elapsedSec };
        pauseDailyFiveTimer();
        timeoutRef.current = window.setTimeout(() => {
          finalizeDailyFive(finalResults, elapsedSec);
        }, right ? 540 : 920);
      } else {
        timeoutRef.current = window.setTimeout(() => {
          const nextQ = dailyFiveQueueRef.current[nextIdx];
          if (!nextQ) return;
          stateRef.current.queueIdx = nextIdx;
          setQueueIdx(nextIdx);
          loadDailyFiveQuestion(nextQ);
        }, right ? 480 : 960);
      }
    },
    [
      finalizeDailyFive,
      getDailyFiveElapsedMs,
      loadDailyFiveQuestion,
      pauseDailyFiveTimer,
      todayKey,
    ]
  );

  const restartDailyFiveReplay = useCallback(() => {
    clearTimers();
    clearDailyFiveDraft();
    fixedSetFinishedRef.current = false;
    dailyFivePendingFinalRef.current = null;
    dailyFiveIsReplayRef.current = true;
    dailyFiveQuestionXpRef.current = 0;
    setDailyFiveIsReplay(true);

    const freshResults: Array<boolean | null> = Array.from(
      { length: DAILY_FIVE_COUNT },
      () => null
    );
    dailyFiveResultsRef.current = [...freshResults];
    setDailyFiveResults(freshResults);
    stateRef.current.queueIdx = 0;
    stateRef.current.setCorrect = 0;
    stateRef.current.setErrors = 0;
    stateRef.current.phase = 'playing';
    setQueueIdx(0);
    setSetCorrect(0);
    setSetErrors(0);
    setSummaryData(null);

    dailyFiveElapsedBaseRef.current = 0;
    dailyFiveTimerStartRef.current = !document.hidden ? Date.now() : null;
    setSetElapsedSec(0);
    sessionAttemptedRef.current = 0;
    sessionCorrectRef.current = 0;
    sessionTimesRef.current = [];
    setPhase('playing');

    const firstQ = dailyFiveQueueRef.current[0];
    if (firstQ) {
      loadDailyFiveQuestion(firstQ);
    }
  }, [clearTimers, loadDailyFiveQuestion]);

  const nextFreeQuestion = useCallback(
    (
      targetOp: PlayableOperation,
      targetMode: PlayMode,
      targetDiff: Difficulty,
      lessonIdx: number
    ) => {
      if (targetOp !== 'multiplication') {
        const starters =
          targetOp === 'addition'
            ? FIRST_ADD_LESSONS
            : targetOp === 'subtraction'
            ? FIRST_SUB_LESSONS
            : targetOp === 'division'
            ? FIRST_DIV_LESSONS
            : FIRST_PCT_LESSONS;
        const starterPair =
          targetMode === 'learn' && lessonIdx < starters.length
            ? starters[lessonIdx]
            : undefined;
        loadOperationQuestion(
          targetOp,
          targetDiff,
          targetMode === 'learn',
          starterPair
        );
        return;
      }

      const [prevA, prevB] = stateRef.current.pair;
      const nextPair =
        targetMode === 'learn' && lessonIdx < FIRST_LESSONS.length
          ? FIRST_LESSONS[lessonIdx]
          : pickNextMulPair(targetDiff, prevA, prevB, targetMode === 'practice');
      loadQuestion(nextPair, targetMode === 'learn');
    },
    [loadOperationQuestion, loadQuestion, pickNextMulPair]
  );

  const finishRace = useCallback(() => {
    if (raceFinishedRef.current) return;
    raceFinishedRef.current = true;
    racePausedRef.current = false;
    racePauseStartRef.current = null;
    racePausedPhaseRef.current = null;
    racePendingAdvanceRef.current = false;
    setRacePaused(false);
    clearTimers();
    pauseQuestionTimer();
    stateRef.current.phase = 'summary';
    stateRef.current.locked = true;
    setPhase('summary');
    setLocked(true);

    const score = raceScoreRef.current;
    const wrong = raceWrongRef.current;
    const total = score + wrong;
    const accuracy = total > 0 ? Math.round((score / total) * 100) : 0;
    const times = sessionTimesRef.current;
    const avg =
      times.length > 0
        ? Number((times.reduce((a, b) => a + b, 0) / times.length).toFixed(2))
        : null;
    const best = times.length > 0 ? Number(Math.min(...times).toFixed(2)) : null;

    const result = onSessionFinish({
      mode: 'race',
      topic: stateRef.current.operation,
      difficulty: stateRef.current.difficulty,
      attempted: total,
      correct: score,
      avgTimeSec: avg,
      bestTimeSec: best,
      raceScore: score,
    });

    if (result.isNewRecord && score > 0) {
      sound.play('record');
    } else {
      sound.play('raceEnd');
    }

    const opLabel =
      OPERATION_OPTIONS.find((o) => o.id === stateRef.current.operation)?.label ??
      'Multiplication';

    setSummaryData({
      headline: String(score),
      subline: `${
        result.isNewRecord && score > 0 ? 'New Personal Best! ' : ''
      }${total > 0 ? `${accuracy}% accuracy` : 'No answers submitted'} · ${opLabel} (${
        DIFFICULTY_LABELS[stateRef.current.difficulty]
      }).`,
      passed: score > 0,
      accuracy,
      avgTime: avg !== null ? `${avg.toFixed(1)}s` : '—',
      xpEarned: raceQuestionXpRef.current + result.xpGained,
      isNewRecord: result.isNewRecord && score > 0,
      sharePayload:
        total > 0
          ? buildRaceSharePayload({
              dateKey: todayKey,
              operation: stateRef.current.operation,
              difficulty: stateRef.current.difficulty,
              score,
              attempted: total,
              avgTimeSec: avg,
              isNewRecord: result.isNewRecord && score > 0,
              durationSec: 60,
            })
          : null,
    });
  }, [clearTimers, onSessionFinish, pauseQuestionTimer, todayKey]);

  const finishPracticeSession = useCallback(() => {
    const cur = stateRef.current;
    if (cur.mode !== 'practice' || cur.phase !== 'playing') return;
    const attempted = sessionAttemptedRef.current;
    if (attempted <= 0) return;

    clearTimers();
    pauseQuestionTimer();
    const correct = sessionCorrectRef.current;
    const accuracy = Math.round((correct / attempted) * 100);
    const times = sessionTimesRef.current;
    const avg =
      times.length > 0
        ? Number((times.reduce((a, b) => a + b, 0) / times.length).toFixed(2))
        : null;
    const best = times.length > 0 ? Number(Math.min(...times).toFixed(2)) : null;
    const xpEarned = practiceQuestionXpRef.current;

    // Reset counters immediately so unmount/exit flush never writes a duplicate session
    sessionAttemptedRef.current = 0;
    sessionCorrectRef.current = 0;
    sessionTimesRef.current = [];
    practiceQuestionXpRef.current = 0;
    isRecoveryRef.current = false;
    hintUsedRef.current = false;
    setPracticeAttempted(0);
    setPracticeCarry(0);
    setFeedback({ text: '', tone: 'neutral' });

    const res = onSessionFinish({
      mode: 'practice',
      topic: cur.operation,
      difficulty: cur.difficulty,
      attempted,
      correct,
      avgTimeSec: avg,
      bestTimeSec: best,
    });

    stateRef.current.phase = 'summary';
    stateRef.current.locked = true;
    setPhase('summary');
    setLocked(true);
    sound.play('correct');

    const opLabel =
      OPERATION_OPTIONS.find((o) => o.id === cur.operation)?.label ?? 'Multiplication';
    const canShare = attempted >= MIN_PRACTICE_SHARE_ATTEMPTS;

    setSummaryData({
      headline: `${correct} / ${attempted}`,
      subline: `${opLabel} · ${DIFFICULTY_LABELS[cur.difficulty]} Practice`,
      passed: accuracy >= 60,
      accuracy,
      avgTime: avg !== null ? `${avg.toFixed(1)}s` : '—',
      xpEarned: xpEarned + res.xpGained,
      isNewRecord: false,
      sharePayload: canShare
        ? buildPracticeSharePayload({
            dateKey: todayKey,
            operation: cur.operation,
            difficulty: cur.difficulty,
            correct,
            attempted,
            avgTimeSec: avg,
          })
        : null,
      shareUnavailableHint: canShare
        ? undefined
        : `Solve at least ${MIN_PRACTICE_SHARE_ATTEMPTS} questions in a session to share your result.`,
    });
  }, [clearTimers, onSessionFinish, pauseQuestionTimer, todayKey]);

  const restartPracticeSession = useCallback(() => {
    clearTimers();
    sessionAttemptedRef.current = 0;
    sessionCorrectRef.current = 0;
    sessionTimesRef.current = [];
    practiceQuestionXpRef.current = 0;
    isRecoveryRef.current = false;
    hintUsedRef.current = false;
    setPracticeAttempted(0);
    setPracticeCarry(0);
    setLastSolveStr(null);
    setSummaryData(null);
    stateRef.current.phase = 'playing';
    setPhase('playing');
    const cur = stateRef.current;
    nextFreeQuestion(cur.operation, 'practice', cur.difficulty, cur.opLearnCount[cur.operation]);
  }, [clearTimers, nextFreeQuestion]);

  const finishFixedSet = useCallback(
    (
      finalCorrect: number,
      finalErrors: number,
      elapsedSeconds: number,
      abortedEarly = false
    ) => {
      if (fixedSetFinishedRef.current) return;
      fixedSetFinishedRef.current = true;
      clearTimers();
      pauseQuestionTimer();
      stateRef.current.phase = 'summary';
      stateRef.current.locked = true;
      setPhase('summary');
      setLocked(true);

      const curMode = stateRef.current.mode;
      const totalQ =
        curMode === 'daily'
          ? dailyConfig.questionCount
          : rotatingChallenge?.questionCount ?? 5;
      const attempted = finalCorrect + finalErrors;
      const accuracy = attempted > 0 ? Math.round((finalCorrect / attempted) * 100) : 0;
      const times = sessionTimesRef.current;
      const avg =
        times.length > 0
          ? Number((times.reduce((a, b) => a + b, 0) / times.length).toFixed(2))
          : null;
      const best = times.length > 0 ? Number(Math.min(...times).toFixed(2)) : null;

      let passed = false;
      let headline = `${finalCorrect} / ${totalQ}`;
      let subline = '';

      if (curMode === 'daily') {
        passed = !abortedEarly && finalCorrect >= Math.ceil(totalQ * 0.6);
        const perfect = finalErrors === 0 && finalCorrect === totalQ;
        subline = perfect
          ? `Perfect Daily run in ${elapsedSeconds.toFixed(1)}s!`
          : `Completed in ${elapsedSeconds.toFixed(1)}s · ${accuracy}% accuracy.`;
        const res = onSessionFinish({
          mode: 'daily',
          topic: 'multiplication',
          difficulty: dailyConfig.difficulty,
          attempted,
          correct: finalCorrect,
          avgTimeSec: avg,
          bestTimeSec: best,
          dailyCompleted: passed,
          dailyPerfect: perfect,
          dailyTimeSec: elapsedSeconds,
        });
        sound.play(passed ? 'dailyClaim' : 'raceEnd');
        setSummaryData({
          headline,
          subline,
          passed,
          accuracy,
          avgTime: avg !== null ? `${avg.toFixed(1)}s` : '—',
          xpEarned: res.xpGained,
          isNewRecord: perfect,
          rewardAlreadyClaimed: res.rewardAlreadyClaimed,
        });
        return;
      }

      if (rotatingChallenge) {
        if (rotatingChallenge.id === 'accuracy') {
          const targetAccuracy = rotatingChallenge.targetAccuracy ?? 88;
          passed =
            !abortedEarly &&
            attempted === totalQ &&
            accuracy >= targetAccuracy;
          subline = passed
            ? `${accuracy}% accuracy achieved!`
            : `Reached ${accuracy}% (target ${targetAccuracy}%).`;
        } else if (rotatingChallenge.id === 'speed') {
          passed =
            !abortedEarly &&
            finalCorrect === totalQ &&
            elapsedSeconds <= (rotatingChallenge.targetSeconds ?? 35);
          headline = `${elapsedSeconds.toFixed(1)}s`;
          subline = passed
            ? `Finished under the ${rotatingChallenge.targetSeconds}s target!`
            : `Needed under ${rotatingChallenge.targetSeconds}s (got ${elapsedSeconds.toFixed(1)}s).`;
        } else {
          passed = !abortedEarly && finalErrors === 0 && finalCorrect === totalQ;
          subline = passed
            ? `Flawless ${totalQ}-question streak in ${elapsedSeconds.toFixed(1)}s!`
            : `Clean run ended after ${finalCorrect} ${finalCorrect === 1 ? 'solve' : 'solves'}.`;
        }

        const res = onSessionFinish({
          mode: 'challenge',
          topic: 'multiplication',
          difficulty: rotatingChallenge.difficulty,
          attempted,
          correct: finalCorrect,
          avgTimeSec: avg,
          bestTimeSec: best,
          challengeCompletedId: passed ? rotatingChallenge.id : undefined,
          challengeXpReward: rotatingChallenge.xpReward,
        });
        sound.play(passed ? 'challenge' : 'raceEnd');
        setSummaryData({
          headline,
          subline,
          passed,
          accuracy,
          avgTime: avg !== null ? `${avg.toFixed(1)}s` : '—',
          xpEarned: res.xpGained,
          isNewRecord: passed,
          rewardAlreadyClaimed: res.rewardAlreadyClaimed,
        });
      }
    },
    [clearTimers, dailyConfig, onSessionFinish, pauseQuestionTimer, rotatingChallenge]
  );

  const runRaceCountdownFrom = useCallback(
    (startStep: number, isFreshStart: boolean) => {
      if (countdownTimerRef.current !== null) {
        clearTimeout(countdownTimerRef.current);
        countdownTimerRef.current = null;
      }

      const startPlaying = () => {
        if (racePausedRef.current || raceFinishedRef.current || document.hidden) {
          racePausedPhaseRef.current = 'countdown';
          raceCountdownStepRef.current = 1;
          return;
        }
        sound.play('raceStart');
        if (isFreshStart) {
          raceScoreRef.current = 0;
          raceWrongRef.current = 0;
          raceQuestionXpRef.current = 0;
          setRaceScore(0);
          setRaceWrong(0);
          setRaceLeftMs(60000);
          racePausedRemainingMsRef.current = 60000;
          sessionAttemptedRef.current = 0;
          sessionCorrectRef.current = 0;
          sessionTimesRef.current = [];
          raceEndRef.current = getMonotonicNow() + 60000;
          stateRef.current.phase = 'playing';
          setPhase('playing');
          const curOp = stateRef.current.operation;
          if (curOp === 'multiplication') {
            recentMulKeysRef.current = new Set();
            loadQuestion(pickNextMulPair(stateRef.current.difficulty), false);
          } else {
            recentTechKeysRef.current = new Set();
            loadOperationQuestion(curOp, stateRef.current.difficulty, false);
          }
        } else {
          // Resuming after pausing during the initial 3-2-1 countdown.
          const freshRemaining = 60000;
          setRaceLeftMs(freshRemaining);
          racePausedRemainingMsRef.current = freshRemaining;
          raceEndRef.current = getMonotonicNow() + freshRemaining;
          stateRef.current.phase = 'playing';
          setPhase('playing');
          const curOp = stateRef.current.operation;
          if (curOp === 'multiplication') {
            recentMulKeysRef.current = new Set();
            loadQuestion(pickNextMulPair(stateRef.current.difficulty), false);
          } else {
            recentTechKeysRef.current = new Set();
            loadOperationQuestion(curOp, stateRef.current.difficulty, false);
          }
        }
      };

      const stepCountdown = (val: number) => {
        if (racePausedRef.current || raceFinishedRef.current || document.hidden) {
          racePausedPhaseRef.current = 'countdown';
          raceCountdownStepRef.current = Math.max(1, val);
          return;
        }
        raceCountdownStepRef.current = val;
        stateRef.current.phase = 'countdown';
        setPhase('countdown');
        setCountdownVal(val);
        sound.play('countdown');

        countdownTimerRef.current = window.setTimeout(() => {
          countdownTimerRef.current = null;
          if (val > 1) {
            stepCountdown(val - 1);
          } else {
            startPlaying();
          }
        }, 500);
      };

      stepCountdown(Math.min(3, Math.max(1, startStep)));
    },
    [loadOperationQuestion, loadQuestion, pickNextMulPair]
  );

  const startRaceWithCountdown = useCallback(() => {
    clearTimers();
    raceFinishedRef.current = false;
    racePausedRef.current = false;
    racePauseStartRef.current = null;
    racePausedRemainingMsRef.current = 60000;
    racePausedPhaseRef.current = null;
    raceCountdownStepRef.current = 3;
    racePendingAdvanceRef.current = false;
    setRacePaused(false);
    raceQuestionXpRef.current = 0;
    isRecoveryRef.current = false;
    hintUsedRef.current = false;
    setSummaryData(null);
    runRaceCountdownFrom(3, true);
  }, [clearTimers, runRaceCountdownFrom]);

  const pauseRace = useCallback(() => {
    if (stateRef.current.mode !== 'race' || raceFinishedRef.current) return;
    const curPhase = stateRef.current.phase;
    if (curPhase !== 'countdown' && curPhase !== 'playing') return;

    // Stop ambient/ticking audio whenever paused.
    sound.stopAmbientLoop();

    if (racePausedRef.current) return;
    const now = getMonotonicNow();
    racePausedRef.current = true;
    racePauseStartRef.current = now;
    racePausedPhaseRef.current = curPhase;
    setRacePaused(true);

    if (countdownTimerRef.current !== null) {
      clearTimeout(countdownTimerRef.current);
      countdownTimerRef.current = null;
    }
    if (timeoutRef.current !== null) {
      clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
      if (curPhase === 'playing') {
        racePendingAdvanceRef.current = true;
      }
    }
    if (curPhase === 'playing') {
      const frozenMs = Math.max(0, raceEndRef.current - now);
      racePausedRemainingMsRef.current = frozenMs;
      setRaceLeftMs(frozenMs);
      pauseQuestionTimer();
    }
  }, [pauseQuestionTimer]);

  const resumeRace = useCallback(() => {
    if (
      !racePausedRef.current ||
      raceFinishedRef.current ||
      stateRef.current.mode !== 'race'
    ) {
      return;
    }
    const pausedPhase = racePausedPhaseRef.current ?? stateRef.current.phase;
    const resumeNow = getMonotonicNow();
    const hiddenDuration =
      racePauseStartRef.current !== null
        ? Math.max(0, resumeNow - racePauseStartRef.current)
        : 0;

    racePauseStartRef.current = null;
    racePausedPhaseRef.current = null;
    racePausedRef.current = false;
    setRacePaused(false);
    sound.play('tap');

    if (pausedPhase === 'countdown') {
      runRaceCountdownFrom(raceCountdownStepRef.current, false);
      return;
    }

    // Extend raceEndRef by the exact monotonic hidden duration and clamp >= 0.
    const nextEnd = raceEndRef.current + hiddenDuration;
    const remainingMs = Math.max(
      0,
      Math.min(racePausedRemainingMsRef.current, nextEnd - resumeNow)
    );
    raceEndRef.current = resumeNow + remainingMs;
    racePausedRemainingMsRef.current = remainingMs;
    setRaceLeftMs(remainingMs);

    if (remainingMs <= 0) {
      finishRace();
      return;
    }

    if (racePendingAdvanceRef.current) {
      racePendingAdvanceRef.current = false;
      const curOp = stateRef.current.operation;
      if (curOp === 'multiplication') {
        loadQuestion(
          pickNextMulPair(
            stateRef.current.difficulty,
            stateRef.current.pair[0],
            stateRef.current.pair[1]
          ),
          false
        );
      } else {
        loadOperationQuestion(curOp, stateRef.current.difficulty, false);
      }
    } else if (!stateRef.current.locked) {
      resumeQuestionTimer();
    }
  }, [
    finishRace,
    loadOperationQuestion,
    loadQuestion,
    pickNextMulPair,
    resumeQuestionTimer,
    runRaceCountdownFrom,
  ]);

  const startFixedSet = useCallback(
    (targetMode: 'daily' | 'challenge') => {
      clearTimers();
      fixedSetFinishedRef.current = false;
      setSummaryData(null);

      const seed =
        targetMode === 'daily'
          ? `daily-${todayKey}`
          : `challenge-${todayKey}-${rotatingChallenge?.id ?? 'accuracy'}`;
      const diff =
        targetMode === 'daily'
          ? dailyConfig.difficulty
          : rotatingChallenge?.difficulty ?? 1;
      const count =
        targetMode === 'daily'
          ? dailyConfig.questionCount
          : rotatingChallenge?.questionCount ?? 6;

      const qs = pickSeededQuestions(seed, diff, count);
      stateRef.current.difficulty = diff;
      stateRef.current.questionQueue = qs;
      stateRef.current.queueIdx = 0;
      stateRef.current.setCorrect = 0;
      stateRef.current.setErrors = 0;
      stateRef.current.phase = 'playing';
      setDifficulty(diff);
      setQuestionQueue(qs);
      setQueueIdx(0);
      setSetCorrect(0);
      setSetErrors(0);
      setSetElapsedSec(0);
      sessionAttemptedRef.current = 0;
      sessionCorrectRef.current = 0;
      sessionTimesRef.current = [];
      setStartRef.current = Date.now();
      setPhase('playing');
      sound.play('raceStart');
      loadQuestion(qs[0], false);
    },
    [clearTimers, dailyConfig, loadQuestion, rotatingChallenge, todayKey]
  );

  // Pause/resume active question timer when Guide is open, question is locked, or tab is hidden
  useEffect(() => {
    const shouldRun = phase === 'playing' && !isEmbeddedLesson && !locked;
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
      if (stateRef.current.mode === 'practice') {
        setElapsedDisplay((getElapsedMs() / 1000).toFixed(1));
      }
    };

    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      pauseQuestionTimer();
    };
  }, [
    getElapsedMs,
    isEmbeddedLesson,
    locked,
    pauseQuestionTimer,
    phase,
    resumeQuestionTimer,
  ]);

  // Pause/resume Daily 5 elapsed timer with visibility and active phase
  useEffect(() => {
    if (mode !== 'daily5' || phase !== 'playing') {
      pauseDailyFiveTimer();
      return;
    }
    const syncVisibility = () => {
      if (document.hidden) {
        pauseDailyFiveTimer();
      } else {
        resumeDailyFiveTimer();
      }
      setSetElapsedSec(getDailyFiveElapsedMs() / 1000);
    };
    syncVisibility();
    document.addEventListener('visibilitychange', syncVisibility);
    return () => {
      document.removeEventListener('visibilitychange', syncVisibility);
      pauseDailyFiveTimer();
    };
  }, [getDailyFiveElapsedMs, mode, pauseDailyFiveTimer, phase, resumeDailyFiveTimer]);

  // Pause Race monotonically whenever the page/app is hidden (tab switch, screen off, etc.).
  // Never auto-resume on return — wait for the player to tap Resume.
  useEffect(() => {
    if (mode !== 'race' || (phase !== 'countdown' && phase !== 'playing')) return;
    const handleVisibilityOrHide = () => {
      if (document.hidden) {
        pauseRace();
      } else if (racePausedRef.current) {
        // Keep ambient/ticking audio stopped while paused overlay is displayed.
        sound.stopAmbientLoop();
      }
    };
    const handlePageHide = () => pauseRace();
    document.addEventListener('visibilitychange', handleVisibilityOrHide);
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrHide);
      window.removeEventListener('pagehide', handlePageHide);
    };
  }, [mode, pauseRace, phase]);

  // Live ticker for Practice stopwatch, Race countdown bar, and Fixed-set clock
  useEffect(() => {
    if (phase !== 'playing' || isEmbeddedLesson) return;

    const timer = window.setInterval(() => {
      const cur = stateRef.current;
      if (cur.mode === 'practice' && !cur.locked && !document.hidden) {
        setElapsedDisplay((getElapsedMs() / 1000).toFixed(1));
      } else if (cur.mode === 'race') {
        if (racePausedRef.current || document.hidden) {
          if (document.hidden) pauseRace();
          return;
        }
        const left = Math.max(0, raceEndRef.current - getMonotonicNow());
        racePausedRemainingMsRef.current = left;
        setRaceLeftMs(left);
        if (left <= 0) {
          finishRace();
        }
      } else if (cur.mode === 'daily5') {
        setSetElapsedSec(getDailyFiveElapsedMs() / 1000);
      } else if (cur.mode === 'daily' || cur.mode === 'challenge') {
        setSetElapsedSec((Date.now() - setStartRef.current) / 1000);
      }
    }, 80);

    return () => clearInterval(timer);
  }, [phase, finishRace, getDailyFiveElapsedMs, getElapsedMs, isEmbeddedLesson, pauseRace]);

  const handleOperationSwitch = (nextOp: PlayableOperation) => {
    if (nextOp === operation || isFixedChallengeMode) return;
    sound.play('tap');
    flushSessionIfNeeded();
    clearTimers();
    pauseQuestionTimer();
    raceFinishedRef.current = true;
    racePausedRef.current = false;
    racePauseStartRef.current = null;
    racePausedPhaseRef.current = null;
    racePendingAdvanceRef.current = false;
    setRacePaused(false);
    raceQuestionXpRef.current = 0;
    practiceQuestionXpRef.current = 0;
    setPracticeAttempted(0);
    isRecoveryRef.current = false;
    hintUsedRef.current = false;
    stateRef.current.operation = nextOp;
    stateRef.current.showLessonGuide = false;
    setOperation(nextOp);
    onOperationChange(nextOp);
    recentTechKeysRef.current = new Set();
    recentMulKeysRef.current = new Set();
    setShowLessonGuide(false);
    setLastSolveStr(null);
    setPracticeCarry(0);
    setSummaryData(null);

    if (mode === 'race') {
      stateRef.current.phase = 'intro';
      setPhase('intro');
    } else if (mode === 'learn' || mode === 'practice') {
      stateRef.current.phase = 'playing';
      setPhase('playing');
      nextFreeQuestion(nextOp, mode, difficulty, opLearnCount[nextOp]);
    }
  };

  const handleModeSwitch = (nextMode: PlayMode) => {
    if (nextMode === mode) return;
    sound.play('tap');
    flushSessionIfNeeded();
    clearTimers();
    pauseQuestionTimer();
    raceFinishedRef.current = true;
    racePausedRef.current = false;
    racePauseStartRef.current = null;
    racePausedPhaseRef.current = null;
    racePendingAdvanceRef.current = false;
    setRacePaused(false);
    raceQuestionXpRef.current = 0;
    practiceQuestionXpRef.current = 0;
    setPracticeAttempted(0);
    isRecoveryRef.current = false;
    hintUsedRef.current = false;
    recentMulKeysRef.current = new Set();
    stateRef.current.mode = nextMode;
    stateRef.current.showLessonGuide = false;
    setMode(nextMode);
    setShowLessonGuide(false);
    setLastSolveStr(null);
    setPracticeCarry(0);
    setSummaryData(null);

    if (nextMode === 'race') {
      stateRef.current.phase = 'intro';
      setPhase('intro');
    } else if (nextMode === 'learn' || nextMode === 'practice') {
      stateRef.current.phase = 'playing';
      setPhase('playing');
      nextFreeQuestion(operation, nextMode, difficulty, opLearnCount[operation]);
    }
  };

  const handleDifficultyCycle = () => {
    const activeMode = stateRef.current.mode;
    const activePhase = stateRef.current.phase;
    if (
      (activeMode === 'race' &&
        (activePhase === 'countdown' || activePhase === 'playing')) ||
      (mode === 'race' && (phase === 'countdown' || phase === 'playing'))
    ) {
      return;
    }
    sound.play('tap');
    flushSessionIfNeeded();
    practiceQuestionXpRef.current = 0;
    setPracticeAttempted(0);
    const nextDiff = ((difficulty + 1) % 3) as Difficulty;
    recentMulKeysRef.current = new Set();
    recentTechKeysRef.current = new Set();
    stateRef.current.difficulty = nextDiff;
    setDifficulty(nextDiff);
    onDifficultyChange(nextDiff);
    setLastSolveStr(null);
    setPracticeCarry(0);

    if (mode === 'practice' || mode === 'learn') {
      setSummaryData(null);
      stateRef.current.phase = 'playing';
      setPhase('playing');
      nextFreeQuestion(operation, mode, nextDiff, opLearnCount[operation]);
    }
  };

  // Classic Crosswise finishQuestion (Multiplication)
  const finishQuestion = useCallback(
    (right: boolean, submittedAnswer?: string) => {
      const cur = stateRef.current;
      if (cur.locked) return;
      stateRef.current.locked = true;
      const [a, b] = cur.pair;
      const elapsedSec = Math.max(0.2, getElapsedMs() / 1000);
      pauseQuestionTimer();

      setLocked(true);
      setSlotStatus(right ? 'ok' : 'bad');
      if (!right) triggerShake('slots');

      const isRecovery = cur.mode === 'practice' && isRecoveryRef.current;
      const guidedUsed =
        cur.guided || cur.mode === 'learn' || hintUsedRef.current || isRecovery;
      const nextLesson =
        right && cur.mode === 'learn'
          ? cur.opLearnCount.multiplication + 1
          : cur.opLearnCount.multiplication;

      if (!isRecovery) {
        sessionAttemptedRef.current += 1;
        if (cur.mode === 'practice') {
          setPracticeAttempted(sessionAttemptedRef.current);
        }
        if (right) {
          sessionCorrectRef.current += 1;
          sessionTimesRef.current.push(elapsedSec);
        }
      }

      const nextStreak =
        cur.mode === 'learn' || (cur.mode === 'daily5' && dailyFiveIsReplayRef.current)
          ? cur.streak
          : right && !guidedUsed
          ? cur.streak + 1
          : 0;

      const rewardInfo = onQuestionResult({
        mode: cur.mode,
        difficulty: cur.difficulty,
        correct: right,
        guidedUsed,
        isRecovery,
        timeSec: elapsedSec,
        streakAfter: nextStreak,
        challengeId: rotatingChallenge?.id,
        a,
        b,
        questionKey: `${a}x${b}`,
        questionPrompt: `${a} × ${b}`,
        correctAnswer: a * b,
        userAnswer: submittedAnswer,
        techniqueId: 'crosswise-2digit',
        topic: 'multiplication',
        lessonCompletedNow:
          cur.mode === 'learn' && right && nextLesson >= FIRST_LESSONS.length,
      });

      if (cur.mode === 'race' && rewardInfo.xpGained > 0) {
        raceQuestionXpRef.current += rewardInfo.xpGained;
      }
      if (cur.mode === 'practice' && rewardInfo.xpGained > 0) {
        practiceQuestionXpRef.current += rewardInfo.xpGained;
      }
      if (cur.mode === 'daily5' && rewardInfo.xpGained > 0) {
        dailyFiveQuestionXpRef.current += rewardInfo.xpGained;
      }

      if (right) {
        if (rewardInfo.isNewFastest && cur.mode !== 'learn') {
          sound.play('record');
          showFloatingChip(`Fastest! ${elapsedSec.toFixed(1)}s`, 'record');
        } else if (rewardInfo.streakMilestone) {
          sound.play('streak');
          showFloatingChip(`${rewardInfo.streakMilestone} Streak!`, 'streak');
        } else {
          sound.play('correct');
          if (rewardInfo.xpGained > 0 && cur.mode !== 'race') {
            showFloatingChip(`+${rewardInfo.xpGained} XP`, 'xp');
          }
        }
      } else {
        sound.play('incorrect');
      }

      if (cur.mode === 'race') {
        stateRef.current.streak = nextStreak;
        setStreak(nextStreak);
        if (right) {
          raceScoreRef.current += 1;
          setRaceScore(raceScoreRef.current);
          setFeedback({ text: '+1', tone: 'ok' });
        } else {
          raceWrongRef.current += 1;
          setRaceWrong(raceWrongRef.current);
          raceEndRef.current -= 3000;
          const leftNow = Math.max(0, raceEndRef.current - getMonotonicNow());
          racePausedRemainingMsRef.current = leftNow;
          setRaceLeftMs(leftNow);
          setFeedback({ text: `${a} × ${b} = ${a * b} · -3s`, tone: 'bad' });
          if (leftNow <= 0) {
            finishRace();
            return;
          }
        }

        timeoutRef.current = window.setTimeout(() => {
          timeoutRef.current = null;
          if (racePausedRef.current || document.hidden) {
            racePendingAdvanceRef.current = true;
            return;
          }
          if (raceEndRef.current - getMonotonicNow() > 0 && !raceFinishedRef.current) {
            loadQuestion(pickNextMulPair(cur.difficulty, a, b), false);
          }
        }, right ? 260 : 1150);
        return;
      }

      if (cur.mode === 'daily5') {
        advanceDailyFive(right, nextStreak, `${a} × ${b}`, String(a * b));
        return;
      }

      if (cur.mode === 'daily' || cur.mode === 'challenge') {
        stateRef.current.streak = nextStreak;
        setStreak(nextStreak);
        const nextCorrect = right ? cur.setCorrect + 1 : cur.setCorrect;
        const nextErrors = right ? cur.setErrors : cur.setErrors + 1;
        stateRef.current.setCorrect = nextCorrect;
        stateRef.current.setErrors = nextErrors;
        setSetCorrect(nextCorrect);
        setSetErrors(nextErrors);

        const isStrictNoError =
          cur.mode === 'challenge' &&
          (rotatingChallenge?.id === 'no_mistake' ||
            rotatingChallenge?.id === 'streak_surge');

        setFeedback({
          text: right ? `${a} × ${b} = ${a * b} ✓` : `${a} × ${b} = ${a * b}`,
          tone: right ? 'ok' : 'bad',
        });

        const totalElapsed = (Date.now() - setStartRef.current) / 1000;

        if (!right && isStrictNoError) {
          timeoutRef.current = window.setTimeout(() => {
            finishFixedSet(nextCorrect, nextErrors, totalElapsed, true);
          }, 900);
          return;
        }

        const nextIdx = cur.queueIdx + 1;
        if (nextIdx >= cur.questionQueue.length) {
          timeoutRef.current = window.setTimeout(() => {
            finishFixedSet(
              nextCorrect,
              nextErrors,
              (Date.now() - setStartRef.current) / 1000,
              false
            );
          }, right ? 580 : 950);
        } else {
          timeoutRef.current = window.setTimeout(() => {
            stateRef.current.queueIdx = nextIdx;
            setQueueIdx(nextIdx);
            loadQuestion(cur.questionQueue[nextIdx], false);
          }, right ? 520 : 1050);
        }
        return;
      }

      // Learn or Practice mode
      if (right) {
        if (cur.mode === 'learn') {
          const nextCounts = { ...cur.opLearnCount, multiplication: nextLesson };
          stateRef.current.opLearnCount = nextCounts;
          setOpLearnCount(nextCounts);
          setFeedback({
            text:
              nextLesson === FIRST_LESSONS.length
                ? 'Core method complete! Try Practice next.'
                : `${a} × ${b} = ${a * b} ✓`,
            tone: 'ok',
          });
          timeoutRef.current = window.setTimeout(() => {
            nextFreeQuestion('multiplication', 'learn', cur.difficulty, nextLesson);
          }, 1350);
        } else {
          if (!guidedUsed && !isRecovery) {
            stateRef.current.streak = nextStreak;
            setStreak(nextStreak);
            setLastSolveStr(`${elapsedSec.toFixed(1)}s`);
          } else {
            stateRef.current.streak = 0;
            setStreak(0);
            setLastSolveStr(null);
          }
          isRecoveryRef.current = false;
          setFeedback({ text: `${a} × ${b} = ${a * b} ✓`, tone: 'ok' });
          timeoutRef.current = window.setTimeout(() => {
            nextFreeQuestion(
              'multiplication',
              'practice',
              cur.difficulty,
              cur.opLearnCount.multiplication
            );
          }, 760);
        }
      } else {
        if (cur.mode !== 'learn') {
          stateRef.current.streak = 0;
          setStreak(0);
        }
        setFeedback({ text: 'Not quite. Follow the steps.', tone: 'bad' });
        timeoutRef.current = window.setTimeout(() => {
          loadQuestion([a, b], true, true);
        }, 980);
      }
    },
    [
      advanceDailyFive,
      finishFixedSet,
      finishRace,
      getElapsedMs,
      loadQuestion,
      nextFreeQuestion,
      onQuestionResult,
      pauseQuestionTimer,
      pickNextMulPair,
      rotatingChallenge,
      showFloatingChip,
      triggerShake,
    ]
  );

  // Addition / Subtraction finish handler (mirrors Crosswise flow)
  const finishOperationQuestion = useCallback(
    (right: boolean, submittedAnswer?: string) => {
      const cur = stateRef.current;
      if (cur.locked || cur.operation === 'multiplication' || !cur.activeTechQuestion) return;
      stateRef.current.locked = true;

      const { technique, question } = cur.activeTechQuestion;
      const elapsedSec = Math.max(0.2, getElapsedMs() / 1000);
      pauseQuestionTimer();

      setLocked(true);
      setSlotStatus(right ? 'ok' : 'bad');
      if (!right) triggerShake('slots');

      const isRecovery = cur.mode === 'practice' && isRecoveryRef.current;
      const guidedUsed =
        cur.guided || cur.mode === 'learn' || hintUsedRef.current || isRecovery;

      if (!isRecovery) {
        sessionAttemptedRef.current += 1;
        if (cur.mode === 'practice') {
          setPracticeAttempted(sessionAttemptedRef.current);
        }
        if (right) {
          sessionCorrectRef.current += 1;
          sessionTimesRef.current.push(elapsedSec);
        }
      }

      const nextStreak =
        cur.mode === 'learn' || (cur.mode === 'daily5' && dailyFiveIsReplayRef.current)
          ? cur.streak
          : right && !guidedUsed
          ? cur.streak + 1
          : 0;
      const starterLen =
        cur.operation === 'addition'
          ? FIRST_ADD_LESSONS.length
          : cur.operation === 'subtraction'
          ? FIRST_SUB_LESSONS.length
          : cur.operation === 'division'
          ? FIRST_DIV_LESSONS.length
          : FIRST_PCT_LESSONS.length;
      const nextLearnCount = cur.opLearnCount[cur.operation] + (right && cur.mode === 'learn' ? 1 : 0);

      const rewardInfo = onQuestionResult({
        mode: cur.mode,
        difficulty: cur.difficulty,
        correct: right,
        guidedUsed,
        isRecovery,
        timeSec: elapsedSec,
        streakAfter: nextStreak,
        a: question.operands[0],
        b: question.operands[1],
        questionKey: question.key,
        questionPrompt: question.prompt,
        correctAnswer: question.correctAnswer,
        userAnswer: submittedAnswer,
        techniqueId: technique.id,
        topic: cur.operation,
        lessonCompletedNow: cur.mode === 'learn' && right && nextLearnCount >= starterLen,
      });

      if (cur.mode === 'race' && rewardInfo.xpGained > 0) {
        raceQuestionXpRef.current += rewardInfo.xpGained;
      }
      if (cur.mode === 'practice' && rewardInfo.xpGained > 0) {
        practiceQuestionXpRef.current += rewardInfo.xpGained;
      }
      if (cur.mode === 'daily5' && rewardInfo.xpGained > 0) {
        dailyFiveQuestionXpRef.current += rewardInfo.xpGained;
      }

      if (right) {
        if (rewardInfo.isNewFastest && cur.mode !== 'learn') {
          sound.play('record');
          showFloatingChip(`Fastest! ${elapsedSec.toFixed(1)}s`, 'record');
        } else if (rewardInfo.streakMilestone) {
          sound.play('streak');
          showFloatingChip(`${rewardInfo.streakMilestone} Streak!`, 'streak');
        } else {
          sound.play('correct');
          if (rewardInfo.xpGained > 0 && cur.mode !== 'race') {
            showFloatingChip(`+${rewardInfo.xpGained} XP`, 'xp');
          }
        }
      } else {
        sound.play('incorrect');
      }

      if (cur.mode === 'race') {
        stateRef.current.streak = nextStreak;
        setStreak(nextStreak);
        if (right) {
          raceScoreRef.current += 1;
          setRaceScore(raceScoreRef.current);
          setFeedback({ text: '+1', tone: 'ok' });
        } else {
          raceWrongRef.current += 1;
          setRaceWrong(raceWrongRef.current);
          raceEndRef.current -= 3000;
          const leftNow = Math.max(0, raceEndRef.current - getMonotonicNow());
          racePausedRemainingMsRef.current = leftNow;
          setRaceLeftMs(leftNow);
          setFeedback({
            text:
              cur.operation === 'division'
                ? `${question.operands[1]} × ${question.correctAnswer} = ${question.operands[0]} · -3s`
                : `${question.prompt} = ${question.correctAnswer} · -3s`,
            tone: 'bad',
          });
          if (leftNow <= 0) {
            finishRace();
            return;
          }
        }

        timeoutRef.current = window.setTimeout(() => {
          timeoutRef.current = null;
          if (racePausedRef.current || document.hidden) {
            racePendingAdvanceRef.current = true;
            return;
          }
          if (raceEndRef.current - getMonotonicNow() > 0 && !raceFinishedRef.current) {
            loadOperationQuestion(cur.operation, cur.difficulty, false);
          }
        }, right ? 260 : 1150);
        return;
      }

      if (cur.mode === 'daily5') {
        advanceDailyFive(
          right,
          nextStreak,
          question.prompt,
          String(question.correctAnswer)
        );
        return;
      }

      // Learn or Practice mode for Addition / Subtraction
      if (right) {
        if (cur.mode === 'learn') {
          const opKey = cur.operation;
          const nextCounts = { ...cur.opLearnCount, [opKey]: nextLearnCount };
          stateRef.current.opLearnCount = nextCounts;
          setOpLearnCount(nextCounts);
          setFeedback({
            text:
              nextLearnCount === starterLen
                ? 'Core method complete! Try Practice next.'
                : cur.operation === 'division'
                ? `${question.prompt} = ${question.correctAnswer} ✓ (${question.operands[1]} × ${question.correctAnswer} = ${question.operands[0]})`
                : cur.operation === 'percentages'
                ? `${question.prompt} = ${formatHundredths(pctAmountHundredths(question.operands[0], question.operands[1]))} ✓ (10% = ${formatHundredths(question.operands[1] * 10)})`
                : `${question.prompt} = ${question.correctAnswer} ✓`,
            tone: 'ok',
          });
          timeoutRef.current = window.setTimeout(() => {
            nextFreeQuestion(opKey, 'learn', cur.difficulty, nextLearnCount);
          }, 1350);
        } else {
          if (!guidedUsed && !isRecovery) {
            stateRef.current.streak = nextStreak;
            setStreak(nextStreak);
            setLastSolveStr(`${elapsedSec.toFixed(1)}s`);
          } else {
            stateRef.current.streak = 0;
            setStreak(0);
            setLastSolveStr(null);
          }
          isRecoveryRef.current = false;
          setFeedback({
            text:
              cur.operation === 'division'
                ? `${question.prompt} = ${question.correctAnswer} ✓ (${question.operands[1]} × ${question.correctAnswer} = ${question.operands[0]})`
                : cur.operation === 'percentages'
                ? `${question.prompt} = ${formatHundredths(pctAmountHundredths(question.operands[0], question.operands[1]))} ✓ (10% = ${formatHundredths(question.operands[1] * 10)})`
                : `${question.prompt} = ${question.correctAnswer} ✓`,
            tone: 'ok',
          });
          timeoutRef.current = window.setTimeout(() => {
            nextFreeQuestion(
              cur.operation,
              'practice',
              cur.difficulty,
              cur.opLearnCount[cur.operation]
            );
          }, 760);
        }
      } else {
        const savedQuestion = cur.activeTechQuestion;
        if (cur.mode !== 'learn') {
          stateRef.current.streak = 0;
          setStreak(0);
        }
        let wrongMsg = 'Not quite. Follow the steps.';
        if (cur.operation === 'division') {
          const [dividend, divisor] = question.operands;
          const qStr = String(question.correctAnswer);
          const steps = buildDivisionSteps(dividend, divisor);
          const sub = (submittedAnswer ?? '').trim();
          let errIdx = 0;
          if (sub.length === qStr.length) {
            const mismatch = steps.findIndex((s, i) => sub[i] !== String(s.digit));
            if (mismatch >= 0) errIdx = mismatch;
          }
          const errStep = steps[errIdx];
          wrongMsg = errStep
            ? `Step ${errIdx + 1}: ${errStep.workingNumber} ÷ ${divisor} = ${errStep.digit} · Check: ${divisor} × ${qStr} = ${dividend}`
            : `Check: ${divisor} × ${qStr} = ${dividend}`;
        } else if (cur.operation === 'percentages') {
          const [pct, amount] = question.operands;
          const steps = buildPercentageSteps(pct, amount);
          const summary = steps
            .map((s) =>
              s.kind === 'ten_pct'
                ? `10% = ${s.formattedValue}`
                : s.kind === 'five_pct'
                ? `5% = ${s.formattedValue}`
                : `${s.expression} = ${s.formattedValue}`
            )
            .join(' · ');
          const subHundredths = parseExactHundredths((submittedAnswer ?? '').trim());
          const tenPctHundredths = amount * 10;
          const tensPartHundredths = Math.floor(pct / 10) * tenPctHundredths;
          const fivePctHundredths = amount * 5;
          const hasFive = pct % 10 === 5;
          if (hasFive && tensPartHundredths > 0 && subHundredths === tensPartHundredths) {
            wrongMsg = `Forgot 5% (+${formatHundredths(fivePctHundredths)})! ${summary}`;
          } else if (subHundredths === tenPctHundredths && pct !== 10) {
            wrongMsg = `That's 10%. ${summary}`;
          } else {
            wrongMsg = summary || `${question.prompt} = ${formatHundredths(pctAmountHundredths(pct, amount))}`;
          }
        }
        setFeedback({ text: wrongMsg, tone: 'bad' });
        timeoutRef.current = window.setTimeout(() => {
          loadOperationQuestion(cur.operation, cur.difficulty, true, savedQuestion, true);
        }, cur.operation === 'division' || cur.operation === 'percentages' ? 1700 : 980);
      }
    },
    [
      advanceDailyFive,
      finishRace,
      getElapsedMs,
      loadOperationQuestion,
      nextFreeQuestion,
      onQuestionResult,
      pauseQuestionTimer,
      showFloatingChip,
      triggerShake,
    ]
  );

  const helpAllowed = mode === 'learn' || mode === 'practice';

  const handleKeyPress = useCallback(
    (k: string) => {
      const cur = stateRef.current;
      if (
        cur.phase !== 'playing' ||
        cur.locked ||
        racePausedRef.current ||
        (cur.mode === 'learn' && cur.showLessonGuide)
      ) {
        return;
      }

      // Addition / Subtraction / Division Play Input (Left-to-Right)
      if (cur.operation !== 'multiplication') {
        const active = cur.activeTechQuestion;
        if (!active) return;
        const [a, b] = active.question.operands;

        // Left-to-Right Short Division input (strict single-digit guided validation)
        if (cur.operation === 'division') {
          if (k === 'del') {
            if (cur.guided || cur.buf.length === 0) return;
            sound.play('tap');
            const nextBuf = cur.buf.slice(0, -1);
            stateRef.current.buf = nextBuf;
            setBuf(nextBuf);
            setFeedback({ text: '', tone: 'neutral' });
            return;
          }

          if (k === 'help') {
            if (cur.mode !== 'learn' && cur.mode !== 'practice') return;
            hintUsedRef.current = true;
            sound.play('tap');
            if (!cur.guided) {
              if (cur.mode === 'practice') {
                stateRef.current.streak = 0;
                setStreak(0);
              }
              stateRef.current.guided = true;
              stateRef.current.step = 0;
              stateRef.current.carry = 0;
              stateRef.current.out = '';
              stateRef.current.buf = '';
              stateRef.current.misses = 0;
              setGuided(true);
              setStep(0);
              setCarry(0);
              setOut('');
              setBuf('');
              setMisses(0);
              setFeedback({ text: 'Work left to right, one digit at a time', tone: 'neutral' });
              return;
            }
            const ds = getDivisionStepParts(a, b, cur.step);
            if (ds) {
              setFeedback({
                text: `${b} × ${ds.digit} = ${ds.productUsed}, left over ${ds.leftoverAfter}. Type ${ds.digit}.`,
                tone: 'carry',
              });
            }
            return;
          }

          if (!/^[0-9]$/.test(k)) return;
          if (!Number.isFinite(a) || !Number.isFinite(b) || b < 2) return;

          if (cur.guided) {
            const ds = getDivisionStepParts(a, b, cur.step);
            if (!ds) return;
            sound.play('digit', Number(k));
            const isStepRight = validateDivisionStepDigit(a, b, cur.step, k);
            if (!isStepRight) {
              const nextMisses = cur.misses + 1;
              stateRef.current.misses = nextMisses;
              stateRef.current.buf = '';
              setMisses(nextMisses);
              setBuf('');
              sound.play('incorrect');
              triggerShake('eq');
              setFeedback({
                text:
                  nextMisses > 1
                    ? `${b} × ${ds.digit} = ${ds.productUsed}. Type ${ds.digit}.`
                    : `Not quite. Try ${b} × ? into ${ds.workingNumber}.`,
                tone: 'bad',
              });
              return;
            }

            const nextOut = cur.out + k;
            stateRef.current.misses = 0;
            stateRef.current.buf = '';
            stateRef.current.out = nextOut;
            stateRef.current.carry = ds.leftoverAfter;
            setMisses(0);
            setBuf('');
            setOut(nextOut);
            setCarry(ds.leftoverAfter);

            if (cur.step < ds.totalSteps - 1) {
              const nextStep = cur.step + 1;
              stateRef.current.step = nextStep;
              setStep(nextStep);
              sound.play('tap');
              setFeedback({
                text:
                  ds.bringDownDigit !== null
                    ? ds.leftoverAfter > 0
                      ? `Left over ${ds.leftoverAfter}, join ${ds.bringDownDigit} → ${ds.leftoverAfter * 10 + ds.bringDownDigit}`
                      : `Left over 0 · next digit ${ds.bringDownDigit}`
                    : 'Next digit',
                tone: 'ok',
              });
            } else {
              finishOperationQuestion(true, nextOut);
            }
            return;
          }

          // Independent Division input (left to right whole quotient)
          const want = String(active.question.correctAnswer);
          if (cur.buf.length >= want.length) return;
          sound.play('digit', Number(k));
          const nextBuf = cur.buf + k;
          stateRef.current.buf = nextBuf;
          setBuf(nextBuf);
          if (nextBuf.length < want.length) {
            setFeedback({ text: '', tone: 'neutral' });
            return;
          }
          finishOperationQuestion(validateDivisionAnswer(a, b, nextBuf), nextBuf);
          return;
        }

        // Percentages (Build from 10% and 5%) input
        if (cur.operation === 'percentages') {
          if (k === 'del') {
            if (cur.buf.length === 0) return;
            const nextBuf = applyDecimalInput(cur.buf, 'del', 8);
            if (nextBuf === null) return;
            sound.play('tap');
            stateRef.current.buf = nextBuf;
            setBuf(nextBuf);
            setFeedback({ text: '', tone: 'neutral' });
            return;
          }

          if (k === 'help') {
            if (cur.mode !== 'learn' && cur.mode !== 'practice') return;
            hintUsedRef.current = true;
            sound.play('tap');
            if (!cur.guided) {
              if (cur.mode === 'practice') {
                stateRef.current.streak = 0;
                setStreak(0);
              }
              stateRef.current.guided = true;
              stateRef.current.step = 0;
              stateRef.current.carry = 0;
              stateRef.current.out = '';
              stateRef.current.buf = '';
              stateRef.current.misses = 0;
              setGuided(true);
              setStep(0);
              setCarry(0);
              setOut('');
              setBuf('');
              setMisses(0);
              setFeedback({ text: 'Start by finding 10% (divide by 10)', tone: 'neutral' });
              return;
            }
            const ps = getPercentageStepParts(a, b, cur.step);
            if (ps) {
              setFeedback({
                text: `${ps.expression} = ${ps.formattedValue}. Type ${ps.formattedValue}.`,
                tone: 'carry',
              });
            }
            return;
          }

          if (!/^[0-9.]$/.test(k)) return;
          if (!Number.isFinite(a) || !Number.isFinite(b) || b <= 0) return;

          const shouldAutoSubmitPct = (nextBuf: string, want: string): boolean => {
            if (!nextBuf || nextBuf.endsWith('.')) return false;
            const dotIdx = nextBuf.indexOf('.');
            const decDigits = dotIdx >= 0 ? nextBuf.length - dotIdx - 1 : 0;
            if (dotIdx >= 0 && decDigits >= 2) return true;
            if (want.includes('.')) {
              return nextBuf.length >= want.length;
            }
            if (dotIdx >= 0) {
              return false;
            }
            return nextBuf.length >= want.length;
          };

          const getPctMaxLen = (want: string): number => {
            const dotIdx = want.indexOf('.');
            return Math.max(want.length, (dotIdx >= 0 ? dotIdx : want.length) + 3);
          };

          if (cur.guided) {
            const ps = getPercentageStepParts(a, b, cur.step);
            if (!ps) return;
            const want = ps.formattedValue;
            const maxLen = getPctMaxLen(want);
            const nextBuf = applyDecimalInput(cur.buf, k, maxLen);
            if (nextBuf === null) return;
            if (k === '.') sound.play('tap');
            else sound.play('digit', Number(k));
            if (!shouldAutoSubmitPct(nextBuf, want)) {
              stateRef.current.buf = nextBuf;
              setBuf(nextBuf);
              setFeedback({ text: '', tone: 'neutral' });
              return;
            }
            if (!validatePercentageStepValue(a, b, cur.step, nextBuf)) {
              const nextMisses = cur.misses + 1;
              stateRef.current.misses = nextMisses;
              stateRef.current.buf = '';
              setMisses(nextMisses);
              setBuf('');
              sound.play('incorrect');
              triggerShake('eq');
              setFeedback({
                text:
                  nextMisses > 1
                    ? `${ps.expression} = ${ps.formattedValue}. Type ${ps.formattedValue}.`
                    : ps.kind === 'ten_pct'
                    ? `Divide ${b} by 10 to find 10%.`
                    : ps.kind === 'five_pct'
                    ? `Take half of ${formatHundredths(ps.tenPctHundredths)} to find 5%.`
                    : `Try ${ps.expression} again.`,
                tone: 'bad',
              });
              return;
            }

            stateRef.current.misses = 0;
            stateRef.current.buf = '';
            stateRef.current.out = ps.formattedValue;
            stateRef.current.carry = ps.runningTotalAfterHundredths;
            setMisses(0);
            setBuf('');
            setOut(ps.formattedValue);
            setCarry(ps.runningTotalAfterHundredths);

            if (cur.step < ps.totalSteps - 1) {
              const nextStep = cur.step + 1;
              stateRef.current.step = nextStep;
              setStep(nextStep);
              sound.play('tap');
              setFeedback({
                text:
                  ps.kind === 'ten_pct'
                    ? `10% = ${ps.formattedValue}`
                    : ps.kind === 'tens_part'
                    ? `Running total: ${formatHundredths(ps.runningTotalAfterHundredths)}`
                    : `5% = ${ps.formattedValue}`,
                tone: 'ok',
              });
            } else {
              finishOperationQuestion(true, ps.formattedValue);
            }
            return;
          }

          // Independent Percentages input
          const want = formatHundredths(pctAmountHundredths(a, b));
          const maxLen = getPctMaxLen(want);
          const nextBuf = applyDecimalInput(cur.buf, k, maxLen);
          if (nextBuf === null) return;
          if (k === '.') sound.play('tap');
          else sound.play('digit', Number(k));
          stateRef.current.buf = nextBuf;
          setBuf(nextBuf);
          if (!shouldAutoSubmitPct(nextBuf, want)) {
            setFeedback({ text: '', tone: 'neutral' });
            return;
          }
          finishOperationQuestion(validatePercentageAnswer(a, b, nextBuf), nextBuf);
          return;
        }

        if (k === 'del') {
          if (cur.buf.length === 0) return;
          sound.play('tap');
          const nextBuf = cur.buf.slice(0, -1);
          stateRef.current.buf = nextBuf;
          setBuf(nextBuf);
          setFeedback({ text: '', tone: 'neutral' });
          return;
        }

        if (k === 'help') {
          if (cur.mode !== 'learn' && cur.mode !== 'practice') return;
          hintUsedRef.current = true;
          sound.play('tap');
          if (!cur.guided) {
            if (cur.mode === 'practice') {
              stateRef.current.streak = 0;
              setStreak(0);
            }
            stateRef.current.guided = true;
            stateRef.current.step = 0;
            stateRef.current.out = '';
            stateRef.current.buf = '';
            stateRef.current.misses = 0;
            setGuided(true);
            setStep(0);
            setOut('');
            setBuf('');
            setMisses(0);
            setFeedback({ text: 'Follow the highlighted digits', tone: 'neutral' });
            return;
          }
          const pt = getLinearStepParts(cur.operation, a, b, cur.step);
          setFeedback({
            text: `${pt.plainText} = ${pt.val}. Type it in.`,
            tone: 'carry',
          });
          return;
        }

        if (!/^[0-9]$/.test(k)) return;
        if (!Number.isFinite(a) || !Number.isFinite(b)) return;
        const linearWant = cur.guided
          ? String(getLinearStepParts(cur.operation, a, b, cur.step).val)
          : String(active.question.correctAnswer);
        if (cur.buf.length >= linearWant.length) return;
        sound.play('digit', Number(k));
        const nextBuf = cur.buf + k;

        if (cur.guided) {
          const pt = getLinearStepParts(cur.operation, a, b, cur.step);
          const want = linearWant;
          if (nextBuf.length < want.length) {
            stateRef.current.buf = nextBuf;
            setBuf(nextBuf);
            setFeedback({ text: '', tone: 'neutral' });
            return;
          }
          if (nextBuf !== want) {
            const nextMisses = cur.misses + 1;
            stateRef.current.misses = nextMisses;
            stateRef.current.buf = '';
            setMisses(nextMisses);
            setBuf('');
            sound.play('incorrect');
            triggerShake('eq');
            setFeedback({
              text:
                nextMisses > 1
                  ? `It is ${want}. Type it in.`
                  : 'Not yet, try again',
              tone: 'bad',
            });
            return;
          }

          stateRef.current.misses = 0;
          stateRef.current.buf = '';
          stateRef.current.out = want;
          setMisses(0);
          setBuf('');
          setOut(want);
          if (cur.step < pt.numPlaces - 1) {
            const nextStep = cur.step + 1;
            stateRef.current.step = nextStep;
            setStep(nextStep);
            sound.play('tap');
            const verb = cur.operation === 'addition' ? 'add' : 'subtract';
            setFeedback({
              text: `${want} — now ${verb} the ${pt.nextPlaceLabel}`,
              tone: 'ok',
            });
          } else {
            finishOperationQuestion(true, String(active.question.correctAnswer));
          }
        } else {
          const want = String(active.question.correctAnswer);
          stateRef.current.buf = nextBuf;
          setBuf(nextBuf);
          if (nextBuf.length < want.length) {
            setFeedback({ text: '', tone: 'neutral' });
            return;
          }
          finishOperationQuestion(nextBuf === want, nextBuf);
        }
        return;
      }

      // Multiplication (Classic Crosswise) Input
      if (k === 'del') {
        if (cur.buf.length === 0) return;
        sound.play('tap');
        const nextBuf = cur.buf.slice(0, -1);
        stateRef.current.buf = nextBuf;
        setBuf(nextBuf);
        setFeedback({ text: '', tone: 'neutral' });
        return;
      }

      if (k === 'help') {
        if (cur.mode !== 'learn' && cur.mode !== 'practice') return;
        hintUsedRef.current = true;
        sound.play('tap');
        if (!cur.guided) {
          if (cur.mode === 'practice') {
            stateRef.current.streak = 0;
            setStreak(0);
          }
          stateRef.current.guided = true;
          stateRef.current.step = 0;
          stateRef.current.carry = 0;
          stateRef.current.out = '';
          stateRef.current.buf = '';
          stateRef.current.misses = 0;
          setGuided(true);
          setStep(0);
          setCarry(0);
          setPracticeCarry(0);
          setOut('');
          setBuf('');
          setMisses(0);
          setFeedback({ text: 'Follow the highlighted digits', tone: 'neutral' });
          return;
        }
        const pt = getStepParts(cur.pair[0], cur.pair[1], cur.step, cur.carry);
        setFeedback({
          text: `${pt.plainText} = ${pt.val}. Type it in.`,
          tone: 'carry',
        });
        return;
      }

      // Digit 0-9
      if (!/^[0-9]$/.test(k)) return;
      const [a, b] = cur.pair;
      if (!Number.isFinite(a) || !Number.isFinite(b)) return;
      if (!/^[0-9]*$/.test(cur.buf)) {
        stateRef.current.buf = '';
        setBuf('');
        return;
      }
      const expectedMul = cur.guided
        ? String(getStepParts(a, b, cur.step, cur.carry).val)
        : String(a * b);
      if (cur.buf.length >= expectedMul.length) return;
      sound.play('digit', Number(k));
      const nextBuf = cur.buf + k;

      if (cur.guided) {
        const want = expectedMul;
        if (nextBuf.length < want.length) {
          stateRef.current.buf = nextBuf;
          setBuf(nextBuf);
          setFeedback({ text: '', tone: 'neutral' });
          return;
        }
        if (nextBuf !== want) {
          const nextMisses = cur.misses + 1;
          stateRef.current.misses = nextMisses;
          stateRef.current.buf = '';
          setMisses(nextMisses);
          setBuf('');
          sound.play('incorrect');
          triggerShake('eq');
          setFeedback({
            text:
              nextMisses > 1
                ? `It is ${want}. Type it in.`
                : 'Not yet, try again',
            tone: 'bad',
          });
          return;
        }

        stateRef.current.misses = 0;
        stateRef.current.buf = '';
        setMisses(0);
        setBuf('');
        if (cur.step < 2) {
          const v = Number(want);
          const nextOut = String(v % 10) + cur.out;
          const nextCarry = Math.floor(v / 10);
          const nextStep = cur.step + 1;
          stateRef.current.out = nextOut;
          stateRef.current.carry = nextCarry;
          stateRef.current.step = nextStep;
          setOut(nextOut);
          setCarry(nextCarry);
          setStep(nextStep);
          if (nextCarry > 0) {
            sound.play('carry');
            setFeedback({
              text: `Write ${v % 10}, carry ${nextCarry}`,
              tone: 'carry',
            });
          } else {
            sound.play('tap');
            setFeedback({ text: `Write ${v % 10}`, tone: 'ok' });
          }
        } else {
          const finalOut = want + cur.out;
          stateRef.current.out = finalOut;
          setOut(finalOut);
          finishQuestion(true, String(a * b));
        }
      } else {
        const want = String(a * b);
        stateRef.current.buf = nextBuf;
        setBuf(nextBuf);
        if (nextBuf.length < want.length) {
          setFeedback({ text: '', tone: 'neutral' });
          return;
        }
        const typed = [...nextBuf].reverse().join('');
        finishQuestion(typed === want, typed);
      }
    },
    [finishOperationQuestion, finishQuestion, triggerShake]
  );

  useEffect(() => {
    if (isEmbeddedLesson) return;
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
      if (/^[0-9]$/.test(e.key)) {
        if (e.repeat) return;
        e.preventDefault();
        handleKeyPress(e.key);
      } else if (e.key === '.' && stateRef.current.operation === 'percentages') {
        if (e.repeat) return;
        e.preventDefault();
        handleKeyPress('.');
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        handleKeyPress('del');
      } else if (e.key === 'h' || e.key === 'H') {
        if (e.repeat) return;
        e.preventDefault();
        handleKeyPress('help');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleKeyPress, isEmbeddedLesson]);

  const stepParts =
    operation === 'multiplication' && guided
      ? getStepParts(pair[0], pair[1], step, carry)
      : null;
  const linearStepParts =
    (operation === 'addition' || operation === 'subtraction') &&
    guided &&
    activeTechQuestion
      ? getLinearStepParts(
          operation,
          activeTechQuestion.question.operands[0],
          activeTechQuestion.question.operands[1],
          step
        )
      : null;
  const divisionStepParts =
    operation === 'division' && guided && activeTechQuestion
      ? getDivisionStepParts(
          activeTechQuestion.question.operands[0],
          activeTechQuestion.question.operands[1],
          step
        )
      : null;
  const percentageStepParts =
    operation === 'percentages' && guided && activeTechQuestion
      ? getPercentageStepParts(
          activeTechQuestion.question.operands[0],
          activeTechQuestion.question.operands[1],
          step
        )
      : null;
  const racePct = Math.max(0, Math.min(1, raceLeftMs / 60000));
  const raceLow = raceLeftMs < 10000;
  const isCoreMode = mode === 'learn' || mode === 'practice' || mode === 'race';

  const bestRaceForOp = bestRaceByOpAndDiff[operation][difficulty];
  const fastestForOp = fastestByOpAndDiff[operation][difficulty];

  const activeLearnTechnique = useMemo(() => {
    if (operation === 'multiplication') {
      return getTechniqueById('crosswise-2digit');
    }
    return getTechniquesByCategory(operation).find((t) => t.status === 'available');
  }, [operation]);

  const headerTitle =
    mode === 'daily5'
      ? 'Daily 5'
      : mode === 'daily'
      ? dailyConfig.title
      : mode === 'challenge'
      ? rotatingChallenge?.title ?? 'Challenge'
      : 'CrossCount';

  const currentStarterLen =
    operation === 'multiplication'
      ? FIRST_LESSONS.length
      : operation === 'addition'
      ? FIRST_ADD_LESSONS.length
      : operation === 'subtraction'
      ? FIRST_SUB_LESSONS.length
      : operation === 'division'
      ? FIRST_DIV_LESSONS.length
      : FIRST_PCT_LESSONS.length;
  const currentLearnCount = opLearnCount[operation];

  const isDifficultyLocked =
    mode === 'race' && (phase === 'countdown' || phase === 'playing');
  const showDifficultyButton =
    !isEmbeddedLesson &&
    (mode === 'practice' ||
      mode === 'race' ||
      (mode === 'learn' && currentLearnCount >= currentStarterLen));

  const isActivePlayStage = phase === 'playing' && !isEmbeddedLesson;
  const showCarryStrip =
    isActivePlayStage &&
    operation === 'multiplication' &&
    mode === 'practice' &&
    !guided;
  const showLeftoverStrip =
    isActivePlayStage && operation === 'division' && guided && Boolean(divisionStepParts);
  const showRunningTotalStrip =
    isActivePlayStage &&
    operation === 'percentages' &&
    guided &&
    Boolean(percentageStepParts);

  return (
    <div className="cc-play-viewport h-full w-full overflow-hidden">
      <div
        data-testid="play-arena"
        className={`relative cc-play-arena w-full mx-auto h-full max-h-full overflow-hidden flex flex-col px-2 min-[360px]:px-3 sm:px-4 py-1 sm:py-2 gap-1 sm:gap-1.5 ${
          isEmbeddedLesson ? 'max-w-[780px]' : 'max-w-[460px]'
        }`}
      >
      {/* Compact Top Bar with Inline Operation Switch */}
      <header className="cc-play-header flex items-center justify-between gap-1 min-[360px]:gap-1.5 h-11 shrink-0">
        <button
          type="button"
          aria-label="Back to Home"
          onClick={() => {
            sound.play('tap');
            clearTimers();
            flushSessionIfNeeded();
            onExit();
          }}
          className="h-11 min-w-[44px] px-2 -ml-1.5 rounded-xl inline-flex items-center gap-1 text-sm font-semibold text-[var(--mute)] hover:text-[var(--ink)] hover:bg-[var(--surface-alt)] transition-colors shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden min-[390px]:inline">Home</span>
        </button>

        {isCoreMode ? (
          <div
            role="group"
            aria-label="Mathematical operation"
            className="cc-op-switch grid grid-cols-5 bg-[var(--surface)] rounded-xl p-0.5 gap-0.5 border border-[var(--line)] h-11 w-[168px] min-[360px]:w-[192px] sm:w-[325px] shrink-0"
          >
            {OPERATION_OPTIONS.map((op) => {
              const active = operation === op.id;
              return (
                <button
                  key={op.id}
                  type="button"
                  data-testid={`op-${op.id}`}
                  aria-label={op.label}
                  title={op.label}
                  aria-pressed={active}
                  onClick={() => handleOperationSwitch(op.id)}
                  className={`h-full rounded-lg inline-flex items-center justify-center gap-1 transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-[var(--ink)] text-[var(--surface)] shadow-xs'
                      : 'text-[var(--mute)] hover:text-[var(--ink)]'
                  }`}
                >
                  <span className="font-num text-[17px] font-bold leading-none">
                    {op.symbol}
                  </span>
                  <span className="hidden sm:inline text-[11px] font-semibold">
                    {op.shortLabel}
                  </span>
                </button>
              );
            })}
          </div>
        ) : (
          <span className="font-display font-bold text-base text-[var(--ink)] truncate min-w-0">
            {headerTitle}
          </span>
        )}

        {showDifficultyButton ? (
          <button
            type="button"
            disabled={isDifficultyLocked}
            aria-disabled={isDifficultyLocked}
            onClick={handleDifficultyCycle}
            aria-label={
              isDifficultyLocked
                ? `Difficulty: ${DIFFICULTY_LABELS[difficulty]} (locked during race)`
                : 'Change difficulty'
            }
            title={isDifficultyLocked ? 'Difficulty is locked during a race' : undefined}
            className="h-11 min-w-[44px] px-2 min-[360px]:px-2.5 sm:px-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-[11px] min-[360px]:text-xs font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] transition-colors whitespace-nowrap shrink-0 disabled:opacity-55 disabled:cursor-not-allowed disabled:hover:border-[var(--line)]"
          >
            {isDifficultyLocked
              ? DIFFICULTY_LABELS[difficulty]
              : `${DIFFICULTY_LABELS[difficulty]} ▾`}
          </button>
        ) : mode === 'daily5' ? (
          <div className="w-[68px] shrink-0 text-right text-xs font-semibold text-[var(--mute)] whitespace-nowrap">
            {dailyFiveIsReplay
              ? 'Replay'
              : DIFFICULTY_LABELS[dailyFiveBaseDiffRef.current]}
          </div>
        ) : (
          <div className="w-[44px] min-[390px]:w-[68px] shrink-0" />
        )}
      </header>

      {/* 3-Mode Segmented Switcher */}
      {isCoreMode && (
        <nav
          role="tablist"
          aria-label="Training Mode"
          className="relative z-10 grid grid-cols-3 bg-[var(--surface-alt)] rounded-xl p-0.5 gap-0.5 shrink-0 border border-[var(--line)]"
        >
          {(['learn', 'practice', 'race'] as const).map((m) => {
            const active = mode === m;
            const label =
              m === 'learn' ? '1. Learn' : m === 'practice' ? '2. Practice' : '3. Race';
            return (
              <button
                key={m}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => handleModeSwitch(m)}
                className={`cc-mode-tab h-11 rounded-lg text-[13px] font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                    : 'text-[var(--mute)] hover:text-[var(--ink)]'
                }`}
              >
                {label}
              </button>
            );
          })}
        </nav>
      )}

      {/* HUD Status Strip */}
      {!isEmbeddedLesson && (
        <div
          className={`cc-hud-strip flex items-center justify-between gap-2 text-[12px] sm:text-[13px] text-[var(--mute)] shrink-0 font-num px-1 ${
            mode === 'learn' ||
            (mode === 'practice' && phase === 'playing' && practiceAttempted > 0)
              ? 'h-9'
              : mode === 'daily5' && phase === 'playing'
              ? 'h-8'
              : 'h-6 sm:h-[26px]'
          }`}
        >
          {mode === 'learn' && (
            <>
              <span className="truncate min-w-0">
                {operation === 'multiplication'
                  ? '3 moves solve any 2-digit sum'
                  : operation === 'addition'
                  ? 'Add left to right from biggest place'
                  : operation === 'division'
                  ? 'Work left to right, one digit at a time'
                  : operation === 'percentages'
                  ? 'Build from 10%, then add 5%'
                  : 'Subtract hundreds, tens, then ones'}
              </span>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    sound.play('tap');
                    pauseQuestionTimer();
                    stateRef.current.showLessonGuide = true;
                    setShowLessonGuide(true);
                  }}
                  className="cc-guide-btn font-sans text-[11px] font-semibold text-[var(--accent)] hover:underline inline-flex items-center justify-center gap-1 min-h-[44px] min-w-[44px] px-2 -my-1 rounded-lg"
                >
                  <BookOpen className="w-3.5 h-3.5" />
                  <span>Guide</span>
                </button>
                <span className="whitespace-nowrap">
                  Solved <b className="text-[var(--ink)] text-sm">{currentLearnCount}</b>
                </span>
              </div>
            </>
          )}
          {mode === 'practice' && phase === 'playing' && (
            <>
              <span className="inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap">
                <span>
                  Streak <b className="text-[var(--ink)] text-sm">{streak}</b>
                </span>
                {practiceAttempted > 0 && (
                  <span>
                    · <b className="text-[var(--ink)] text-sm">{practiceAttempted}</b> done
                  </span>
                )}
              </span>
              <div className="flex items-center gap-1 min-w-0 justify-end">
                <span className="truncate min-w-0 text-right">
                  <b className="text-[var(--ink)] text-sm">{elapsedDisplay}</b>s
                  {lastSolveStr && practiceAttempted === 0 ? ` · last ${lastSolveStr}` : ''}
                  {lastSolveStr && practiceAttempted > 0 ? (
                    <span className="hidden sm:inline"> · last {lastSolveStr}</span>
                  ) : null}
                </span>
                {practiceAttempted > 0 && (
                  <button
                    type="button"
                    data-testid="practice-finish-btn"
                    onClick={() => {
                      sound.play('tap');
                      finishPracticeSession();
                    }}
                    className="font-sans text-[11px] font-semibold text-[var(--accent)] hover:underline inline-flex items-center justify-center min-h-[44px] min-w-[44px] px-2 -my-1 -mr-1 rounded-lg shrink-0 whitespace-nowrap"
                  >
                    Finish
                  </button>
                )}
              </div>
            </>
          )}
          {mode === 'practice' && phase !== 'playing' && (
            <>
              <span className="truncate min-w-0 font-sans font-medium">
                Practice Summary
              </span>
              <span className="shrink-0 whitespace-nowrap">
                {OPERATION_OPTIONS.find((o) => o.id === operation)?.shortLabel} ·{' '}
                {DIFFICULTY_LABELS[difficulty]}
              </span>
            </>
          )}
          {mode === 'race' && phase === 'playing' && (
            <>
              <span className="truncate min-w-0">
                Score <b className="text-[var(--ink)] text-base">{raceScore}</b>
                {raceWrong > 0 ? ` · ${raceWrong} miss` : ''}
              </span>
              <span className="shrink-0 whitespace-nowrap">
                <b
                  className={`text-base ${
                    raceLow ? 'text-[var(--bad)]' : 'text-[var(--ink)]'
                  }`}
                >
                  {Math.ceil(raceLeftMs / 1000)}
                </b>
                s left
              </span>
            </>
          )}
          {mode === 'race' && phase !== 'playing' && (
            <>
              <span className="truncate min-w-0">
                60-Second Sprint ·{' '}
                {OPERATION_OPTIONS.find((o) => o.id === operation)?.label}
              </span>
              <span className="shrink-0 whitespace-nowrap">
                Best <b className="text-[var(--ink)] text-sm">{bestRaceForOp}</b>
              </span>
            </>
          )}
          {mode === 'daily5' && phase === 'playing' && (
            <>
              <div
                data-testid="daily5-arena-progress"
                aria-label={`Daily 5 progress: question ${Math.min(
                  queueIdx + 1,
                  DAILY_FIVE_COUNT
                )} of ${DAILY_FIVE_COUNT}`}
                className="flex items-center gap-1 shrink-0"
              >
                {dailyFiveResults.map((res, idx) => {
                  const isCurrent = res === null && idx === queueIdx;
                  const state =
                    res === true
                      ? 'correct'
                      : res === false
                      ? 'wrong'
                      : isCurrent
                      ? 'current'
                      : 'pending';
                  return (
                    <span
                      key={idx}
                      data-testid={`daily5-arena-slot-${idx}`}
                      data-state={state}
                      aria-label={`Question ${idx + 1}: ${state}`}
                      className={`w-6 h-6 sm:w-7 sm:h-7 rounded-md border grid place-items-center text-[11px] font-bold transition-colors ${
                        state === 'correct'
                          ? 'bg-[var(--ok-soft)] border-[var(--ok)]/40 text-[var(--ok)]'
                          : state === 'wrong'
                          ? 'bg-[var(--bad-soft)] border-[var(--bad)]/40 text-[var(--bad)]'
                          : state === 'current'
                          ? 'bg-[var(--surface)] border-[var(--accent)] text-[var(--accent)]'
                          : 'bg-[var(--surface-alt)] border-[var(--line)] text-[var(--mute)]'
                      }`}
                    >
                      {state === 'correct' ? (
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : state === 'wrong' ? (
                        <X className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        idx + 1
                      )}
                    </span>
                  );
                })}
              </div>
              <span className="shrink-0 whitespace-nowrap text-right">
                <b className="text-[var(--ink)] text-sm">
                  {Math.min(queueIdx + 1, DAILY_FIVE_COUNT)}
                </b>
                /{DAILY_FIVE_COUNT} ·{' '}
                <b className="text-[var(--ink)] text-sm">
                  {setElapsedSec.toFixed(1)}
                </b>
                s
              </span>
            </>
          )}
          {mode === 'daily' && (
            <>
              <span className="truncate min-w-0">
                {DIFFICULTY_LABELS[dailyConfig.difficulty]} · Q
                <b className="text-[var(--ink)] text-sm">
                  {Math.min(queueIdx + 1, dailyConfig.questionCount)}
                </b>
                /{dailyConfig.questionCount}
              </span>
              <span className="shrink-0 whitespace-nowrap">
                <b className="text-[var(--ink)] text-sm">
                  {setElapsedSec.toFixed(1)}
                </b>
                s
              </span>
            </>
          )}
          {mode === 'challenge' && rotatingChallenge && (
            <>
              <span className="truncate min-w-0">
                Q
                <b className="text-[var(--ink)] text-sm">
                  {Math.min(queueIdx + 1, rotatingChallenge.questionCount)}
                </b>
                /{rotatingChallenge.questionCount}
                {setErrors > 0 ? ` · ${setErrors} err` : ''}
              </span>
              <span className="shrink-0 whitespace-nowrap">
                <b className="text-[var(--ink)] text-sm">
                  {setElapsedSec.toFixed(1)}
                </b>
                s
                {rotatingChallenge.targetSeconds
                  ? ` / ${rotatingChallenge.targetSeconds}s`
                  : ''}
              </span>
            </>
          )}
        </div>
      )}

      {/* Timer Progress Bar */}
      {(mode === 'race' || (mode === 'challenge' && rotatingChallenge?.targetSeconds)) && (
        <div className="h-1.5 w-full rounded-full bg-[var(--surface-alt)] overflow-hidden shrink-0">
          <div
            className={`h-full w-full origin-left transition-colors ${
              raceLow ? 'bg-[var(--bad)]' : 'bg-[var(--accent)]'
            }`}
            style={{
              transform:
                mode === 'race'
                  ? `scaleX(${phase === 'playing' ? racePct : 1})`
                  : `scaleX(${
                      rotatingChallenge?.targetSeconds
                        ? Math.max(
                            0,
                            1 - setElapsedSec / rotatingChallenge.targetSeconds
                          )
                        : 1
                    })`,
            }}
          />
        </div>
      )}

      {/* Main Interactive Stage */}
      <main
        data-testid="play-main"
        className={`flex-1 min-h-0 flex flex-col items-center relative ${
          isActivePlayStage ? 'overflow-hidden' : 'overflow-y-auto'
        }`}
      >
        {/* OPTIONAL FULL LESSON GUIDE (opened via Guide button in Learn mode) */}
        {isEmbeddedLesson && activeLearnTechnique && (
          <div className="w-full py-1.5 space-y-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <button
                type="button"
                onClick={() => {
                  sound.play('tap');
                  stateRef.current.showLessonGuide = false;
                  setShowLessonGuide(false);
                }}
                className="min-h-[44px] px-3 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] inline-flex items-center gap-1.5"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>
                  {operation === 'multiplication'
                    ? 'Back to 3-Move Board'
                    : 'Back to Guided Board'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => {
                  sound.play('tap');
                  clearTimers();
                  flushSessionIfNeeded();
                  onOpenLearnLibrary(operation, activeLearnTechnique.id);
                }}
                className="text-xs font-semibold text-[var(--accent)] hover:underline"
              >
                Open Library
              </button>
            </div>

            <Suspense
              fallback={
                <div className="cc-card rounded-2xl p-8 text-center text-sm text-[var(--mute)]">
                  Loading guide…
                </div>
              }
            >
              <TechniqueLessonView
                key={activeLearnTechnique.id}
                technique={activeLearnTechnique}
                progress={techniqueProgress[activeLearnTechnique.id]}
                initialDifficulty={difficulty}
                padStyle={padStyle}
                hideBackButton
                onBackToLibrary={() => {
                  clearTimers();
                  flushSessionIfNeeded();
                  onOpenLearnLibrary(operation);
                }}
                onOpenClassicCrosswise={() => {
                  stateRef.current.showLessonGuide = false;
                  setShowLessonGuide(false);
                }}
                onMarkStarted={onMarkTechniqueStarted}
                onRecordPracticeAttempt={onRecordTechniqueAttempt}
                onFinishPracticeSet={onFinishTechniqueSet}
              />
            </Suspense>
          </div>
        )}

        {/* INTRO SCREEN (Race / Daily / Challenge) */}
        {!isEmbeddedLesson && phase === 'intro' && (
          <div className="w-full flex-1 min-h-fit flex flex-col items-center justify-center py-2">
            <div className="cc-card-featured w-full max-w-[340px] rounded-2xl p-6 text-center flex flex-col items-center gap-4 animate-badge-pop">
              <div className="w-14 h-14 rounded-2xl bg-[var(--surface-alt)] border border-[var(--line)] text-[var(--accent)] flex items-center justify-center">
                {mode === 'race' ? (
                  <Timer className="w-7 h-7" />
                ) : mode === 'daily' ? (
                  <Flame className="w-7 h-7" />
                ) : (
                  <Sparkles className="w-7 h-7" />
                )}
              </div>

              <div>
                <h2 className="font-num text-5xl font-bold text-[var(--ink)] tracking-tight">
                  {mode === 'race'
                    ? '60s'
                    : mode === 'daily'
                    ? `${dailyConfig.questionCount} Sums`
                    : `${rotatingChallenge?.questionCount ?? 6} Sums`}
                </h2>
                <p className="mt-2 text-sm text-[var(--mute)] leading-relaxed">
                  {mode === 'race' &&
                    `Solve as many ${DIFFICULTY_LABELS[
                      difficulty
                    ].toLowerCase()} ${(
                      OPERATION_OPTIONS.find((o) => o.id === operation)?.label ??
                      'Multiplication'
                    ).toLowerCase()} problems as you can. A wrong answer costs 3 seconds.`}
                  {mode === 'daily' &&
                    (dailyAlreadyDone
                      ? `Today's ${dailyConfig.title} reward is already claimed. Replay anytime to sharpen your time.`
                      : `${dailyConfig.subtitle}.`)}
                  {mode === 'challenge' && rotatingChallenge?.subtitle}
                </p>
              </div>

              {mode === 'race' && (
                <div className="text-xs font-medium text-[var(--mute)]">
                  Personal Best (
                  {OPERATION_OPTIONS.find((o) => o.id === operation)?.shortLabel} ·{' '}
                  {DIFFICULTY_LABELS[difficulty]}):{' '}
                  <span className="font-num font-bold text-[var(--ink)]">
                    {bestRaceForOp}
                  </span>
                  {fastestForOp !== null && ` · Fastest: ${fastestForOp.toFixed(1)}s`}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  if (mode === 'race') startRaceWithCountdown();
                  else if (mode === 'daily') startFixedSet('daily');
                  else startFixedSet('challenge');
                }}
                className="w-full h-12 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] font-semibold text-base inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>
                  {mode === 'race'
                    ? 'Start Race'
                    : mode === 'daily'
                    ? dailyAlreadyDone
                      ? 'Replay Daily'
                      : 'Start Daily Challenge'
                    : 'Start Challenge'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* COUNTDOWN BEAT */}
        {!isEmbeddedLesson && phase === 'countdown' && (
          <div className="w-full flex-1 min-h-fit flex flex-col items-center justify-center gap-2">
            <span className="text-xs font-semibold text-[var(--mute)]">
              Get ready
            </span>
            <div
              key={countdownVal}
              className="font-num text-8xl font-bold text-[var(--accent)] animate-countdown"
            >
              {countdownVal}
            </div>
          </div>
        )}

        {/* ACTIVE GAMEPLAY (Unified Board across Multiplication, Addition & Subtraction) */}
        {isActivePlayStage && (
          <div className="w-full flex-1 min-h-0 flex flex-col items-center">
            {operation === 'multiplication' ? (
              <CrosswiseBoard
                a={pair[0]}
                b={pair[1]}
                guided={guided}
                stepParts={stepParts}
                carry={carry}
                practiceCarry={mode === 'practice' && !guided ? practiceCarry : 0}
                buf={buf}
                out={out}
                slotStatus={slotStatus}
                shakeTarget={shakeTarget}
              />
            ) : operation === 'division' ? (
              activeTechQuestion && (
                <DivisionBoard
                  dividend={activeTechQuestion.question.operands[0]}
                  divisor={activeTechQuestion.question.operands[1]}
                  guided={guided}
                  stepParts={divisionStepParts}
                  buf={buf}
                  out={out}
                  slotStatus={slotStatus}
                  shakeTarget={shakeTarget}
                />
              )
            ) : operation === 'percentages' ? (
              activeTechQuestion && (
                <PercentageBoard
                  pct={activeTechQuestion.question.operands[0]}
                  amount={activeTechQuestion.question.operands[1]}
                  guided={guided}
                  stepParts={percentageStepParts}
                  buf={buf}
                  slotStatus={slotStatus}
                  shakeTarget={shakeTarget}
                />
              )
            ) : (
              activeTechQuestion && (
                <OperationBoard
                  operation={operation}
                  a={activeTechQuestion.question.operands[0]}
                  b={activeTechQuestion.question.operands[1]}
                  guided={guided}
                  stepParts={linearStepParts}
                  buf={buf}
                  out={out}
                  slotStatus={slotStatus}
                  shakeTarget={shakeTarget}
                />
              )
            )}
          </div>
        )}

        {/* SUMMARY SCREEN */}
        {!isEmbeddedLesson && phase === 'summary' && summaryData && (
          <div className="w-full flex-1 min-h-fit flex flex-col items-center justify-center py-2">
            <div className="cc-card-featured w-full max-w-[350px] rounded-2xl p-6 text-center flex flex-col items-center gap-4 animate-badge-pop">
              {summaryData.isNewRecord && (
                <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--ok)]">
                  <Trophy className="w-4 h-4" />
                  <span>
                    {mode === 'race'
                      ? 'New Personal Best'
                      : mode === 'daily5'
                      ? 'Daily 5 Perfect'
                      : 'Challenge Cleared'}
                  </span>
                </div>
              )}

              <div>
                <h2 className="font-num text-5xl font-bold text-[var(--ink)]">
                  {summaryData.headline}
                </h2>
                <p className="mt-2 text-sm text-[var(--mute)]">
                  {summaryData.subline}
                </p>
                {summaryData.rewardAlreadyClaimed && (
                  <p className="mt-1 text-xs text-[var(--mute)]">
                    Daily bonus already claimed today.
                  </p>
                )}
              </div>

              {mode === 'daily5' && summaryData.dailyFiveResults ? (
                <>
                  <div
                    className="grid grid-cols-5 gap-2 w-full"
                    aria-label="Daily 5 question results"
                  >
                    {summaryData.dailyFiveResults.map((ok, idx) => (
                      <div
                        key={idx}
                        data-testid={`daily5-summary-slot-${idx}`}
                        data-state={ok ? 'correct' : 'wrong'}
                        aria-label={`Question ${idx + 1}: ${ok ? 'correct' : 'incorrect'}`}
                        className={`h-9 rounded-lg border grid place-items-center ${
                          ok
                            ? 'bg-[var(--ok-soft)] border-[var(--ok)]/40 text-[var(--ok)]'
                            : 'bg-[var(--bad-soft)] border-[var(--bad)]/40 text-[var(--bad)]'
                        }`}
                      >
                        {ok ? (
                          <Check className="w-4 h-4" aria-hidden="true" />
                        ) : (
                          <X className="w-4 h-4" aria-hidden="true" />
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="w-full grid grid-cols-3 gap-2 py-3 border-y border-[var(--line)] text-center">
                    <div>
                      <div className="text-[11px] text-[var(--mute)]">Correct</div>
                      <div className="font-num text-base font-bold text-[var(--ink)]">
                        {summaryData.dailyFiveCorrect ?? 0}/{DAILY_FIVE_COUNT}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--mute)]">Accuracy</div>
                      <div className="font-num text-base font-bold text-[var(--ink)]">
                        {summaryData.accuracy}%
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-[var(--mute)]">Time</div>
                      <div className="font-num text-base font-bold text-[var(--ink)]">
                        {summaryData.dailyFiveTime ?? '—'}
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-[var(--mute)] -mt-1">
                    {summaryData.dailyFiveIsReplay
                      ? `Practice replay — today's original result (${
                          summaryData.dailyFiveOriginalScore ?? 0
                        }/${DAILY_FIVE_COUNT}) is unchanged.`
                      : summaryData.xpEarned > 0
                      ? `+${summaryData.xpEarned} XP earned`
                      : 'Today’s Daily 5 is saved.'}
                  </p>
                </>
              ) : (
                <div className="w-full grid grid-cols-3 gap-2 py-3 border-y border-[var(--line)] text-center">
                  <div>
                    <div className="text-[11px] text-[var(--mute)]">Accuracy</div>
                    <div className="font-num text-base font-bold text-[var(--ink)]">
                      {summaryData.accuracy}%
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--mute)]">Avg Time</div>
                    <div className="font-num text-base font-bold text-[var(--ink)]">
                      {summaryData.avgTime}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-[var(--mute)]">XP Earned</div>
                    <div className="font-num text-base font-bold text-[var(--ok)]">
                      +{summaryData.xpEarned}
                    </div>
                  </div>
                </div>
              )}

              <div className="w-full flex flex-col gap-2">
                {summaryData.sharePayload && (
                  <ShareResultActions
                    payload={summaryData.sharePayload}
                    resetKey={`${mode}-${todayKey}-${summaryData.headline}-${summaryData.accuracy}-${summaryData.avgTime}`}
                    layout="full"
                    testIdPrefix="summary"
                    feedbackAlign="center"
                  />
                )}
                {!summaryData.sharePayload && summaryData.shareUnavailableHint && (
                  <p className="text-[11px] text-[var(--mute)] text-center pb-0.5">
                    {summaryData.shareUnavailableHint}
                  </p>
                )}
                <button
                  type="button"
                  onClick={() => {
                    sound.play('tap');
                    if (mode === 'race') startRaceWithCountdown();
                    else if (mode === 'daily') startFixedSet('daily');
                    else if (mode === 'daily5') restartDailyFiveReplay();
                    else if (mode === 'practice') restartPracticeSession();
                    else startFixedSet('challenge');
                  }}
                  className="w-full h-11 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] font-semibold text-sm inline-flex items-center justify-center gap-2 active:scale-[0.98] transition-transform"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>
                    {mode === 'race'
                      ? 'Race Again'
                      : mode === 'daily5' || mode === 'practice'
                      ? 'Practise Again'
                      : 'Play Again'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    sound.play('tap');
                    onExit();
                  }}
                  className="w-full h-11 rounded-xl bg-[var(--surface-alt)] text-[var(--ink)] font-semibold text-sm hover:opacity-90 transition-opacity"
                >
                  {mode === 'daily5' || mode === 'practice' ? 'Back to Home' : 'Back to Dashboard'}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>

      {/* Fixed Bottom Controls (Reserved Feedback + Carry Strip + Number Pad) */}
      {isActivePlayStage && (
        <div className="cc-play-bottom shrink-0 flex flex-col gap-1 sm:gap-1.5 pb-0.5 sm:pb-1">
          {/* Reserved Feedback & Reward Chip Line (never shifts layout or overlaps prompt) */}
          <div
            data-testid="feedback-line"
            aria-live="polite"
            className={`cc-feedback-line h-7 sm:h-8 w-full shrink-0 rounded-xl border px-2.5 flex items-center justify-center gap-2 text-center text-[12px] sm:text-[13px] font-semibold leading-none overflow-hidden transition-colors ${
              feedback.text
                ? feedback.tone === 'ok'
                  ? 'bg-[var(--ok-soft)] border-[var(--ok)]/30 text-[var(--ok)]'
                  : feedback.tone === 'bad'
                  ? 'bg-[var(--bad-soft)] border-[var(--bad)]/30 text-[var(--bad)]'
                  : feedback.tone === 'carry'
                  ? 'bg-[var(--carry-soft)] border-[var(--carry)]/35 text-[var(--carry)]'
                  : 'bg-[var(--surface-alt)] border-[var(--line)] text-[var(--ink)]'
                : 'border-transparent bg-transparent'
            }`}
          >
            {feedback.text ? (
              <span className="truncate min-w-0">{feedback.text}</span>
            ) : !floatingChip ? (
              <span className="text-transparent select-none">{'\u00A0'}</span>
            ) : null}
            {floatingChip && (
              <span
                key={floatingChip.id}
                data-testid="reward-chip"
                className={`shrink-0 px-2 py-0.5 rounded-md text-[11px] font-bold leading-tight animate-badge-pop whitespace-nowrap ${
                  floatingChip.tone === 'record'
                    ? 'bg-[var(--ok)] text-[var(--on-accent)]'
                    : floatingChip.tone === 'streak'
                    ? 'bg-[var(--carry-soft)] text-[var(--carry)] border border-[var(--carry)]'
                    : 'bg-[var(--surface)] text-[var(--ink)] border border-[var(--line-strong)]'
                }`}
              >
                {floatingChip.text}
              </span>
            )}
          </div>

          {/* Always-Visible Carry Strip (Crosswise Multiplication unguided Practice only) */}
          {showCarryStrip && (
            <div
              data-testid="carry-strip"
              role="group"
              aria-label="Practice carry tracker"
              className="cc-carry-strip shrink-0 w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-2 py-1 flex items-center justify-between gap-2"
            >
              <span className="text-xs font-semibold text-[var(--mute)] pl-1 shrink-0">
                Carry
              </span>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Decrease carry"
                  disabled={locked || practiceCarry <= 0}
                  onClick={() => {
                    sound.play('tap');
                    setPracticeCarry((c) => Math.max(0, c - 1));
                  }}
                  className="cc-carry-ctrl h-11 min-h-[44px] min-w-[44px] rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] text-[var(--ink)] grid place-items-center active:scale-[0.95] transition-transform disabled:opacity-35 disabled:pointer-events-none"
                >
                  <Minus className="w-4 h-4" />
                </button>

                <span
                  data-testid="carry-value"
                  className={`cc-carry-ctrl min-w-[3.2ch] h-11 px-2.5 rounded-xl border font-num text-base font-bold grid place-items-center transition-colors ${
                    practiceCarry > 0
                      ? 'bg-[var(--carry-soft)] border-[var(--carry)]/40 text-[var(--carry)]'
                      : 'bg-[var(--surface-alt)] border-transparent text-[var(--mute)]'
                  }`}
                  aria-live="polite"
                >
                  {practiceCarry > 0 ? `+${practiceCarry}` : '0'}
                </span>

                <button
                  type="button"
                  aria-label="Increase carry"
                  disabled={locked || practiceCarry >= 19}
                  onClick={() => {
                    sound.play('tap');
                    setPracticeCarry((c) => Math.min(19, c + 1));
                  }}
                  className="cc-carry-ctrl h-11 min-h-[44px] min-w-[44px] rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] text-[var(--ink)] grid place-items-center active:scale-[0.95] transition-transform disabled:opacity-35 disabled:pointer-events-none"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <button
                type="button"
                aria-label="Clear carry"
                disabled={locked || practiceCarry === 0}
                onClick={() => {
                  sound.play('tap');
                  setPracticeCarry(0);
                }}
                className="cc-carry-ctrl h-11 min-h-[44px] min-w-[56px] px-3 rounded-xl text-xs font-semibold text-[var(--mute)] hover:text-[var(--ink)] hover:bg-[var(--surface-alt)] transition-colors disabled:opacity-35 disabled:pointer-events-none shrink-0"
              >
                Clear
              </button>
            </div>
          )}

          {/* Always-Visible Left Over Strip (Guided Short Division) */}
          {showLeftoverStrip && divisionStepParts && (
            <div
              data-testid="leftover-strip"
              role="status"
              aria-live="polite"
              aria-label="Left over carried into the current step"
              className="cc-carry-strip shrink-0 w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-1 flex items-center justify-between gap-2 min-h-[36px]"
            >
              <span className="text-xs font-semibold text-[var(--mute)] shrink-0">
                Left over
              </span>

              <div className="flex items-center gap-2 min-w-0">
                <span
                  data-testid="leftover-value"
                  className={`min-w-[2.4ch] h-7 px-2 rounded-lg border font-num text-sm font-bold grid place-items-center transition-colors shrink-0 ${
                    carry > 0
                      ? 'bg-[var(--carry-soft)] border-[var(--carry)]/40 text-[var(--carry)]'
                      : 'bg-[var(--surface-alt)] border-transparent text-[var(--mute)]'
                  }`}
                >
                  {carry}
                </span>
                <span className="text-[11px] font-medium text-[var(--mute)] truncate">
                  {divisionStepParts.isFirstStep
                    ? 'Starting at the left'
                    : carry > 0
                    ? `joins ${String(activeTechQuestion?.question.operands[0] ?? '').charAt(divisionStepParts.dividendStartIdx)} → ${divisionStepParts.workingNumber}`
                    : `next digit ${divisionStepParts.workingNumber}`}
                </span>
              </div>
            </div>
          )}

          {/* Always-Visible Running Total Strip (Guided Percentages) */}
          {showRunningTotalStrip && percentageStepParts && (
            <div
              data-testid="running-total-strip"
              role="status"
              aria-live="polite"
              aria-label="Running total for the current percentage calculation"
              className="cc-carry-strip shrink-0 w-full rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-1 flex items-center justify-between gap-2 min-h-[36px]"
            >
              <span className="text-xs font-semibold text-[var(--mute)] shrink-0">
                Running total
              </span>

              <div className="flex items-center gap-2 min-w-0">
                <span
                  data-testid="running-total-value"
                  className={`min-w-[2.6ch] h-7 px-2 rounded-lg border font-num text-sm font-bold grid place-items-center transition-colors shrink-0 ${
                    percentageStepParts.runningTotalBeforeHundredths > 0
                      ? 'bg-[var(--carry-soft)] border-[var(--carry)]/40 text-[var(--carry)]'
                      : 'bg-[var(--surface-alt)] border-transparent text-[var(--mute)]'
                  }`}
                >
                  {formatHundredths(percentageStepParts.runningTotalBeforeHundredths)}
                </span>
                <span className="text-[11px] font-medium text-[var(--mute)] truncate">
                  {percentageStepParts.stepIndex === 0
                    ? 'Find 10% first'
                    : percentageStepParts.kind === 'total'
                    ? `10% = ${formatHundredths(percentageStepParts.tenPctHundredths)} · 5% = ${formatHundredths(percentageStepParts.fivePctHundredths)}`
                    : `10% = ${formatHundredths(percentageStepParts.tenPctHundredths)}`}
                </span>
              </div>
            </div>
          )}

          {/* Number Pad (Thumb Zone) */}
          <div data-testid="number-pad-wrap" className="shrink-0">
            <NumberPad
              padStyle={padStyle}
              guided={guided}
              helpAllowed={helpAllowed}
              disabled={locked || racePaused}
              allowDecimal={operation === 'percentages'}
              onKey={handleKeyPress}
            />
          </div>
        </div>
      )}

      {/* Race Paused Overlay (stays paused until the player taps Resume) */}
      {!isEmbeddedLesson &&
        mode === 'race' &&
        racePaused &&
        (phase === 'countdown' || phase === 'playing') && (
          <div
            data-testid="race-pause-overlay"
            role="dialog"
            aria-modal="true"
            aria-labelledby="race-paused-title"
            className="absolute inset-0 z-30 flex items-center justify-center p-4 bg-[var(--bg)]/85 backdrop-blur-xs"
          >
            <div className="cc-card w-full max-w-[280px] rounded-2xl border border-[var(--line-strong)] bg-[var(--surface)] p-5 text-center space-y-3 shadow-lg">
              <h2
                id="race-paused-title"
                className="font-display text-2xl font-bold text-[var(--ink)]"
              >
                Paused
              </h2>
              <p className="text-sm text-[var(--mute)]">
                {phase === 'countdown'
                  ? 'Get ready to resume your race.'
                  : `${Math.ceil(raceLeftMs / 1000)}s left`}
              </p>
              <button
                type="button"
                data-testid="race-resume-btn"
                onClick={resumeRace}
                className="w-full min-h-[48px] rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

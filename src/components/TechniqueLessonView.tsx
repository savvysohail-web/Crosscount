import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Lightbulb,
  Play,
  RotateCcw,
  Target,
  Trophy,
} from 'lucide-react';
import { LEARNING_CATEGORIES, TechniqueDef } from '../data/techniques';
import { Difficulty, PadStyleId, TechniqueProgress, TopicId } from '../types/game';
import {
  DIFFICULTY_LABELS,
  applyDecimalInput,
  formatPercentageNumber,
  parseExactHundredths,
} from '../utils/math';
import { getTodayKey } from '../utils/progression';
import {
  MIN_PRACTICE_SHARE_ATTEMPTS,
  buildPracticeSharePayload,
} from '../utils/share';
import {
  TechniqueQuestion,
  computeTechniqueMastery,
  generateTechniqueQuestion,
  validateTechniqueAnswer,
} from '../utils/techniquePractice';
import { sound } from '../utils/sound';
import { CompactNumericPad } from './NumberPad';
import { ShareResultActions } from './ShareResultActions';

type LessonStage = 'intro' | 'example' | 'guided' | 'practice';

export interface TechniqueAttemptPayload {
  techniqueId: string;
  category: TopicId;
  difficulty?: Difficulty;
  correct: boolean;
  timeSec: number;
  questionKey?: string;
  questionPrompt?: string;
  operands?: [number, number];
  correctAnswer?: number;
  userAnswer?: string | null;
}

export interface TechniqueSessionFinishPayload {
  techniqueId: string;
  category: TopicId;
  difficulty: Difficulty;
  attempted: number;
  correct: number;
  avgTimeSec: number | null;
  bestTimeSec?: number | null;
  passed: boolean;
}

interface TechniqueLessonViewProps {
  technique: TechniqueDef;
  progress?: TechniqueProgress;
  initialDifficulty: Difficulty;
  padStyle?: PadStyleId;
  hideBackButton?: boolean;
  backLabel?: string;
  onBackToLibrary: () => void;
  onOpenClassicCrosswise?: (mode: 'learn' | 'practice') => void;
  onMarkStarted: (techniqueId: string) => void;
  onRecordPracticeAttempt: (payload: TechniqueAttemptPayload) => { xpGained: number };
  onFinishPracticeSet: (payload: TechniqueSessionFinishPayload) => {
    xpGained: number;
    newlyCompleted: boolean;
    newlyMastered: boolean;
  };
}

const STAGE_TABS: Array<{ id: LessonStage; label: string }> = [
  { id: 'intro', label: '1. Overview' },
  { id: 'example', label: '2. Example' },
  { id: 'guided', label: '3. Guided' },
  { id: 'practice', label: '4. Practice' },
];

export const TechniqueLessonView: React.FC<TechniqueLessonViewProps> = ({
  technique,
  progress,
  initialDifficulty,
  padStyle = 'classic',
  hideBackButton = false,
  backLabel = 'Learning Library',
  onBackToLibrary,
  onOpenClassicCrosswise,
  onMarkStarted,
  onRecordPracticeAttempt,
  onFinishPracticeSet,
}) => {
  const [stage, setStage] = useState<LessonStage>('intro');

  // Mark lesson as started on open (does NOT mark it completed or mastered)
  useEffect(() => {
    onMarkStarted(technique.id);
  }, [onMarkStarted, technique.id]);

  const categoryMeta = useMemo(
    () => LEARNING_CATEGORIES.find((c) => c.id === technique.category),
    [technique.category]
  );

  const mastery = useMemo(
    () => computeTechniqueMastery(progress, technique),
    [progress, technique]
  );

  // ---------------------------------------------------------------------------
  // Stage 2: Worked Example State
  // ---------------------------------------------------------------------------
  const workedSteps = technique.workedExample?.steps ?? [];
  const [revealedCount, setRevealedCount] = useState<number>(1);

  // ---------------------------------------------------------------------------
  // Stage 3: Interactive Guided Example State (never counted in practice stats)
  // ---------------------------------------------------------------------------
  const guidedSteps = technique.interactiveExample?.steps ?? [];
  const [guidedIdx, setGuidedIdx] = useState<number>(0);
  const [guidedInput, setGuidedInput] = useState<string>('');
  const [guidedHintOpen, setGuidedHintOpen] = useState<boolean>(false);
  const [guidedStepRevealed, setGuidedStepRevealed] = useState<boolean>(false);
  const [guidedStatus, setGuidedStatus] = useState<'idle' | 'ok' | 'bad'>('idle');
  const [guidedDone, setGuidedDone] = useState<boolean>(false);

  const resetGuided = useCallback(() => {
    sound.play('tap');
    setGuidedIdx(0);
    setGuidedInput('');
    setGuidedHintOpen(false);
    setGuidedStepRevealed(false);
    setGuidedStatus('idle');
    setGuidedDone(false);
  }, []);

  const isPctTechnique = technique.category === 'percentages';

  const handleGuidedDigit = useCallback(
    (d: string) => {
      if (guidedDone || guidedStepRevealed) return;
      if (isPctTechnique) {
        if (!/^[0-9.]$/.test(d)) return;
        setGuidedStatus('idle');
        setGuidedInput((prev) => {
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
      setGuidedStatus('idle');
      setGuidedInput((prev) => (prev.length < 5 ? prev + d : prev));
    },
    [guidedDone, guidedStepRevealed, isPctTechnique]
  );

  const handleGuidedSubmit = useCallback(() => {
    if (guidedDone || guidedSteps.length === 0) return;
    if (guidedStepRevealed) {
      sound.play('tap');
      if (guidedIdx + 1 >= guidedSteps.length) {
        setGuidedDone(true);
      } else {
        setGuidedIdx((i) => i + 1);
        setGuidedInput('');
        setGuidedHintOpen(false);
        setGuidedStepRevealed(false);
        setGuidedStatus('idle');
      }
      return;
    }

    const current = guidedSteps[guidedIdx];
    const trimmed = guidedInput.trim();
    if (!trimmed) return;
    const isRight = isPctTechnique
      ? parseExactHundredths(trimmed) === Math.round(current.expectedAnswer * 100)
      : Number(trimmed) === current.expectedAnswer;
    if (isRight) {
      sound.play('correct');
      setGuidedStatus('ok');
      setGuidedStepRevealed(true);
    } else {
      sound.play('incorrect');
      setGuidedStatus('bad');
    }
  }, [guidedDone, guidedIdx, guidedInput, guidedStepRevealed, guidedSteps, isPctTechnique]);

  // ---------------------------------------------------------------------------
  // Stage 4: Independent Practice Engine State
  // ---------------------------------------------------------------------------
  const totalQuestions = technique.completionCriteria.practiceQuestionCount;
  const [difficulty, setDifficulty] = useState<Difficulty>(initialDifficulty);
  const recentKeysRef = useRef<Set<string>>(new Set());

  const [question, setQuestion] = useState<TechniqueQuestion | null>(() =>
    generateTechniqueQuestion(technique, initialDifficulty, new Set())
  );

  useEffect(() => {
    if (question) {
      recentKeysRef.current.add(question.key);
    }
  }, [question]);
  const [qIndex, setQIndex] = useState<number>(0);
  const [inputVal, setInputVal] = useState<string>('');
  const [attemptState, setAttemptState] = useState<
    'answering' | 'retry' | 'resolved'
  >('answering');
  const [resolvedCorrect, setResolvedCorrect] = useState<boolean>(false);
  const [hadFirstTryMiss, setHadFirstTryMiss] = useState<boolean>(false);
  const [sessionFirstTryCorrect, setSessionFirstTryCorrect] = useState<number>(0);
  const [sessionXpEarned, setSessionXpEarned] = useState<number>(0);
  const [sessionTimes, setSessionTimes] = useState<number[]>([]);
  const [elapsedDisplay, setElapsedDisplay] = useState<string>('0.0');
  const qAccumulatedMsRef = useRef<number>(0);
  const qStartRef = useRef<number | null>(null);
  const recordedCurrentQuestionRef = useRef<boolean>(false);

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

  const [completionResult, setCompletionResult] = useState<{
    attempted: number;
    correct: number;
    accuracy: number;
    avgTimeSec: number | null;
    xpEarned: number;
    passed: boolean;
    newlyCompleted: boolean;
    newlyMastered: boolean;
    dateKey: string;
  } | null>(null);

  const startPracticeSet = useCallback(
    (targetDiff: Difficulty) => {
      recentKeysRef.current = new Set();
      const firstQ = generateTechniqueQuestion(
        technique,
        targetDiff,
        recentKeysRef.current
      );
      if (firstQ) recentKeysRef.current.add(firstQ.key);

      setDifficulty(targetDiff);
      setQuestion(firstQ);
      setQIndex(0);
      setInputVal('');
      setAttemptState('answering');
      setResolvedCorrect(false);
      setHadFirstTryMiss(false);
      setSessionFirstTryCorrect(0);
      setSessionXpEarned(0);
      setSessionTimes([]);
      setCompletionResult(null);
      recordedCurrentQuestionRef.current = false;
      resetQuestionTimer(!document.hidden);
    },
    [resetQuestionTimer, technique]
  );

  // Live timer during independent practice (paused off-stage, when resolved, or when tab is hidden)
  useEffect(() => {
    const shouldRun =
      stage === 'practice' && !completionResult && attemptState !== 'resolved';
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
    attemptState,
    completionResult,
    getElapsedMs,
    pauseQuestionTimer,
    resumeQuestionTimer,
    stage,
  ]);

  const handlePracticeDigit = useCallback(
    (d: string) => {
      if (attemptState === 'resolved' || completionResult) return;
      if (isPctTechnique) {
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
      setInputVal((prev) => (prev.length < 6 ? prev + d : prev));
    },
    [attemptState, completionResult, isPctTechnique]
  );

  const handlePracticeSubmit = useCallback(() => {
    if (!question || completionResult) return;

    if (attemptState === 'resolved') {
      // Advance to next question or finish set
      sound.play('tap');
      const nextIdx = qIndex + 1;
      if (nextIdx >= totalQuestions) {
        const attempted = totalQuestions;
        const correct = sessionFirstTryCorrect;
        const accuracy = Math.round((correct / attempted) * 100);
        const avgTimeSec =
          sessionTimes.length > 0
            ? Number(
                (
                  sessionTimes.reduce((sum, t) => sum + t, 0) / sessionTimes.length
                ).toFixed(2)
              )
            : null;
        const bestTimeSec =
          sessionTimes.length > 0
            ? Number(Math.min(...sessionTimes).toFixed(2))
            : null;
        const passed = accuracy >= technique.completionCriteria.minAccuracyPct;
        const finishRes = onFinishPracticeSet({
          techniqueId: technique.id,
          category: technique.category,
          difficulty,
          attempted,
          correct,
          avgTimeSec,
          bestTimeSec,
          passed,
        });
        sound.play(passed ? 'challenge' : 'raceEnd');
        setCompletionResult({
          attempted,
          correct,
          accuracy,
          avgTimeSec,
          xpEarned: sessionXpEarned + finishRes.xpGained,
          passed,
          newlyCompleted: finishRes.newlyCompleted,
          newlyMastered: finishRes.newlyMastered,
          dateKey: getTodayKey(),
        });
        return;
      }

      const nextQ = generateTechniqueQuestion(
        technique,
        difficulty,
        recentKeysRef.current
      );
      if (nextQ) recentKeysRef.current.add(nextQ.key);
      setQuestion(nextQ);
      setQIndex(nextIdx);
      setInputVal('');
      setAttemptState('answering');
      setResolvedCorrect(false);
      setHadFirstTryMiss(false);
      recordedCurrentQuestionRef.current = false;
      resetQuestionTimer(!document.hidden);
      return;
    }

    const trimmed = inputVal.trim();
    if (!trimmed) return;

    const elapsedSec = Math.max(0.3, getElapsedMs() / 1000);
    const isRight = validateTechniqueAnswer(question, trimmed);

    if (isRight) {
      pauseQuestionTimer();
      sound.play('correct');
      const cleanFirstTry = !hadFirstTryMiss;
      if (!recordedCurrentQuestionRef.current) {
        recordedCurrentQuestionRef.current = true;
        const res = onRecordPracticeAttempt({
          techniqueId: technique.id,
          category: technique.category,
          difficulty,
          correct: true,
          timeSec: elapsedSec,
          questionKey: question.key,
          questionPrompt: question.prompt,
          operands: question.operands,
          correctAnswer: question.correctAnswer,
          userAnswer: trimmed,
        });
        setSessionXpEarned((xp) => xp + res.xpGained);
        setSessionFirstTryCorrect((c) => c + 1);
        setSessionTimes((t) => [...t, elapsedSec]);
      } else if (cleanFirstTry) {
        setSessionFirstTryCorrect((c) => c + 1);
      }
      setResolvedCorrect(true);
      setAttemptState('resolved');
    } else {
      sound.play('incorrect');
      setHadFirstTryMiss(true);
      if (!recordedCurrentQuestionRef.current) {
        recordedCurrentQuestionRef.current = true;
        const res = onRecordPracticeAttempt({
          techniqueId: technique.id,
          category: technique.category,
          difficulty,
          correct: false,
          timeSec: elapsedSec,
          questionKey: question.key,
          questionPrompt: question.prompt,
          operands: question.operands,
          correctAnswer: question.correctAnswer,
          userAnswer: trimmed,
        });
        setSessionXpEarned((xp) => xp + res.xpGained);
      }
      setInputVal('');
      setAttemptState('retry');
    }
  }, [
    attemptState,
    completionResult,
    difficulty,
    getElapsedMs,
    hadFirstTryMiss,
    inputVal,
    onFinishPracticeSet,
    onRecordPracticeAttempt,
    pauseQuestionTimer,
    qIndex,
    question,
    resetQuestionTimer,
    sessionFirstTryCorrect,
    sessionTimes,
    sessionXpEarned,
    technique,
    totalQuestions,
  ]);

  const handlePracticeReveal = useCallback(() => {
    if (!question || attemptState === 'resolved' || completionResult) return;
    sound.play('tap');
    const elapsedSec = Math.max(0.3, getElapsedMs() / 1000);
    pauseQuestionTimer();
    if (!recordedCurrentQuestionRef.current) {
      recordedCurrentQuestionRef.current = true;
      onRecordPracticeAttempt({
        techniqueId: technique.id,
        category: technique.category,
        difficulty,
        correct: false,
        timeSec: elapsedSec,
        questionKey: question.key,
        questionPrompt: question.prompt,
        operands: question.operands,
        correctAnswer: question.correctAnswer,
        userAnswer: null,
      });
    }
    setHadFirstTryMiss(true);
    setResolvedCorrect(false);
    setAttemptState('resolved');
  }, [
    attemptState,
    completionResult,
    difficulty,
    getElapsedMs,
    onRecordPracticeAttempt,
    pauseQuestionTimer,
    question,
    technique,
  ]);

  // Keyboard shortcuts for Guided & Practice stages
  useEffect(() => {
    if (stage !== 'guided' && stage !== 'practice') return;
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
      if (/^[0-9]$/.test(e.key) || (e.key === '.' && isPctTechnique)) {
        if (e.repeat) return;
        e.preventDefault();
        if (stage === 'guided') handleGuidedDigit(e.key);
        else handlePracticeDigit(e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        sound.play('tap');
        if (stage === 'guided' && !guidedStepRevealed) {
          setGuidedInput((prev) => prev.slice(0, -1));
        } else if (stage === 'practice' && attemptState !== 'resolved') {
          setInputVal((prev) => prev.slice(0, -1));
        }
      } else if (e.key === 'Enter') {
        if (e.repeat) return;
        e.preventDefault();
        if (stage === 'guided') handleGuidedSubmit();
        else handlePracticeSubmit();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    attemptState,
    guidedStepRevealed,
    handleGuidedDigit,
    handleGuidedSubmit,
    handlePracticeDigit,
    handlePracticeSubmit,
    isPctTechnique,
    stage,
  ]);

  const activeGuidedStep = guidedSteps[guidedIdx];

  return (
    <div className="space-y-5 pb-6">
      {/* Lesson Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        {!hideBackButton ? (
          <button
            type="button"
            onClick={() => {
              sound.play('tap');
              onBackToLibrary();
            }}
            className="h-10 px-3 -ml-2 rounded-xl inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--mute)] hover:text-[var(--ink)] hover:bg-[var(--surface-alt)] transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{backLabel}</span>
          </button>
        ) : (
          <span className="text-xs font-semibold text-[var(--accent)]">
            Structured Lesson
          </span>
        )}

        <div className="flex items-center gap-2 text-xs text-[var(--mute)]">
          <span>{categoryMeta?.name ?? technique.category}</span>
          <span aria-hidden="true">·</span>
          <span>{technique.difficulty}</span>
          <span aria-hidden="true">·</span>
          <span
            className={`font-semibold ${
              mastery.status === 'mastered'
                ? 'text-[var(--ok)]'
                : mastery.status === 'practised'
                ? 'text-[var(--ink)]'
                : 'text-[var(--mute)]'
            }`}
          >
            {mastery.label}
          </span>
        </div>
      </div>

      {/* Title Banner */}
      <header className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-[var(--ink)]">
          {technique.name}
        </h1>
        <p className="text-sm text-[var(--mute)] max-w-2xl">
          {technique.shortDescription}
        </p>
      </header>

      {/* 4-Stage Stepper Navigation */}
      <nav
        aria-label="Lesson stages"
        className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1 rounded-xl bg-[var(--surface-alt)] border border-[var(--line)]"
      >
        {STAGE_TABS.map((tab) => {
          const active = stage === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                sound.play('tap');
                if (tab.id === 'practice' && stage !== 'practice') {
                  if (!completionResult && attemptState !== 'resolved') {
                    resetQuestionTimer(!document.hidden);
                  }
                } else if (tab.id !== 'practice' && stage === 'practice') {
                  pauseQuestionTimer();
                }
                setStage(tab.id);
              }}
              className={`min-h-[44px] px-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                active
                  ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                  : 'text-[var(--mute)] hover:text-[var(--ink)]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* =================================================================== */}
      {/* STAGE 1: INTRODUCTION                                               */}
      {/* =================================================================== */}
      {stage === 'intro' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <section className="lg:col-span-8 cc-card rounded-2xl p-5 space-y-5">
            <div className="space-y-1.5">
              <h2 className="font-display text-base font-bold text-[var(--ink)]">
                What this technique does
              </h2>
              <p className="text-sm text-[var(--mute)] leading-relaxed">
                {technique.whatItDoes}
              </p>
            </div>

            <div className="border-t border-[var(--line)] pt-4 space-y-1.5">
              <h3 className="font-display text-sm font-bold text-[var(--ink)]">
                When it is useful
              </h3>
              <p className="text-sm text-[var(--mute)] leading-relaxed">
                {technique.whenUseful}
              </p>
            </div>

            <div className="border-t border-[var(--line)] pt-4 space-y-1.5">
              <h3 className="font-display text-sm font-bold text-[var(--ink)]">
                When not to use it &amp; edge cases
              </h3>
              <p className="text-sm text-[var(--mute)] leading-relaxed">
                {technique.whenNotToUse}
              </p>
            </div>

            {technique.exactRule && (
              <div className="border-t border-[var(--line)] pt-4">
                <div className="rounded-xl bg-[var(--surface-alt)] border border-[var(--line)] p-3.5 space-y-1">
                  <div className="font-display text-xs font-bold uppercase tracking-wide text-[var(--ink)]">
                    Exact Rule
                  </div>
                  <p className="text-sm font-medium text-[var(--ink)] leading-relaxed">
                    {technique.exactRule}
                  </p>
                </div>
              </div>
            )}

            {technique.methodSteps && technique.methodSteps.length > 0 && (
              <div className="border-t border-[var(--line)] pt-4 space-y-2">
                <h3 className="font-display text-sm font-bold text-[var(--ink)]">
                  Method steps
                </h3>
                <ol className="space-y-1.5 text-sm text-[var(--mute)] list-decimal pl-5 leading-relaxed">
                  {technique.methodSteps.map((stepLine, idx) => (
                    <li key={idx}>{stepLine}</li>
                  ))}
                </ol>
              </div>
            )}

            {technique.progressiveExamples && technique.progressiveExamples.length > 0 && (
              <div className="border-t border-[var(--line)] pt-4 space-y-2">
                <h3 className="font-display text-sm font-bold text-[var(--ink)]">
                  Progressive examples
                </h3>
                <div className="divide-y divide-[var(--line)] rounded-xl border border-[var(--line)] bg-[var(--surface-alt)]/60 px-3.5">
                  {technique.progressiveExamples.map((ex, idx) => (
                    <div key={`${ex.level}-${ex.expression}-${idx}`} className="py-2.5 space-y-1">
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <span className="text-xs font-semibold text-[var(--mute)]">
                          {ex.level}
                        </span>
                        <span className="font-mono-num text-sm font-bold text-[var(--ink)]">
                          {ex.expression} = {ex.answer}
                        </span>
                      </div>
                      <p className="text-xs text-[var(--mute)] leading-relaxed">
                        {ex.walkThrough}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {technique.commonMistake && (
              <div className="border-t border-[var(--line)] pt-4 space-y-1.5">
                <h3 className="font-display text-sm font-bold text-[var(--ink)]">
                  Common mistake to watch for
                </h3>
                <p className="text-sm text-[var(--mute)] leading-relaxed">
                  {technique.commonMistake}
                </p>
              </div>
            )}

            <div className="border-t border-[var(--line)] pt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div>
                <div className="text-[var(--mute)] font-medium">Supported Range</div>
                <div className="font-num font-bold text-sm text-[var(--ink)] mt-0.5">
                  {technique.supportedRange}
                </div>
              </div>
              <div>
                <div className="text-[var(--mute)] font-medium">Prerequisites</div>
                <div className="text-sm text-[var(--ink)] font-medium mt-0.5">
                  {technique.prerequisites.join(' · ')}
                </div>
              </div>
            </div>

            <div className="border-t border-[var(--line)] pt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  sound.play('tap');
                  setRevealedCount(1);
                  setStage('example');
                }}
                className="h-11 px-5 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold inline-flex items-center gap-2 active:scale-[0.98] transition-transform"
              >
                <BookOpen className="w-4 h-4" />
                <span>Step-by-Step Example</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  sound.play('tap');
                  startPracticeSet(difficulty);
                  setStage('practice');
                }}
                className="h-11 px-4 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] text-sm font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] inline-flex items-center gap-2 transition-colors"
              >
                <Target className="w-4 h-4" />
                <span>Jump to Practice</span>
              </button>

              {technique.supportsClassicArena && onOpenClassicCrosswise && (
                <button
                  type="button"
                  onClick={() => {
                    sound.play('tap');
                    onOpenClassicCrosswise('learn');
                  }}
                  className="h-11 px-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] inline-flex items-center gap-2 transition-colors"
                >
                  <Play className="w-4 h-4" />
                  <span>
                    {technique.id === 'crosswise-2digit'
                      ? 'Open 3-Move Board'
                      : 'Open Guided Board'}
                  </span>
                </button>
              )}
            </div>
          </section>

          {/* Saved Progress Card */}
          <aside className="lg:col-span-4 cc-card rounded-2xl p-5 space-y-4">
            <h2 className="font-display text-base font-bold text-[var(--ink)]">
              Your Technique Progress
            </h2>

            <div className="divide-y divide-[var(--line)] text-sm">
              <div className="py-2.5 first:pt-0 flex items-center justify-between">
                <span className="text-xs text-[var(--mute)]">Status</span>
                <span className="font-semibold text-[var(--ink)]">{mastery.label}</span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-xs text-[var(--mute)]">Practice sets completed</span>
                <span className="font-num font-bold text-[var(--ink)]">
                  {mastery.lessonsCompleted}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-xs text-[var(--mute)]">Questions attempted</span>
                <span className="font-num font-bold text-[var(--ink)]">
                  {mastery.attempted}
                </span>
              </div>
              <div className="py-2.5 flex items-center justify-between">
                <span className="text-xs text-[var(--mute)]">Accuracy</span>
                <span className="font-num font-bold text-[var(--ink)]">
                  {mastery.accuracyPct !== null ? `${mastery.accuracyPct}%` : '—'}
                </span>
              </div>
              <div className="py-2.5 last:pb-0 flex items-center justify-between">
                <span className="text-xs text-[var(--mute)]">Best set score</span>
                <span className="font-num font-bold text-[var(--ink)]">
                  {progress && progress.bestScore > 0
                    ? `${progress.bestScore}/${technique.completionCriteria.practiceQuestionCount} · ${progress.bestAccuracy}%`
                    : '—'}
                </span>
              </div>
            </div>

            <div className="border-t border-[var(--line)] pt-3 text-xs text-[var(--mute)] leading-relaxed">
              Complete a {technique.completionCriteria.practiceQuestionCount}-question
              independent practice set at {technique.completionCriteria.minAccuracyPct}%+
              accuracy to mark this lesson complete. Mastery requires{' '}
              {technique.completionCriteria.masteryMinAttempts}+ attempts at{' '}
              {technique.completionCriteria.masteryMinAccuracyPct}%+ accuracy.
            </div>
          </aside>
        </div>
      )}

      {/* =================================================================== */}
      {/* STAGE 2: PROGRESSIVE WORKED EXAMPLE                                 */}
      {/* =================================================================== */}
      {stage === 'example' && technique.workedExample && (
        <section className="cc-card-featured rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-[var(--mute)] font-medium">
                Worked Example · Step {revealedCount} of {workedSteps.length}
              </div>
              <div className="font-num text-3xl sm:text-4xl font-bold text-[var(--ink)] mt-1">
                {technique.workedExample.expression}
                {revealedCount === workedSteps.length && (
                  <span className="text-[var(--ok)]">
                    {' '}
                    = {technique.workedExample.answer}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                sound.play('tap');
                setRevealedCount(1);
              }}
              className="h-10 px-3.5 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restart</span>
            </button>
          </div>

          <p className="text-xs sm:text-sm text-[var(--mute)] leading-relaxed border-y border-[var(--line)] py-3">
            {technique.workedExample.summary}
          </p>

          <div className="divide-y divide-[var(--line)]">
            {workedSteps.slice(0, revealedCount).map((step, idx) => {
              const isLatest = idx === revealedCount - 1;
              return (
                <div
                  key={step.title}
                  className={`py-4 first:pt-0 last:pb-0 space-y-2 ${
                    isLatest ? 'opacity-100' : 'opacity-85'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-display text-sm font-bold text-[var(--ink)]">
                      {step.title}
                    </span>
                    <span className="font-mono-num text-xs font-semibold text-[var(--accent)]">
                      {step.highlight}
                    </span>
                  </div>

                  <div className="font-mono-num text-base sm:text-lg font-bold text-[var(--ink)] bg-[var(--surface-alt)] rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 min-w-0">
                    <span className="break-words">{step.formula}</span>
                    <span className="text-xs font-semibold text-[var(--ok)]">
                      {step.runningResult}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-[var(--mute)] leading-relaxed">
                    <span className="font-semibold text-[var(--ink)]">Why it works: </span>
                    {step.why}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Step Controls */}
          <div className="border-t border-[var(--line)] pt-4 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              disabled={revealedCount <= 1}
              onClick={() => {
                sound.play('tap');
                setRevealedCount((c) => Math.max(1, c - 1));
              }}
              className="h-11 px-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] inline-flex items-center gap-1.5 disabled:opacity-40 disabled:pointer-events-none"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Previous Step</span>
            </button>

            {revealedCount < workedSteps.length ? (
              <button
                type="button"
                onClick={() => {
                  sound.play('tap');
                  setRevealedCount((c) => Math.min(workedSteps.length, c + 1));
                }}
                className="h-11 px-5 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-transform"
              >
                <span>Next Step</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  sound.play('tap');
                  resetGuided();
                  setStage('guided');
                }}
                className="h-11 px-5 rounded-xl bg-[var(--ok)] text-white text-sm font-semibold inline-flex items-center gap-1.5 active:scale-[0.98] transition-transform"
              >
                <span>Try Guided Example</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            )}
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* STAGE 3: INTERACTIVE GUIDED EXAMPLE                                 */}
      {/* =================================================================== */}
      {stage === 'guided' && technique.interactiveExample && (
        <section className="cc-card-featured rounded-2xl p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-xs text-[var(--mute)]">
                Guided Example · Does not count toward practice stats
              </div>
              <div className="font-num text-3xl font-bold text-[var(--ink)] mt-1">
                {technique.interactiveExample.expression}
                {guidedDone && (
                  <span className="text-[var(--ok)]">
                    {' '}
                    = {technique.interactiveExample.answer}
                  </span>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={resetGuided}
              className="h-10 px-3.5 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] inline-flex items-center gap-1.5"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Restart</span>
            </button>
          </div>

          <p className="text-xs sm:text-sm text-[var(--mute)]">
            {technique.interactiveExample.intro}
          </p>

          {/* Completed steps history */}
          {guidedIdx > 0 && (
            <div className="divide-y divide-[var(--line)] border-t border-[var(--line)] pt-2">
              {guidedSteps.slice(0, guidedDone ? guidedSteps.length : guidedIdx).map((st, idx) => (
                <div key={idx} className="py-2 flex items-center justify-between gap-3 text-xs">
                  <span className="text-[var(--mute)]">{st.prompt}</span>
                  <span className="font-mono-num font-bold text-[var(--ok)] shrink-0">
                    {st.expectedAnswer}
                  </span>
                </div>
              ))}
            </div>
          )}

          {guidedDone ? (
            <div className="border-t border-[var(--line)] pt-4 space-y-4">
              <div className="rounded-xl bg-[var(--ok-soft)] border border-[var(--ok)]/30 p-4 flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-[var(--ok)] shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-[var(--ink)]">
                    Guided example complete: {technique.interactiveExample.expression} ={' '}
                    {technique.interactiveExample.answer}
                  </div>
                  <p className="text-xs text-[var(--mute)] mt-0.5">
                    Ready to solve problems independently without step prompts?
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  sound.play('tap');
                  startPracticeSet(difficulty);
                  setStage('practice');
                }}
                className="w-full sm:w-auto h-11 px-6 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                <span>Start Independent Practice</span>
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          ) : activeGuidedStep ? (
            <div className="border-t border-[var(--line)] pt-4 space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-[var(--mute)]">
                <span>
                  Step {guidedIdx + 1} of {guidedSteps.length}
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      sound.play('tap');
                      setGuidedHintOpen((v) => !v);
                    }}
                    className="min-h-[44px] px-3 rounded-lg border border-[var(--line)] bg-[var(--surface-alt)] text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>{guidedHintOpen ? 'Hide Hint' : 'Hint'}</span>
                  </button>
                  {!guidedStepRevealed && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.play('tap');
                        setGuidedInput(String(activeGuidedStep.expectedAnswer));
                        setGuidedStepRevealed(true);
                        setGuidedStatus('ok');
                      }}
                      className="min-h-[44px] px-3 rounded-lg border border-[var(--line)] bg-[var(--surface)] text-xs font-semibold text-[var(--ink)] inline-flex items-center gap-1"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Show Next Step</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="text-sm sm:text-base font-semibold text-[var(--ink)]">
                {activeGuidedStep.prompt}
              </div>

              {guidedHintOpen && (
                <p className="text-xs text-[var(--carry)] bg-[var(--carry-soft)] rounded-xl px-3.5 py-2.5">
                  {activeGuidedStep.hint}
                </p>
              )}

              {/* Answer readout (Check lives on CompactNumericPad below while answering) */}
              <div className="flex items-center gap-3">
                <div
                  className={`flex-1 h-12 rounded-xl border px-4 flex items-center justify-between font-num text-xl font-bold ${
                    guidedStatus === 'ok'
                      ? 'border-[var(--ok)] bg-[var(--ok-soft)] text-[var(--ok)]'
                      : guidedStatus === 'bad'
                      ? 'border-[var(--bad)] bg-[var(--bad-soft)] text-[var(--bad)]'
                      : 'border-[var(--line-strong)] bg-[var(--surface-alt)] text-[var(--ink)]'
                  }`}
                >
                  <span>{guidedInput || '?'}</span>
                  {guidedStatus === 'bad' && (
                    <span className="text-xs font-sans font-semibold">Try again</span>
                  )}
                </div>

                {guidedStepRevealed && (
                  <button
                    type="button"
                    onClick={handleGuidedSubmit}
                    className="h-12 px-5 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold shrink-0"
                  >
                    {guidedIdx + 1 >= guidedSteps.length ? 'Finish' : 'Next Step'}
                  </button>
                )}
              </div>

              {guidedStepRevealed && (
                <div className="rounded-xl bg-[var(--ok-soft)] border border-[var(--ok)]/30 px-3.5 py-2.5 text-xs text-[var(--ink)]">
                  {activeGuidedStep.explanation}
                </div>
              )}

              {/* Touch-friendly keypad */}
              {!guidedStepRevealed && (
                <CompactNumericPad
                  padStyle={padStyle}
                  allowDecimal={isPctTechnique}
                  onDigit={handleGuidedDigit}
                  onDelete={() => {
                    sound.play('tap');
                    setGuidedInput((prev) => prev.slice(0, -1));
                  }}
                  onSubmit={handleGuidedSubmit}
                  submitDisabled={!guidedInput}
                  submitLabel="Check"
                />
              )}
            </div>
          ) : null}
        </section>
      )}

      {/* =================================================================== */}
      {/* STAGE 4: INDEPENDENT PRACTICE & LESSON COMPLETION                   */}
      {/* =================================================================== */}
      {stage === 'practice' && (
        <section className="space-y-4">
          {/* Difficulty & Set Progress Bar */}
          <div className="cc-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Practice difficulty"
              className="flex items-center gap-1 p-1 rounded-xl bg-[var(--surface-alt)] border border-[var(--line)]"
            >
              {([0, 1, 2] as Difficulty[]).map((d) => {
                const active = difficulty === d;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => {
                      sound.play('tap');
                      startPracticeSet(d);
                    }}
                    className={`min-h-[44px] px-3 rounded-lg text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[var(--surface)] text-[var(--ink)] shadow-xs'
                        : 'text-[var(--mute)] hover:text-[var(--ink)]'
                    }`}
                  >
                    {DIFFICULTY_LABELS[d]}
                  </button>
                );
              })}
            </div>

            {!completionResult && (
              <div className="flex items-center gap-4 text-xs font-num text-[var(--mute)]">
                <span>
                  Question <b className="text-[var(--ink)]">{qIndex + 1}</b> /{' '}
                  {totalQuestions}
                </span>
                <span>
                  <b className="text-[var(--ink)]">{elapsedDisplay}</b>s
                </span>
              </div>
            )}
          </div>

          {completionResult ? (
            /* Lesson Completion Summary */
            <div className="cc-card-featured rounded-2xl p-6 space-y-5 animate-badge-pop">
              <div className="flex items-start gap-3">
                <div
                  className={`w-12 h-12 rounded-2xl grid place-items-center shrink-0 ${
                    completionResult.passed
                      ? 'bg-[var(--ok-soft)] text-[var(--ok)]'
                      : 'bg-[var(--carry-soft)] text-[var(--carry)]'
                  }`}
                >
                  <Trophy className="w-6 h-6" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-[var(--ink)]">
                    {completionResult.newlyMastered
                      ? `${technique.name} Mastered!`
                      : completionResult.newlyCompleted
                      ? 'Lesson Completed!'
                      : completionResult.passed
                      ? 'Practice Set Complete'
                      : 'Keep Practising'}
                  </h2>
                  <p className="text-sm text-[var(--mute)] mt-0.5">
                    {completionResult.passed
                      ? `${DIFFICULTY_LABELS[difficulty]} practice completed and recorded to your ${categoryMeta?.name ?? ''} stats.`
                      : `Your attempts are saved. Reach at least ${technique.completionCriteria.minAccuracyPct}% first-try accuracy on a ${totalQuestions}-question set to complete this lesson.`}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-[var(--surface-alt)] p-3.5">
                  <div className="text-[11px] text-[var(--mute)]">Attempted</div>
                  <div className="font-num text-xl font-bold text-[var(--ink)] mt-0.5">
                    {completionResult.attempted}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--surface-alt)] p-3.5">
                  <div className="text-[11px] text-[var(--mute)]">First-Try Correct</div>
                  <div className="font-num text-xl font-bold text-[var(--ok)] mt-0.5">
                    {completionResult.correct}
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--surface-alt)] p-3.5">
                  <div className="text-[11px] text-[var(--mute)]">Accuracy</div>
                  <div className="font-num text-xl font-bold text-[var(--ink)] mt-0.5">
                    {completionResult.accuracy}%
                  </div>
                </div>
                <div className="rounded-xl bg-[var(--surface-alt)] p-3.5">
                  <div className="text-[11px] text-[var(--mute)]">XP Earned</div>
                  <div className="font-num text-xl font-bold text-[var(--accent)] mt-0.5">
                    +{completionResult.xpEarned}
                  </div>
                </div>
              </div>

              <div className="border-t border-[var(--line)] pt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-[var(--mute)]">
                <span>
                  Lesson status:{' '}
                  <b className="text-[var(--ink)]">{mastery.label}</b>
                  {completionResult.avgTimeSec !== null
                    ? ` · Avg pace ${completionResult.avgTimeSec.toFixed(1)}s/question`
                    : ''}
                </span>
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-start gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      sound.play('tap');
                      startPracticeSet(difficulty);
                    }}
                    className="h-11 px-5 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>Practise Again</span>
                  </button>

                  {completionResult.attempted >= MIN_PRACTICE_SHARE_ATTEMPTS && (
                    <ShareResultActions
                      payload={buildPracticeSharePayload({
                        dateKey: completionResult.dateKey,
                        operation: technique.category,
                        difficulty,
                        correct: completionResult.correct,
                        attempted: completionResult.attempted,
                        avgTimeSec: completionResult.avgTimeSec,
                        passed: completionResult.passed,
                      })}
                      resetKey={`tech-${technique.id}-${completionResult.dateKey}-${completionResult.correct}-${completionResult.attempted}`}
                      layout="inline"
                      testIdPrefix="technique-summary"
                      feedbackAlign="left"
                    />
                  )}

                  {difficulty < 2 && completionResult.passed && (
                    <button
                      type="button"
                      onClick={() => {
                        sound.play('tap');
                        startPracticeSet((difficulty + 1) as Difficulty);
                      }}
                      className="h-11 px-4 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] text-sm font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] whitespace-nowrap"
                    >
                      Try {DIFFICULTY_LABELS[(difficulty + 1) as Difficulty]}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      sound.play('tap');
                      onBackToLibrary();
                    }}
                    className="h-11 px-4 rounded-xl border border-[var(--line)] bg-[var(--surface)] text-sm font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] whitespace-nowrap"
                  >
                    Back to Library
                  </button>
                </div>
              </div>
            </div>
          ) : question ? (
            /* Active Independent Practice Card */
            <div className="cc-card-featured rounded-2xl p-5 space-y-5">
              {/* Prompt */}
              <div className="text-center py-2 space-y-1">
                <div className="text-xs text-[var(--mute)]">
                  Solve using {technique.name} ({DIFFICULTY_LABELS[difficulty]})
                </div>
                <div className="font-num text-4xl sm:text-5xl font-bold text-[var(--ink)] tracking-tight">
                  {question.prompt}
                </div>
              </div>

              {/* Input Box */}
              <div className="max-w-sm mx-auto space-y-3">
                <div
                  className={`h-14 rounded-xl border px-4 flex items-center justify-between font-num text-2xl font-bold transition-colors ${
                    attemptState === 'resolved'
                      ? resolvedCorrect
                        ? 'border-[var(--ok)] bg-[var(--ok-soft)] text-[var(--ok)]'
                        : 'border-[var(--bad)] bg-[var(--bad-soft)] text-[var(--bad)]'
                      : attemptState === 'retry'
                      ? 'border-[var(--bad)] bg-[var(--bad-soft)] text-[var(--ink)]'
                      : 'border-[var(--line-strong)] bg-[var(--surface-alt)] text-[var(--ink)]'
                  }`}
                >
                  <span>
                    {attemptState === 'resolved'
                      ? isPctTechnique
                        ? formatPercentageNumber(question.correctAnswer)
                        : question.correctAnswer
                      : inputVal || '?'}
                  </span>
                  {attemptState === 'resolved' && (
                    <span className="text-xs font-sans font-semibold inline-flex items-center gap-1">
                      {resolvedCorrect ? (
                        <>
                          <Check className="w-4 h-4" /> Correct
                        </>
                      ) : (
                        'Answer revealed'
                      )}
                    </span>
                  )}
                  {attemptState === 'retry' && (
                    <span className="text-xs font-sans font-semibold text-[var(--bad)] inline-flex items-center gap-1">
                      <AlertCircle className="w-3.5 h-3.5" /> Try again
                    </span>
                  )}
                </div>

                {attemptState !== 'resolved' ? (
                  <>
                    <CompactNumericPad
                      padStyle={padStyle}
                      allowDecimal={isPctTechnique}
                      onDigit={handlePracticeDigit}
                      onDelete={() => {
                        sound.play('tap');
                        setInputVal((prev) => prev.slice(0, -1));
                      }}
                      onSubmit={handlePracticeSubmit}
                      submitDisabled={!inputVal}
                      submitLabel="Check"
                    />

                    {attemptState === 'retry' && (
                      <button
                        type="button"
                        onClick={handlePracticeReveal}
                        className="w-full min-h-[44px] rounded-xl border border-[var(--line)] bg-[var(--surface)] text-xs font-semibold text-[var(--mute)] hover:text-[var(--ink)] inline-flex items-center justify-center gap-1.5"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Show Answer &amp; Explanation</span>
                      </button>
                    )}
                  </>
                ) : (
                  /* Post-answer step-by-step explanation */
                  <div className="space-y-4">
                    <div className="rounded-xl bg-[var(--surface-alt)] border border-[var(--line)] p-4 space-y-2">
                      <div className="text-xs font-bold text-[var(--ink)]">
                        Step-by-step check ({question.prompt} ={' '}
                        {isPctTechnique
                          ? formatPercentageNumber(question.correctAnswer)
                          : question.correctAnswer}
                        )
                      </div>
                      <ol className="space-y-1.5 text-xs text-[var(--mute)] list-decimal pl-4">
                        {question.explanationSteps.map((stepLine, i) => (
                          <li key={i} className="leading-relaxed">
                            {stepLine}
                          </li>
                        ))}
                      </ol>
                    </div>

                    <button
                      type="button"
                      onClick={handlePracticeSubmit}
                      className="w-full h-12 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-sm font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <span>
                        {qIndex + 1 >= totalQuestions
                          ? 'View Lesson Summary'
                          : 'Next Question'}
                      </span>
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ) : null}
        </section>
      )}
    </div>
  );
};

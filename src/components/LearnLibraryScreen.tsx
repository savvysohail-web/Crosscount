import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Clock,
  Lock,
  Play,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import {
  LEARNING_CATEGORIES,
  TECHNIQUES,
  TechniqueDef,
  getTechniqueById,
  getTechniquesByCategory,
} from '../data/techniques';
import { PlayableOperation, PlayerProfile, TopicId } from '../types/game';
import {
  computeCategorySummary,
  computeTechniqueMastery,
  getLearningRecommendations,
} from '../utils/techniquePractice';
import { computeRevisionDashboardSummary } from '../utils/mistakes';
import { sound } from '../utils/sound';
import {
  Card,
  IconTile,
  InsightRow,
  ProgressBar,
  SectionHeader,
  StatTile,
  UiTone,
} from './ui';
import type {
  TechniqueAttemptPayload,
  TechniqueSessionFinishPayload,
} from './TechniqueLessonView';

const TechniqueLessonView = lazy(() =>
  import('./TechniqueLessonView').then((m) => ({ default: m.TechniqueLessonView }))
);

interface LearnLibraryScreenProps {
  profile: PlayerProfile;
  initialCategory?: TopicId | null;
  onConsumeInitialCategory?: () => void;
  initialTechniqueId?: string | null;
  onConsumeInitialTechnique?: () => void;
  onOpenMistakeNotebook?: () => void;
  onOpenClassicCrosswise: (mode: 'learn' | 'practice', operation?: PlayableOperation) => void;
  onMarkTechniqueStarted: (techniqueId: string) => void;
  onRecordPracticeAttempt: (payload: TechniqueAttemptPayload) => { xpGained: number };
  onFinishPracticeSet: (payload: TechniqueSessionFinishPayload) => {
    xpGained: number;
    newlyCompleted: boolean;
    newlyMastered: boolean;
  };
}

const SHORT_CATEGORY_LABELS: Record<TopicId, string> = {
  multiplication: 'Multiply',
  addition: 'Add',
  subtraction: 'Subtract',
  division: 'Divide',
  percentages: 'Percent',
};

const CATEGORY_TONES: Record<TopicId, UiTone> = {
  multiplication: 'accent',
  addition: 'ok',
  subtraction: 'carry',
  division: 'info',
  percentages: 'violet',
};

interface StepPreviewItem {
  index: number;
  title: string;
  detail: string;
}

function getTechniqueStepPreview(tech: TechniqueDef): StepPreviewItem[] {
  if (tech.workedExample?.steps && tech.workedExample.steps.length > 0) {
    return tech.workedExample.steps.slice(0, 3).map((step, idx) => ({
      index: idx + 1,
      title: step.title.replace(/^Step\s*\d+\s*[·:-]\s*/i, '').trim() || `Step ${idx + 1}`,
      detail: step.formula,
    }));
  }
  if (tech.methodSteps && tech.methodSteps.length > 0) {
    return tech.methodSteps.slice(0, 3).map((line, idx) => {
      const cleaned = line.replace(/^\d+[.)]\s*/, '').trim();
      const colonIdx = cleaned.indexOf(':');
      if (colonIdx > 0 && colonIdx <= 28) {
        return {
          index: idx + 1,
          title: cleaned.slice(0, colonIdx).trim(),
          detail: cleaned.slice(colonIdx + 1).trim(),
        };
      }
      return {
        index: idx + 1,
        title: `Step ${idx + 1}`,
        detail: cleaned,
      };
    });
  }
  return [];
}

function shouldReduceMotion(profileReduced: boolean): boolean {
  if (profileReduced) return true;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

export const LearnLibraryScreen: React.FC<LearnLibraryScreenProps> = ({
  profile,
  initialCategory = null,
  onConsumeInitialCategory,
  initialTechniqueId = null,
  onConsumeInitialTechnique,
  onOpenMistakeNotebook,
  onOpenClassicCrosswise,
  onMarkTechniqueStarted,
  onRecordPracticeAttempt,
  onFinishPracticeSet,
}) => {
  const [activeCategory, setActiveCategory] = useState<TopicId>(
    initialCategory ?? profile.selectedOperation ?? 'multiplication'
  );
  const [selectedTechniqueId, setSelectedTechniqueId] = useState<string | null>(
    initialTechniqueId
  );
  const techniquePanelRef = useRef<HTMLElement | null>(null);
  const shouldScrollRef = useRef<boolean>(false);

  useEffect(() => {
    if (initialTechniqueId) {
      const target = getTechniqueById(initialTechniqueId);
      if (target && !target.hidden && target.status === 'available') {
        setActiveCategory(target.category);
        setSelectedTechniqueId(target.id);
      } else {
        setSelectedTechniqueId(null);
      }
      onConsumeInitialTechnique?.();
      onConsumeInitialCategory?.();
    } else if (initialCategory) {
      setActiveCategory(initialCategory);
      setSelectedTechniqueId(null);
      onConsumeInitialCategory?.();
    }
  }, [
    initialCategory,
    initialTechniqueId,
    onConsumeInitialCategory,
    onConsumeInitialTechnique,
  ]);

  useEffect(() => {
    if (!shouldScrollRef.current) return;
    shouldScrollRef.current = false;
    const panel = techniquePanelRef.current;
    if (!panel) return;
    const behavior: ScrollBehavior = shouldReduceMotion(
      Boolean(profile.cosmetics.reducedMotion)
    )
      ? 'auto'
      : 'smooth';
    window.requestAnimationFrame(() => {
      panel.scrollIntoView({ block: 'nearest', behavior });
    });
  }, [activeCategory, profile.cosmetics.reducedMotion]);

  const handleSelectCategory = (categoryId: TopicId) => {
    sound.play('tap');
    shouldScrollRef.current = true;
    setActiveCategory(categoryId);
  };

  const revisionSummary = useMemo(
    () =>
      computeRevisionDashboardSummary(
        profile.recentMistakes,
        profile.revisionStats
      ),
    [profile.recentMistakes, profile.revisionStats]
  );

  const selectedTechnique: TechniqueDef | undefined = selectedTechniqueId
    ? getTechniqueById(selectedTechniqueId)
    : undefined;

  const libraryTotals = useMemo(() => {
    const visibleAll = TECHNIQUES.filter((t) => !t.hidden);
    const available = visibleAll.filter((t) => t.status === 'available');
    let completed = 0;
    let mastered = 0;
    let practicedQuestions = 0;
    for (const t of available) {
      const p = profile.techniqueProgress[t.id];
      const m = computeTechniqueMastery(p, t);
      if (m.lessonsCompleted >= 1) completed += 1;
      if (m.status === 'mastered') mastered += 1;
      practicedQuestions += m.attempted;
    }
    return {
      availableCount: available.length,
      totalCount: visibleAll.length,
      completed,
      mastered,
      practicedQuestions,
    };
  }, [profile.techniqueProgress]);

  const recommendations = useMemo(
    () => getLearningRecommendations(profile.techniqueProgress),
    [profile.techniqueProgress]
  );

  const categorySummaries = useMemo(
    () =>
      LEARNING_CATEGORIES.map((cat) => ({
        meta: cat,
        summary: computeCategorySummary(cat.id, profile.techniqueProgress),
      })),
    [profile.techniqueProgress]
  );

  const visibleTechniques = useMemo(
    () => getTechniquesByCategory(activeCategory),
    [activeCategory]
  );

  const activeCategoryMeta = useMemo(
    () => LEARNING_CATEGORIES.find((c) => c.id === activeCategory),
    [activeCategory]
  );

  if (selectedTechnique && selectedTechnique.status === 'available' && !selectedTechnique.hidden) {
    const launchOp: PlayableOperation =
      selectedTechnique.category === 'addition' ||
      selectedTechnique.category === 'subtraction' ||
      selectedTechnique.category === 'division' ||
      selectedTechnique.category === 'percentages'
        ? selectedTechnique.category
        : 'multiplication';
    return (
      <Suspense
        fallback={
          <Card className="p-8 text-center text-sm text-[var(--mute)]">
            Loading lesson…
          </Card>
        }
      >
        <TechniqueLessonView
          key={selectedTechnique.id}
          technique={selectedTechnique}
          progress={profile.techniqueProgress[selectedTechnique.id]}
          initialDifficulty={profile.lastDifficulty}
          padStyle={profile.cosmetics.padStyle}
          onBackToLibrary={() => setSelectedTechniqueId(null)}
          onOpenClassicCrosswise={
            selectedTechnique.supportsClassicArena
              ? (mode) => onOpenClassicCrosswise(mode, launchOp)
              : undefined
          }
          onMarkStarted={onMarkTechniqueStarted}
          onRecordPracticeAttempt={onRecordPracticeAttempt}
          onFinishPracticeSet={onFinishPracticeSet}
        />
      </Suspense>
    );
  }

  const nextRec = recommendations[0] ?? null;

  return (
    <div className="space-y-4 sm:space-y-5 pb-4">
      {/* 1. Compact Learning Overview */}
      <Card as="section" aria-label="Learning progress summary" className="space-y-3.5">
        <SectionHeader
          title="Learn"
          subtitle="Pick an operation to open its mental-maths method right below."
          headingAs="h1"
          size="lg"
          action={
            <button
              type="button"
              onClick={() => {
                sound.play('tap');
                const op: PlayableOperation =
                  activeCategory === 'addition' ||
                  activeCategory === 'subtraction' ||
                  activeCategory === 'division' ||
                  activeCategory === 'percentages'
                    ? activeCategory
                    : 'multiplication';
                onOpenClassicCrosswise('learn', op);
              }}
              className="min-h-[44px] px-3.5 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 text-[var(--accent)]" />
              <span>Guided Board</span>
            </button>
          }
        />

        <div className="grid grid-cols-3 gap-2">
          <StatTile
            compact
            label="Lessons"
            value={`${libraryTotals.completed}/${libraryTotals.availableCount}`}
            tone="neutral"
          />
          <StatTile
            compact
            label="Mastered"
            value={`${libraryTotals.mastered}/${libraryTotals.availableCount}`}
            tone="ok"
          />
          <StatTile
            compact
            label="Sums"
            value={libraryTotals.practicedQuestions.toLocaleString()}
            tone="info"
          />
        </div>

        <ProgressBar
          value={libraryTotals.completed}
          max={Math.max(1, libraryTotals.availableCount)}
          tone="ok"
          size="sm"
          label="Overall lesson progress"
          showPercent
          ariaLabel="Overall learning library completion"
        />
      </Card>

      {/* 2. Five Rectangular Operator Selector Cards (horizontal progress bars, NO circles) */}
      <section aria-label="Mathematical categories" className="space-y-2.5">
        <div
          role="group"
          aria-label="Select operation category"
          className="flex gap-2 overflow-x-auto snap-x snap-mandatory pb-1 sm:grid sm:grid-cols-5 sm:gap-2.5 sm:overflow-visible sm:pb-0"
        >
          {categorySummaries.map(({ meta, summary }) => {
            const selected = activeCategory === meta.id;
            const tone = CATEGORY_TONES[meta.id];
            const hasAvailable = summary.availableCount > 0;
            const statusText = !hasAvailable
              ? 'Soon'
              : summary.completedCount >= summary.availableCount
              ? 'Done'
              : summary.completedCount > 0
              ? 'Active'
              : 'Start';

            return (
              <button
                key={meta.id}
                type="button"
                aria-pressed={selected}
                aria-label={`${meta.name}: ${summary.completedCount} of ${summary.availableCount} lessons completed`}
                onClick={() => handleSelectCategory(meta.id)}
                className={`snap-start shrink-0 min-w-[110px] sm:min-w-0 min-h-[108px] rounded-2xl p-3 text-left flex flex-col justify-between gap-2 border transition-all duration-150 ${
                  selected
                    ? 'bg-[var(--surface)] border-[var(--accent)] shadow-[var(--shadow-focus)]'
                    : 'cc-card hover:border-[var(--line-strong)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2 w-full">
                  <IconTile
                    tone={selected ? tone : 'neutral'}
                    size="sm"
                    className="font-num text-lg font-bold"
                  >
                    {meta.symbol}
                  </IconTile>
                  <span
                    className={`text-[10px] font-bold ${
                      statusText === 'Done'
                        ? 'text-[var(--ok)]'
                        : selected
                        ? 'text-[var(--accent)]'
                        : 'text-[var(--mute)]'
                    }`}
                  >
                    {statusText}
                  </span>
                </div>

                <div className="space-y-1.5 w-full">
                  <div className="flex items-baseline justify-between gap-1">
                    <span className="font-display text-xs sm:text-sm font-bold text-[var(--ink)] truncate">
                      {SHORT_CATEGORY_LABELS[meta.id]}
                    </span>
                    <span className="font-num text-[11px] font-semibold text-[var(--mute)] shrink-0">
                      {summary.completedCount}/{summary.availableCount}
                    </span>
                  </div>

                  <ProgressBar
                    value={summary.completedCount}
                    max={Math.max(1, summary.availableCount)}
                    tone={statusText === 'Done' ? 'ok' : selected ? tone : 'neutral'}
                    size="xs"
                    ariaLabel={`${meta.name} lesson completion`}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Active Category Technique Showcase (directly beneath operator selector!) */}
      <section
        ref={techniquePanelRef}
        key={activeCategory}
        aria-label={`${activeCategoryMeta?.name ?? ''} techniques`}
        data-testid="learn-active-panel"
        data-category={activeCategory}
        className="space-y-3 scroll-mt-16"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-0.5">
          <div>
            <h2 className="font-display text-lg font-bold text-[var(--ink)]">
              {activeCategoryMeta?.name} Techniques
            </h2>
            <p className="text-xs text-[var(--mute)]">
              {activeCategoryMeta?.tagline}
            </p>
          </div>
          <span className="text-xs text-[var(--mute)] font-num">
            {visibleTechniques.filter((t) => t.status === 'available').length} active
            {visibleTechniques.some((t) => t.status === 'coming_soon')
              ? ` · ${visibleTechniques.filter((t) => t.status === 'coming_soon').length} coming soon`
              : ''}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {visibleTechniques.map((tech) => {
            const available = tech.status === 'available';
            const p = profile.techniqueProgress[tech.id];
            const mastery = computeTechniqueMastery(p, tech);
            const steps = getTechniqueStepPreview(tech);
            const barValue =
              mastery.status === 'mastered'
                ? tech.completionCriteria.masteryMinAttempts
                : Math.min(
                    mastery.attempted,
                    Math.max(1, tech.completionCriteria.masteryMinAttempts - 1)
                  );
            const launchOp: PlayableOperation =
              tech.category === 'addition' ||
              tech.category === 'subtraction' ||
              tech.category === 'division' ||
              tech.category === 'percentages'
                ? tech.category
                : 'multiplication';

            return (
              <Card
                key={tech.id}
                variant={available ? 'default' : 'dashed'}
                className={`flex flex-col justify-between gap-4 ${
                  available ? '' : 'opacity-85'
                }`}
              >
                <div className="space-y-3">
                  {/* Title + Quiet Unboxed Metadata */}
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[var(--info)]">
                        {tech.difficulty}
                      </span>
                      {available ? (
                        <span
                          className={`text-xs font-bold shrink-0 inline-flex items-center gap-1 ${
                            mastery.status === 'mastered'
                              ? 'text-[var(--ok)]'
                              : mastery.status === 'practised'
                              ? 'text-[var(--accent)]'
                              : 'text-[var(--mute)]'
                          }`}
                        >
                          {mastery.status === 'mastered' && (
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                          {mastery.label}
                        </span>
                      ) : (
                        <span className="text-xs font-medium text-[var(--mute)] shrink-0 inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                          Soon
                        </span>
                      )}
                    </div>
                    <h3 className="font-display text-base sm:text-lg font-bold text-[var(--ink)] leading-snug">
                      {tech.name}
                    </h3>
                    <div className="text-[11px] text-[var(--mute)] font-num leading-snug">
                      {tech.supportedRange}
                    </div>
                  </div>

                  <p className="text-xs sm:text-sm text-[var(--mute)] leading-relaxed">
                    {tech.shortDescription}
                  </p>

                  {/* 3-Step Method Preview */}
                  {available && steps.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {steps.map((step) => (
                        <div
                          key={step.index}
                          className="rounded-xl bg-[var(--surface-alt)]/65 border border-[var(--line)] p-2.5 flex sm:flex-col items-start gap-2 sm:gap-1"
                        >
                          <span className="w-5 h-5 rounded-md bg-[var(--surface)] border border-[var(--line-strong)] font-num text-[11px] font-bold text-[var(--ink)] inline-flex items-center justify-center shrink-0">
                            {step.index}
                          </span>
                          <div className="min-w-0">
                            <div className="text-[11px] font-bold text-[var(--ink)] leading-snug line-clamp-1">
                              {step.title}
                            </div>
                            <div className="text-[11px] text-[var(--mute)] font-num leading-snug line-clamp-2 mt-0.5">
                              {step.detail}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {available ? (
                  <div className="space-y-3 pt-3 border-t border-[var(--line)]">
                    <ProgressBar
                      value={barValue}
                      max={tech.completionCriteria.masteryMinAttempts}
                      tone={mastery.status === 'mastered' ? 'ok' : CATEGORY_TONES[tech.category]}
                      size="sm"
                      label={
                        mastery.attempted > 0
                          ? `${mastery.attempted} sums · ${mastery.accuracyPct}% accuracy`
                          : `${tech.completionCriteria.practiceQuestionCount}-question guided practice`
                      }
                      valueLabel={`${mastery.lessonsCompleted} ${
                        mastery.lessonsCompleted === 1 ? 'lesson' : 'lessons'
                      }`}
                      ariaLabel={`${tech.name} mastery progress`}
                    />

                    {(p?.bestScore ?? 0) > 0 && (
                      <div className="text-[11px] font-num text-[var(--mute)] flex items-center justify-between gap-2">
                        <span>Best set score: <b className="text-[var(--ink)]">{p?.bestScore}</b></span>
                        <span>Best accuracy: <b className="text-[var(--ink)]">{p?.bestAccuracy}%</b></span>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          sound.play('tap');
                          setSelectedTechniqueId(tech.id);
                        }}
                        className="flex-1 min-w-[140px] min-h-[44px] px-4 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-1.5 active:scale-[0.98] transition-transform"
                      >
                        <BookOpen className="w-4 h-4 shrink-0" />
                        <span>
                          {mastery.status === 'not_started'
                            ? 'Start Lesson'
                            : mastery.status === 'in_progress'
                            ? 'Continue'
                            : 'Practise'}
                        </span>
                      </button>

                      {tech.supportsClassicArena && (
                        <button
                          type="button"
                          onClick={() => {
                            sound.play('tap');
                            onOpenClassicCrosswise('learn', launchOp);
                          }}
                          className="min-h-[44px] px-3.5 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--line-strong)] inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <Play className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                          <span>Guided Board</span>
                        </button>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="pt-3 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--mute)]">
                    <span className="inline-flex items-center gap-1.5">
                      <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                      Lesson &amp; generator planned
                    </span>
                    <span className="leading-snug">{tech.whenUseful}</span>
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      </section>

      {/* 4. Next Up Recommendation Card (violet IconTile) */}
      {nextRec && (
        <section aria-label="Recommended next lesson" className="space-y-2.5">
          <InsightRow
            icon={<Sparkles className="w-4 h-4" />}
            iconTone="violet"
            title={`Next up: ${nextRec.technique.name}`}
            meta={nextRec.reasonTag}
            metaTone="violet"
            description={`${nextRec.technique.difficulty} · ${nextRec.technique.completionCriteria.practiceQuestionCount} guided practice questions · ~${Math.max(
              2,
              Math.round((nextRec.technique.completionCriteria.practiceQuestionCount * 35) / 60)
            )} min`}
            onClick={() => {
              sound.play('tap');
              setActiveCategory(nextRec.technique.category);
              setSelectedTechniqueId(nextRec.technique.id);
            }}
          />
        </section>
      )}

      {/* 5. Mistake Notebook Shortcut */}
      {onOpenMistakeNotebook && (
        <InsightRow
          icon={<RotateCcw className="w-4 h-4" />}
          iconTone={revisionSummary.dueTodayCount > 0 ? 'bad' : 'neutral'}
          title="Mistake Notebook"
          meta={
            revisionSummary.dueTodayCount > 0
              ? `${revisionSummary.dueTodayCount} due`
              : revisionSummary.totalTracked > 0
              ? `${revisionSummary.masteredCount} mastered`
              : undefined
          }
          metaTone={revisionSummary.dueTodayCount > 0 ? 'bad' : 'ok'}
          description={
            revisionSummary.totalTracked === 0
              ? 'Missed questions from lessons or practice are saved here with step-by-step explanations.'
              : `${revisionSummary.needsReviewCount} needing review · ${revisionSummary.dueTodayCount} due today · ${revisionSummary.masteredCount} mastered`
          }
          onClick={() => {
            sound.play('tap');
            onOpenMistakeNotebook();
          }}
        />
      )}
    </div>
  );
};

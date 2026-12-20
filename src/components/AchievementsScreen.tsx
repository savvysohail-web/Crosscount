import React, { useEffect, useMemo, useState } from 'react';
import { Award, Check, Lock } from 'lucide-react';
import { CrestId, PlayerProfile } from '../types/game';
import {
  ACHIEVEMENTS,
  CRESTS,
  getAchievementProgress,
  getTodayKey,
  parseDateKey,
} from '../utils/progression';
import {
  buildWeeklyBadgeStorageKey,
  computeWeeklyMastery,
  getWeeklyBadgeDef,
} from '../utils/weeklyBadges';
import { sound } from '../utils/sound';
import { CrestBadge } from './CrestBadge';
import { WeeklyBadgeIcon } from './WeeklyBadgeIcon';
import {
  Card,
  EmptyState,
  IconTile,
  ProgressBar,
  SectionHeader,
  SegmentedControl,
} from './ui';

interface AchievementsScreenProps {
  profile: PlayerProfile;
  level: number;
  onSelectCrest: (crest: CrestId) => void;
}

const DEFAULT_VISIBLE_HISTORY_WEEKS = 4;

export const AchievementsScreen: React.FC<AchievementsScreenProps> = ({
  profile,
  level,
  onSelectCrest,
}) => {
  const [filter, setFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [todayKey, setTodayKey] = useState<string>(getTodayKey);
  const [showAllHistory, setShowAllHistory] = useState(false);

  useEffect(() => {
    const sync = () => {
      const next = getTodayKey();
      setTodayKey((prev) => (prev === next ? prev : next));
    };
    const intervalId = window.setInterval(sync, 60000);
    window.addEventListener('focus', sync);
    document.addEventListener('visibilitychange', sync);
    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', sync);
      document.removeEventListener('visibilitychange', sync);
    };
  }, []);

  const weeklyMastery = useMemo(() => {
    const refDate = parseDateKey(todayKey) ?? new Date();
    return computeWeeklyMastery(profile, refDate);
  }, [profile, todayKey]);

  const visibleWeekly = weeklyMastery.badges.filter((b) => {
    if (filter === 'unlocked') return b.earned;
    if (filter === 'locked') return !b.earned;
    return true;
  });

  const visibleHistoryWeeks = showAllHistory
    ? weeklyMastery.pastWeeks
    : weeklyMastery.pastWeeks.slice(0, DEFAULT_VISIBLE_HISTORY_WEEKS);

  const unlockedCount = ACHIEVEMENTS.filter((a) =>
    Boolean(profile.unlockedAchievements[a.id])
  ).length;

  const visible = ACHIEVEMENTS.filter((a) => {
    const isUnlocked = Boolean(profile.unlockedAchievements[a.id]);
    if (filter === 'unlocked') return isUnlocked;
    if (filter === 'locked') return !isUnlocked;
    return true;
  });

  return (
    <div className="space-y-5 pb-4">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
            Badges &amp; Crests
          </h1>
          <p className="text-sm text-[var(--mute)] font-num">
            {weeklyMastery.earnedCount} of {weeklyMastery.totalCount} weekly ·{' '}
            {unlockedCount} of {ACHIEVEMENTS.length} milestones
          </p>
        </div>

        <div className="w-full sm:w-auto sm:min-w-[260px]">
          <SegmentedControl<'all' | 'unlocked' | 'locked'>
            value={filter}
            onChange={(v) => {
              sound.play('tap');
              setFilter(v);
            }}
            ariaLabel="Filter badges"
            options={[
              { value: 'all', label: 'All' },
              { value: 'unlocked', label: 'Earned' },
              { value: 'locked', label: 'Locked' },
            ]}
          />
        </div>
      </div>

      {/* Weekly Mastery Badges */}
      <section
        aria-label="Weekly mastery badges"
        data-testid="weekly-mastery-section"
        data-week-key={weeklyMastery.weekKey}
        className="cc-card rounded-2xl p-4 sm:p-5 space-y-4"
      >
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <div className="min-w-0">
              <h2 className="font-display font-bold text-base text-[var(--ink)]">
                Weekly Mastery
              </h2>
              <p
                data-testid="weekly-mastery-range"
                className="text-xs text-[var(--mute)] mt-0.5"
              >
                {weeklyMastery.rangeLabel} · Monday–Sunday (local)
              </p>
            </div>
            <span
              data-testid="weekly-mastery-count"
              className="text-xs font-num font-semibold text-[var(--ink)] shrink-0"
            >
              {weeklyMastery.earnedCount} of {weeklyMastery.totalCount} earned this week
            </span>
          </div>

          <ProgressBar
            value={weeklyMastery.earnedCount}
            max={Math.max(1, weeklyMastery.totalCount)}
            size="md"
            tone="ok"
            ariaLabel="Weekly mastery progress"
          />
        </div>

        {visibleWeekly.length === 0 ? (
          <EmptyState
            icon={<Award className="w-6 h-6" />}
            title={
              filter === 'unlocked'
                ? 'No weekly badges earned yet'
                : 'All weekly badges earned'
            }
            description={
              filter === 'unlocked'
                ? 'Complete a practice session or Daily 5 to earn your first weekly badge.'
                : `You have earned all ${weeklyMastery.totalCount} weekly badges for this week.`
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 sm:gap-3">
            {visibleWeekly.map((item) => (
              <div
                key={item.def.id}
                data-testid={`weekly-badge-${item.def.id}`}
                data-earned={item.earned ? 'true' : 'false'}
                className={`rounded-2xl p-3.5 border flex items-start gap-3 transition-colors ${
                  item.earned
                    ? 'border-[var(--ok)]/35 bg-[var(--ok-soft)]/25'
                    : 'border-[var(--line)] bg-[var(--surface-alt)]/50'
                }`}
              >
                <WeeklyBadgeIcon badgeId={item.def.id} earned={item.earned} size="sm" />

                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display font-bold text-sm text-[var(--ink)] leading-snug">
                      {item.def.title}
                    </h3>
                    <span
                      className={`text-xs font-num font-semibold shrink-0 whitespace-nowrap ${
                        item.earned ? 'text-[var(--ok)]' : 'text-[var(--mute)]'
                      }`}
                    >
                      {item.earned ? 'Earned' : `${item.progressPct}%`}
                    </span>
                  </div>

                  <p className="text-xs text-[var(--mute)] leading-snug">
                    {item.def.criterion}
                  </p>

                  {item.earned ? (
                    <p className="text-[11px] font-medium text-[var(--ok)] pt-0.5 font-num">
                      {item.earnedSummary}
                    </p>
                  ) : (
                    <div className="space-y-1 pt-1">
                      <div className="text-[11px] font-num text-[var(--mute)] leading-snug">
                        {item.progressLabel}
                      </div>
                      <ProgressBar
                        value={item.progressPct}
                        max={100}
                        size="sm"
                        tone="accent"
                        ariaLabel={`${item.def.title} progress`}
                      />
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Permanent Archive of Earlier Weeks */}
        <div className="border-t border-[var(--line)] pt-3.5 space-y-2.5">
          {weeklyMastery.pastWeeks.length === 0 ? (
            <p className="text-xs text-[var(--mute)]">
              Badges earned in earlier weeks stay saved here permanently.
            </p>
          ) : (
            <div data-testid="weekly-mastery-history" className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[var(--ink)]">
                  Previous weeks
                </h3>
                <span className="text-[11px] font-num text-[var(--mute)]">
                  {weeklyMastery.pastEarnedCount}{' '}
                  {weeklyMastery.pastEarnedCount === 1 ? 'badge' : 'badges'} saved permanently
                </span>
              </div>

              <div className="divide-y divide-[var(--line)]">
                {visibleHistoryWeeks.map((group) => (
                  <div
                    key={group.weekKey}
                    data-testid={`weekly-history-${group.weekKey}`}
                    className="py-2.5 first:pt-0 last:pb-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  >
                    <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
                      <span className="text-xs font-medium text-[var(--ink)]">
                        {group.rangeLabel}
                      </span>
                      <span className="text-[11px] font-num text-[var(--mute)] shrink-0">
                        {group.records.length}/{weeklyMastery.totalCount}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                      {group.records.map((rec) => {
                        const def = getWeeklyBadgeDef(rec.badgeId);
                        if (!def) return null;
                        return (
                          <div
                            key={buildWeeklyBadgeStorageKey(rec.weekKey, rec.badgeId)}
                            title={rec.summary || def.title}
                            className="inline-flex items-center gap-1.5 text-xs text-[var(--ink)]"
                          >
                            <WeeklyBadgeIcon badgeId={rec.badgeId} earned size="xs" />
                            <span className="text-[11px] font-medium">
                              {def.shortTitle}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              {weeklyMastery.pastWeeks.length > DEFAULT_VISIBLE_HISTORY_WEEKS && (
                <button
                  type="button"
                  onClick={() => setShowAllHistory((prev) => !prev)}
                  className="min-h-[44px] px-2 -ml-2 text-xs font-semibold text-[var(--accent)] hover:underline"
                >
                  {showAllHistory
                    ? 'Show fewer weeks'
                    : `Show all ${weeklyMastery.pastWeeks.length} weeks`}
                </button>
              )}
            </div>
          )}
        </div>
      </section>

      {/* Unlockable Profile Crests */}
      <Card as="section" className="p-4 sm:p-5 space-y-3">
        <SectionHeader
          title="Profile Crests"
          subtitle="Cosmetic milestone emblems"
        />

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {CRESTS.map((crest) => {
            const unlocked = crest.isUnlocked(profile);
            const active = profile.cosmetics.crest === crest.id;
            return (
              <button
                key={crest.id}
                type="button"
                disabled={!unlocked}
                onClick={() => onSelectCrest(crest.id)}
                className={`min-h-[44px] text-left rounded-2xl p-3 border transition-colors flex flex-col gap-2 ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : unlocked
                    ? 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-strong)]'
                    : 'border-[var(--line)] bg-[var(--surface-alt)] opacity-70 cursor-not-allowed'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <CrestBadge crest={crest.id} level={level} size="sm" />
                  {active ? (
                    <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  ) : !unlocked ? (
                    <Lock className="w-3.5 h-3.5 text-[var(--mute)] shrink-0" />
                  ) : null}
                </div>
                <div>
                  <div className="text-xs font-bold text-[var(--ink)]">
                    {crest.name}
                  </div>
                  <div className="text-[11px] text-[var(--mute)] leading-snug">
                    {unlocked ? crest.description : crest.unlockRequirement}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </Card>

      {/* Achievement Grid */}
      <section className="space-y-3" aria-label="Milestone achievements">
        <SectionHeader
          title="Milestone Achievements"
          subtitle={`${unlockedCount} of ${ACHIEVEMENTS.length} earned`}
        />
        <ProgressBar
          value={unlockedCount}
          max={Math.max(1, ACHIEVEMENTS.length)}
          size="sm"
          tone="ok"
          ariaLabel="Milestone achievements progress"
        />

        {visible.length === 0 ? (
          <EmptyState
            icon={<Award className="w-6 h-6" />}
            title="No achievements in this filter"
            description="Keep practicing to earn your next milestone badge."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {visible.map((ach) => {
              const unlockedAt = profile.unlockedAchievements[ach.id];
              const unlocked = Boolean(unlockedAt);
              const progress = getAchievementProgress(ach, profile);

              return (
                <Card
                  key={ach.id}
                  variant={unlocked ? 'default' : 'subtle'}
                  className="p-4 flex items-start gap-3.5"
                >
                  <IconTile tone={unlocked ? 'ok' : 'neutral'} size="md">
                    {unlocked ? (
                      <Award className="w-5 h-5" />
                    ) : (
                      <Lock className="w-4 h-4" />
                    )}
                  </IconTile>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display font-bold text-sm text-[var(--ink)] leading-snug">
                        {ach.title}
                      </h3>
                      <span
                        className={`text-xs font-num font-semibold shrink-0 ${
                          unlocked ? 'text-[var(--ok)]' : 'text-[var(--mute)]'
                        }`}
                      >
                        {unlocked ? 'Earned' : `+${ach.xpReward} XP`}
                      </span>
                    </div>

                    <p className="text-xs text-[var(--mute)] leading-snug">
                      {ach.description}
                    </p>

                    {!unlocked && (
                      <div className="space-y-1 pt-0.5">
                        <div className="flex items-center justify-between text-[11px] font-num text-[var(--mute)]">
                          <span>
                            {progress} / {ach.target}
                          </span>
                          <span>
                            {Math.min(100, Math.round((progress / ach.target) * 100))}%
                          </span>
                        </div>
                        <ProgressBar
                          value={progress}
                          max={ach.target}
                          size="sm"
                          tone="accent"
                          ariaLabel={`${ach.title} progress`}
                        />
                      </div>
                    )}
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

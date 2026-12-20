import React, { useEffect, useState } from 'react';
import { Check, Clock, Flame, Play, Sparkles } from 'lucide-react';
import { PlayMode, PlayerProfile, RotatingChallengeDef } from '../types/game';
import { DIFFICULTY_LABELS } from '../utils/math';
import {
  ROTATING_CHALLENGES,
  getDailyChallengeForDate,
  getFeaturedRotatingChallenge,
  getTimeUntilNextDay,
  getTodayKey,
  isChallengeCompletedToday,
} from '../utils/progression';
import { sound } from '../utils/sound';
import { Card, IconTile, SectionHeader, StatTile } from './ui';

interface ChallengesScreenProps {
  profile: PlayerProfile;
  onStartMode: (mode: PlayMode, challenge?: RotatingChallengeDef) => void;
}

export const ChallengesScreen: React.FC<ChallengesScreenProps> = ({
  profile,
  onStartMode,
}) => {
  const todayKey = getTodayKey();
  const dailyConfig = getDailyChallengeForDate(todayKey);
  const dailyDone = profile.dailyCompletions[todayKey];
  const featured = getFeaturedRotatingChallenge(todayKey);

  const [countdown, setCountdown] = useState(getTimeUntilNextDay);
  useEffect(() => {
    const id = window.setInterval(() => setCountdown(getTimeUntilNextDay()), 1000);
    return () => clearInterval(id);
  }, []);

  const pad2 = (n: number) => String(n).padStart(2, '0');
  const timerStr = `${pad2(countdown.hours)}:${pad2(countdown.minutes)}:${pad2(
    countdown.seconds
  )}`;

  const totalDailies = Object.keys(profile.dailyCompletions).length;

  return (
    <div className="space-y-5 pb-4">
      <div className="space-y-1">
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[var(--ink)]">
          Daily &amp; Special Challenges
        </h1>
        <p className="text-sm text-[var(--mute)]">
          Curated runs using the vertically-and-crosswise method.
        </p>
      </div>

      {/* Daily Challenge Hero */}
      <Card variant="hero" className="p-4 sm:p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--mute)]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="inline-flex items-center gap-1 font-semibold text-[var(--accent)]">
              <Flame className="w-4 h-4 shrink-0" />
              Today&apos;s Daily
            </span>
            <span aria-hidden="true">·</span>
            <span>{todayKey}</span>
            <span aria-hidden="true">·</span>
            <span>{DIFFICULTY_LABELS[dailyConfig.difficulty]}</span>
          </div>
          <span className="inline-flex items-center gap-1 font-mono-num font-semibold text-[var(--ink)]">
            <Clock className="w-3.5 h-3.5 text-[var(--mute)] shrink-0" />
            Resets in {timerStr}
          </span>
        </div>

        <div className="space-y-1">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[var(--ink)]">
            {dailyConfig.title}
          </h2>
          <p className="text-sm text-[var(--mute)]">
            {dailyConfig.subtitle} · Reward: +{dailyConfig.xpReward} XP
          </p>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          <StatTile
            label="Daily Streak"
            value={`${profile.dailyStreak}d`}
            tone="carry"
            compact
          />
          <StatTile
            label="Cleared"
            value={String(totalDailies)}
            tone="info"
            compact
          />
          <StatTile
            label="Today"
            value={dailyDone ? `${dailyDone.score}/${dailyDone.total}` : 'Ready'}
            tone={dailyDone ? 'ok' : 'accent'}
            compact
          />
        </div>

        <button
          type="button"
          onClick={() => {
            sound.play('tap');
            onStartMode('daily');
          }}
          className="w-full min-h-[46px] px-4 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:opacity-95 active:scale-[0.98] transition-all"
        >
          {dailyDone ? (
            <>
              <Check className="w-4 h-4 shrink-0" />
              <span>Replay Daily Challenge</span>
            </>
          ) : (
            <>
              <Play className="w-4 h-4 fill-current shrink-0" />
              <span>Start Daily Challenge</span>
            </>
          )}
        </button>
      </Card>

      {/* Rotating Challenge Modes */}
      <section className="space-y-3" aria-label="Challenge variations">
        <SectionHeader
          title="Challenge Variations"
          subtitle={`Today's featured: ${featured.title}`}
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ROTATING_CHALLENGES.map((ch) => {
            const done = isChallengeCompletedToday(profile, todayKey, ch.id);
            const isFeatured = ch.id === featured.id;

            return (
              <Card
                key={ch.id}
                variant={isFeatured ? 'featured' : 'default'}
                className="p-4 flex flex-col justify-between gap-4"
              >
                <div className="flex items-start gap-3">
                  <IconTile
                    tone={done ? 'ok' : isFeatured ? 'accent' : 'neutral'}
                    size="md"
                  >
                    {done ? (
                      <Check className="w-5 h-5" />
                    ) : (
                      <Sparkles className="w-5 h-5" />
                    )}
                  </IconTile>

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span
                        className={`font-semibold truncate ${
                          done
                            ? 'text-[var(--ok)]'
                            : isFeatured
                            ? 'text-[var(--accent)]'
                            : 'text-[var(--mute)]'
                        }`}
                      >
                        {done
                          ? 'Completed today'
                          : isFeatured
                          ? "Today's Featured"
                          : DIFFICULTY_LABELS[ch.difficulty]}
                      </span>
                      <span className="font-mono-num font-semibold text-[var(--ink)] shrink-0">
                        +{ch.xpReward} XP
                      </span>
                    </div>
                    <h3 className="font-display font-bold text-base text-[var(--ink)] leading-snug">
                      {ch.title}
                    </h3>
                    <p className="text-xs text-[var(--mute)] leading-relaxed">
                      {ch.subtitle}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    sound.play('tap');
                    onStartMode('challenge', ch);
                  }}
                  className={`w-full min-h-[44px] px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    done
                      ? 'bg-[var(--ok-soft)] text-[var(--ok)] border border-[var(--line)]'
                      : isFeatured
                      ? 'bg-[var(--accent)] text-[var(--on-accent)] hover:opacity-95'
                      : 'bg-[var(--surface-alt)] text-[var(--ink)] border border-[var(--line)] hover:border-[var(--line-strong)]'
                  }`}
                >
                  {done ? (
                    <>
                      <Check className="w-3.5 h-3.5 shrink-0" />
                      <span>Completed Today · Replay</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                      <span>Attempt Challenge</span>
                    </>
                  )}
                </button>
              </Card>
            );
          })}
        </div>
      </section>
    </div>
  );
};

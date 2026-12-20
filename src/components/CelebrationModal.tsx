import React from 'react';
import { Award, Crown, Flame, Trophy } from 'lucide-react';
import { CelebrationEvent } from '../types/game';

interface CelebrationModalProps {
  event: CelebrationEvent | null;
  onDismiss: () => void;
}

export const CelebrationModal: React.FC<CelebrationModalProps> = ({
  event,
  onDismiss,
}) => {
  if (!event) return null;

  const icon = (() => {
    switch (event.kind) {
      case 'level_up':
        return <Crown className="w-8 h-8 text-[var(--gold)]" />;
      case 'achievement':
        return <Award className="w-8 h-8 text-[var(--accent)]" />;
      case 'record':
        return <Trophy className="w-8 h-8 text-[var(--ok)]" />;
      case 'daily_reward':
      default:
        return <Flame className="w-8 h-8 text-[var(--carry)]" />;
    }
  })();

  const kicker = (() => {
    switch (event.kind) {
      case 'level_up':
        return 'Level Up';
      case 'achievement':
        return 'Achievement Unlocked';
      case 'record':
        return 'New Personal Record';
      case 'daily_reward':
      default:
        return 'Reward Claimed';
    }
  })();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="celebration-title"
    >
      <div className="w-full max-w-[340px] rounded-2xl bg-[var(--surface)] border border-[var(--line)] p-6 text-center shadow-xl animate-badge-pop">
        <div className="w-16 h-16 mx-auto mb-3 rounded-2xl bg-[var(--surface-alt)] border border-[var(--line)] flex items-center justify-center">
          {icon}
        </div>
        <p className="text-xs font-semibold text-[var(--accent)] mb-1">
          {kicker}
        </p>
        <h2
          id="celebration-title"
          className="font-display text-2xl font-bold text-[var(--ink)] mb-1.5"
        >
          {event.title}
        </h2>
        <p className="text-sm text-[var(--mute)] mb-4 leading-relaxed">
          {event.subtitle}
        </p>
        {typeof event.xp === 'number' && event.xp > 0 && (
          <div className="mb-5 font-mono-num text-sm font-bold text-[var(--ok)]">
            +{event.xp} XP Earned
          </div>
        )}
        <button
          type="button"
          onClick={onDismiss}
          className="w-full h-11 rounded-xl bg-[var(--accent)] text-[var(--on-accent)] font-semibold text-sm active:scale-[0.98] transition-transform"
        >
          Continue
        </button>
      </div>
    </div>
  );
};

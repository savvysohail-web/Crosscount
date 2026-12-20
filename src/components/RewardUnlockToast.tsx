import React, { useEffect, useRef } from 'react';
import { Keyboard, Palette, UserCheck, X } from 'lucide-react';
import { PlayerAvatar } from './PlayerAvatar';

export interface RewardUnlockNotice {
  id: string;
  kind: 'pad' | 'theme' | 'avatar';
  label: string;
  description?: string;
  avatarId?: string;
}

interface RewardUnlockToastProps {
  notice: RewardUnlockNotice;
  remainingCount: number;
  isPlayScreen: boolean;
  onDismiss: () => void;
  onView?: () => void;
}

const AUTO_DISMISS_MS = 6500;

export const RewardUnlockToast: React.FC<RewardUnlockToastProps> = ({
  notice,
  remainingCount,
  isPlayScreen,
  onDismiss,
  onView,
}) => {
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;
  const pausedRef = useRef(false);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    const startTimer = () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      if (pausedRef.current) return;
      timerRef.current = window.setTimeout(() => {
        onDismissRef.current();
      }, AUTO_DISMISS_MS);
    };

    pausedRef.current = false;
    startTimer();

    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [notice.id]);

  const pauseTimer = () => {
    pausedRef.current = true;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const resumeTimer = () => {
    if (!pausedRef.current) return;
    pausedRef.current = false;
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      onDismissRef.current();
    }, AUTO_DISMISS_MS);
  };

  const Icon =
    notice.kind === 'pad'
      ? Keyboard
      : notice.kind === 'avatar'
      ? UserCheck
      : Palette;
  const heading =
    notice.kind === 'pad'
      ? `New number pad unlocked: ${notice.label}`
      : notice.kind === 'avatar'
      ? `New avatar unlocked: ${notice.label}`
      : `New theme unlocked: ${notice.label}`;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="reward-unlock-toast"
      data-reward-kind={notice.kind}
      data-reward-id={notice.id}
      onMouseEnter={pauseTimer}
      onMouseLeave={resumeTimer}
      onFocusCapture={pauseTimer}
      onBlurCapture={resumeTimer}
      className={`fixed z-40 left-3 right-3 sm:left-auto sm:right-5 sm:w-[370px] max-w-[calc(100vw-1.5rem)] cc-card-featured rounded-2xl p-3 flex items-center gap-3 shadow-lg animate-badge-pop ${
        isPlayScreen
          ? 'bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] md:bottom-5'
          : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-5'
      }`}
    >
      {notice.kind === 'avatar' && notice.avatarId ? (
        <PlayerAvatar avatarId={notice.avatarId} size="md" label={`${notice.label} avatar`} />
      ) : (
        <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--line)] grid place-items-center shrink-0">
          <Icon className="w-5 h-5" />
        </div>
      )}

      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-semibold text-[var(--accent)] leading-tight">
          Reward unlocked
          {remainingCount > 1 ? ` · +${remainingCount - 1} more` : ''}
        </div>
        <div className="font-display font-bold text-sm text-[var(--ink)] leading-snug">
          {heading}
        </div>
        {notice.description && (
          <p className="text-[11px] text-[var(--mute)] leading-snug line-clamp-1">
            {notice.description}
          </p>
        )}
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        {onView && (
          <button
            type="button"
            onClick={onView}
            className="min-h-[44px] px-2.5 rounded-xl text-xs font-semibold text-[var(--accent)] hover:bg-[var(--surface-alt)] transition-colors"
          >
            View
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss reward unlocked notification"
          className="min-h-[44px] min-w-[44px] rounded-xl grid place-items-center text-[var(--mute)] hover:text-[var(--ink)] hover:bg-[var(--surface-alt)] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

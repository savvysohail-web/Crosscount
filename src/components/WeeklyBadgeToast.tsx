import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { WeeklyBadgeRecord } from '../types/game';
import { buildWeeklyBadgeStorageKey, getWeeklyBadgeDef } from '../utils/weeklyBadges';
import { WeeklyBadgeIcon } from './WeeklyBadgeIcon';

interface WeeklyBadgeToastProps {
  record: WeeklyBadgeRecord;
  remainingCount: number;
  isPlayScreen: boolean;
  onDismiss: () => void;
  onViewBadges?: () => void;
}

const AUTO_DISMISS_MS = 7000;

export const WeeklyBadgeToast: React.FC<WeeklyBadgeToastProps> = ({
  record,
  remainingCount,
  isPlayScreen,
  onDismiss,
  onViewBadges,
}) => {
  const def = getWeeklyBadgeDef(record.badgeId);
  const pausedRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const recordKey = buildWeeklyBadgeStorageKey(record.weekKey, record.badgeId);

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
  }, [recordKey]);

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

  if (!def) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="weekly-badge-toast"
      data-badge-id={record.badgeId}
      onMouseEnter={pauseTimer}
      onMouseLeave={resumeTimer}
      onFocusCapture={pauseTimer}
      onBlurCapture={resumeTimer}
      className={`fixed z-40 left-3 right-3 sm:left-auto sm:right-5 sm:w-[360px] max-w-[calc(100vw-1.5rem)] cc-card-featured rounded-2xl p-3 flex items-center gap-3 shadow-lg animate-badge-pop ${
        isPlayScreen
          ? 'bottom-[calc(1rem+env(safe-area-inset-bottom,0px))] md:bottom-5'
          : 'bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] md:bottom-5'
      }`}
    >
      <WeeklyBadgeIcon badgeId={record.badgeId} earned size="sm" />

      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-semibold text-[var(--ok)] leading-tight">
          Weekly badge earned
          {remainingCount > 1 ? ` · +${remainingCount - 1} more` : ''}
        </div>
        <div className="font-display font-bold text-sm text-[var(--ink)] leading-snug truncate">
          {def.title}
        </div>
        {record.summary && (
          <p className="text-[11px] text-[var(--mute)] leading-snug line-clamp-2">
            {record.summary}
          </p>
        )}
      </div>

      <div className="flex items-center gap-0.5 shrink-0">
        {onViewBadges && (
          <button
            type="button"
            onClick={onViewBadges}
            className="min-h-[44px] px-2.5 rounded-xl text-xs font-semibold text-[var(--accent)] hover:bg-[var(--surface-alt)] transition-colors"
          >
            View
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss weekly badge notification"
          className="min-h-[44px] min-w-[44px] rounded-xl grid place-items-center text-[var(--mute)] hover:text-[var(--ink)] hover:bg-[var(--surface-alt)] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

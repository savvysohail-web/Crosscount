import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Check, Eye, Lock, X } from 'lucide-react';
import { PlayerProfile, ThemeId } from '../../types/game';
import { THEMES, UnlockableTheme } from '../../utils/progression';
import { sound } from '../../utils/sound';
import { ProgressBar } from '../ui';

const PREVIEW_DURATION_SEC = 5;

const THEME_META_COLORS: Record<ThemeId, string> = {
  studio: '#f4f4f5',
  midnight: '#101113',
  'emerald-paper': '#f1f5f2',
  'obsidian-gold': '#101014',
  'high-contrast': '#ffffff',
  sunset: '#17101a',
  aurora: '#0b1517',
};

interface ThemePickerProps {
  profile: PlayerProfile;
  onEquipTheme: (theme: ThemeId) => void;
  testIdPrefix?: string;
}

function MiniThemePreview({ theme }: { theme: UnlockableTheme }) {
  return (
    <div
      aria-hidden="true"
      className="rounded-xl p-2 border border-black/10 space-y-1.5"
      style={{ backgroundColor: theme.swatchBg }}
    >
      {/* Mini header bar */}
      <div className="flex items-center justify-between gap-1">
        <div
          className="h-2 w-10 rounded-full opacity-90"
          style={{ backgroundColor: theme.swatchInk }}
        />
        <div
          className="h-2 w-2 rounded-full"
          style={{ backgroundColor: theme.swatchAccent }}
        />
      </div>

      {/* Mini card surface with horizontal progress bar */}
      <div
        className="rounded-lg p-1.5 space-y-1.5 border border-black/10"
        style={{ backgroundColor: theme.swatchSurface }}
      >
        <div
          className="h-1.5 w-3/4 rounded-full opacity-70"
          style={{ backgroundColor: theme.swatchMute }}
        />
        <div
          className="h-1.5 w-full rounded-full overflow-hidden"
          style={{ backgroundColor: `${theme.swatchMute}40` }}
        >
          <div
            className="h-full w-2/3 rounded-full"
            style={{ backgroundColor: theme.swatchAccent }}
          />
        </div>
        <div className="flex justify-end">
          <div
            className="h-2.5 w-8 rounded-md"
            style={{ backgroundColor: theme.swatchAccent }}
          />
        </div>
      </div>
    </div>
  );
}

export const ThemePicker: React.FC<ThemePickerProps> = ({
  profile,
  onEquipTheme,
  testIdPrefix = 'theme-picker',
}) => {
  const savedTheme = profile.cosmetics.theme;
  const savedThemeRef = useRef<ThemeId>(savedTheme);
  savedThemeRef.current = savedTheme;

  const [previewThemeId, setPreviewThemeId] = useState<ThemeId | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(PREVIEW_DURATION_SEC);
  const isPreviewingRef = useRef(false);
  const timeoutRef = useRef<number | null>(null);
  const intervalRef = useRef<number | null>(null);

  const applyDomTheme = useCallback((themeId: ThemeId) => {
    document.documentElement.setAttribute('data-theme', themeId);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', THEME_META_COLORS[themeId] ?? '#f4f4f5');
    }
  }, []);

  const clearTimers = useCallback(() => {
    if (timeoutRef.current !== null) {
      window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
    }
    if (intervalRef.current !== null) {
      window.clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
  }, []);

  const stopPreview = useCallback(() => {
    clearTimers();
    isPreviewingRef.current = false;
    setPreviewThemeId(null);
    setSecondsLeft(PREVIEW_DURATION_SEC);
    applyDomTheme(savedThemeRef.current);
  }, [applyDomTheme, clearTimers]);

  const startLockedPreview = useCallback(
    (themeId: ThemeId) => {
      sound.play('tap');
      clearTimers();
      isPreviewingRef.current = true;
      setPreviewThemeId(themeId);
      setSecondsLeft(PREVIEW_DURATION_SEC);
      applyDomTheme(themeId);

      const startedAt = Date.now();
      intervalRef.current = window.setInterval(() => {
        const elapsedSec = Math.floor((Date.now() - startedAt) / 1000);
        const remaining = Math.max(0, PREVIEW_DURATION_SEC - elapsedSec);
        setSecondsLeft(remaining);
      }, 250);

      timeoutRef.current = window.setTimeout(() => {
        clearTimers();
        isPreviewingRef.current = false;
        setPreviewThemeId(null);
        setSecondsLeft(PREVIEW_DURATION_SEC);
        applyDomTheme(savedThemeRef.current);
      }, PREVIEW_DURATION_SEC * 1000);
    },
    [applyDomTheme, clearTimers]
  );

  // Revert any active temporary preview immediately on unmount / navigation away
  useEffect(() => {
    return () => {
      clearTimers();
      if (isPreviewingRef.current) {
        isPreviewingRef.current = false;
        applyDomTheme(savedThemeRef.current);
      }
    };
  }, [applyDomTheme, clearTimers]);

  const previewThemeDef = useMemo(
    () => (previewThemeId ? THEMES.find((t) => t.id === previewThemeId) ?? null : null),
    [previewThemeId]
  );

  const unlockedCount = useMemo(
    () => THEMES.filter((t) => t.isUnlocked(profile)).length,
    [profile]
  );

  return (
    <div className="space-y-3" data-testid={testIdPrefix}>
      <div className="flex items-center justify-between text-xs text-[var(--mute)] px-0.5">
        <span>Preview locked themes for 5 seconds</span>
        <span className="font-mono-num font-semibold">
          {unlockedCount}/{THEMES.length} unlocked
        </span>
      </div>

      {/* Live temporary preview banner */}
      {previewThemeDef && (
        <div
          role="status"
          aria-live="polite"
          data-testid={`${testIdPrefix}-preview-banner`}
          className="rounded-2xl border border-[var(--accent)] bg-[var(--accent-soft)] p-3 space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-xs font-bold text-[var(--ink)] flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                <span className="truncate">
                  Previewing {previewThemeDef.name}
                </span>
              </div>
              <div className="text-[11px] text-[var(--mute)]">
                Reverts automatically in {secondsLeft}s · Not saved
              </div>
            </div>
            <button
              type="button"
              data-testid={`${testIdPrefix}-stop-preview`}
              onClick={stopPreview}
              className="min-h-[44px] px-3 rounded-xl bg-[var(--surface)] border border-[var(--line-strong)] text-xs font-semibold text-[var(--ink)] hover:bg-[var(--surface-alt)] inline-flex items-center gap-1 shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>End</span>
            </button>
          </div>
          <ProgressBar
            value={secondsLeft}
            max={PREVIEW_DURATION_SEC}
            size="sm"
            tone="accent"
            ariaLabel="Theme preview time remaining"
          />
        </div>
      )}

      {/* Theme grid with miniature UI previews */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {THEMES.map((t) => {
          const unlocked = t.isUnlocked(profile);
          const equipped = savedTheme === t.id;
          const isPreviewing = previewThemeId === t.id;
          const prog = !unlocked ? t.getProgress(profile) : null;

          if (unlocked) {
            return (
              <button
                key={t.id}
                type="button"
                data-testid={`${testIdPrefix}-card-${t.id}`}
                data-theme-unlocked="true"
                data-theme-equipped={equipped ? 'true' : 'false'}
                onClick={() => {
                  sound.play('tap');
                  if (previewThemeId) {
                    clearTimers();
                    setPreviewThemeId(null);
                  }
                  onEquipTheme(t.id);
                }}
                className={`min-h-[44px] p-3 rounded-2xl border text-left transition-colors flex flex-col gap-2.5 ${
                  equipped
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-strong)]'
                }`}
              >
                <MiniThemePreview theme={t} />
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm text-[var(--ink)] truncate">
                      {t.name}
                    </span>
                    {equipped && (
                      <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--mute)] leading-snug line-clamp-2">
                    {t.description}
                  </p>
                  <div
                    className={`text-[11px] font-semibold pt-0.5 ${
                      equipped ? 'text-[var(--accent)]' : 'text-[var(--ok)]'
                    }`}
                  >
                    {equipped ? 'Equipped' : 'Unlocked · Tap to apply'}
                  </div>
                </div>
              </button>
            );
          }

          return (
            <div
              key={t.id}
              data-testid={`${testIdPrefix}-card-${t.id}`}
              data-theme-unlocked="false"
              data-theme-equipped="false"
              className={`p-3 rounded-2xl border text-left flex flex-col gap-2.5 ${
                isPreviewing
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'border-[var(--line)] bg-[var(--surface-alt)]'
              }`}
            >
              <MiniThemePreview theme={t} />

              <div className="min-w-0 space-y-1.5 flex-1 flex flex-col justify-between">
                <div className="space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display font-bold text-sm text-[var(--ink)] truncate">
                      {t.name}
                    </span>
                    <Lock className="w-3.5 h-3.5 text-[var(--mute)] shrink-0" />
                  </div>
                  <p className="text-[11px] text-[var(--mute)] leading-snug line-clamp-2">
                    {t.description}
                  </p>
                </div>

                {prog && (
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1 text-[10px] font-semibold text-[var(--mute)]">
                      <span className="truncate">{t.unlockRequirement}</span>
                      <span className="font-mono-num shrink-0">{prog.label}</span>
                    </div>
                    <ProgressBar
                      value={prog.current}
                      max={prog.target}
                      size="sm"
                      tone="accent"
                      ariaLabel={`${t.name} unlock progress`}
                    />
                  </div>
                )}

                <button
                  type="button"
                  data-testid={`${testIdPrefix}-preview-${t.id}`}
                  onClick={() => startLockedPreview(t.id)}
                  className="w-full min-h-[44px] px-3 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] text-xs font-semibold text-[var(--ink)] hover:border-[var(--accent)] transition-colors inline-flex items-center justify-center gap-1.5"
                >
                  <Eye className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />
                  <span>
                    {isPreviewing
                      ? `Previewing (${secondsLeft}s)`
                      : 'Preview (5s)'}
                  </span>
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

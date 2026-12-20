import React, { useMemo, useState } from 'react';
import { Check, Delete, Lock, RotateCcw } from 'lucide-react';
import { PadStyleId, PlayerProfile } from '../../types/game';
import { PAD_STYLES } from '../../utils/progression';
import { sound } from '../../utils/sound';
import { getPadKeyClasses } from '../NumberPad';
import { ProgressBar } from '../ui';

interface NumberPadPickerProps {
  profile: PlayerProfile;
  onEquipPad: (padStyle: PadStyleId) => void;
  testIdPrefix?: string;
}

const MINI_DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'] as const;
const PREVIEW_MAX_LEN = 8;

export const NumberPadPicker: React.FC<NumberPadPickerProps> = ({
  profile,
  onEquipPad,
  testIdPrefix = 'pad-picker',
}) => {
  const equippedPad = profile.cosmetics.padStyle;
  const [previewPadId, setPreviewPadId] = useState<PadStyleId>(equippedPad);
  const [sampleInput, setSampleInput] = useState('42');

  const activeDef = useMemo(
    () => PAD_STYLES.find((p) => p.id === previewPadId) ?? PAD_STYLES[0],
    [previewPadId]
  );

  const unlockedCount = useMemo(
    () => PAD_STYLES.filter((p) => p.isUnlocked(profile)).length,
    [profile]
  );

  const isPreviewUnlocked = activeDef.isUnlocked(profile);
  const isPreviewEquipped = equippedPad === activeDef.id;
  const previewProgress = !isPreviewUnlocked ? activeDef.getProgress(profile) : null;

  const handlePreviewKey = (key: string) => {
    sound.play('tap');
    if (key === 'clear') {
      setSampleInput('');
      return;
    }
    if (key === 'del') {
      setSampleInput((prev) => prev.slice(0, -1));
      return;
    }
    setSampleInput((prev) =>
      prev.length >= PREVIEW_MAX_LEN ? prev : `${prev}${key}`
    );
  };

  const handleSelectCard = (id: PadStyleId) => {
    sound.play('tap');
    setPreviewPadId(id);
  };

  const handleEquip = () => {
    if (!isPreviewUnlocked || isPreviewEquipped) return;
    sound.play('tap');
    onEquipPad(activeDef.id);
  };

  return (
    <div className="space-y-4" data-testid={testIdPrefix}>
      {/* Interactive real-size "Try It" preview */}
      <div className="rounded-2xl bg-[var(--surface-alt)] border border-[var(--line)] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="text-[11px] font-semibold text-[var(--mute)]">
              Try It · Live Preview
            </div>
            <div className="font-display font-bold text-base text-[var(--ink)] flex flex-wrap items-center gap-2">
              <span>{activeDef.name}</span>
              <span className="text-[11px] font-semibold text-[var(--mute)]">
                {isPreviewEquipped
                  ? '· Equipped'
                  : isPreviewUnlocked
                  ? '· Unlocked'
                  : '· Locked'}
              </span>
            </div>
            <p className="text-xs text-[var(--mute)] mt-0.5 leading-snug">
              {activeDef.description}
            </p>
          </div>
          <span className="text-xs font-mono-num font-semibold text-[var(--mute)] shrink-0">
            {unlockedCount}/{PAD_STYLES.length} unlocked
          </span>
        </div>

        {/* Local display screen for Try It preview */}
        <div className="rounded-xl bg-[var(--surface)] border border-[var(--line-strong)] px-3.5 py-2.5 flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-[var(--mute)] shrink-0">
            Display
          </span>
          <span
            data-testid={`${testIdPrefix}-display`}
            className={`font-num text-xl sm:text-2xl font-bold tracking-tight truncate ${
              sampleInput ? 'text-[var(--ink)]' : 'text-[var(--mute)]'
            }`}
          >
            {sampleInput || 'Tap a key'}
          </span>
        </div>

        {/* Real-size keypad using shared getPadKeyClasses */}
        <div
          data-pad-style={activeDef.id}
          role="group"
          aria-label={`Try ${activeDef.name} number pad`}
          className="grid grid-cols-3 gap-1.5 sm:gap-2 max-w-[360px] mx-auto"
        >
          {MINI_DIGITS.map((digit) => (
            <button
              key={digit}
              type="button"
              data-testid={`${testIdPrefix}-key-${digit}`}
              onClick={() => handlePreviewKey(digit)}
              className={getPadKeyClasses(activeDef.id, false, false, 'compact')}
            >
              {digit}
            </button>
          ))}
          <button
            type="button"
            data-testid={`${testIdPrefix}-clear`}
            aria-label="Clear preview display"
            onClick={() => handlePreviewKey('clear')}
            className={getPadKeyClasses(activeDef.id, true, false, 'compact')}
          >
            <span className="inline-flex items-center gap-1">
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              <span>Clear</span>
            </span>
          </button>
          <button
            type="button"
            data-testid={`${testIdPrefix}-key-0`}
            onClick={() => handlePreviewKey('0')}
            className={getPadKeyClasses(activeDef.id, false, false, 'compact')}
          >
            0
          </button>
          <button
            type="button"
            data-testid={`${testIdPrefix}-del`}
            aria-label="Delete preview digit"
            onClick={() => handlePreviewKey('del')}
            className={getPadKeyClasses(activeDef.id, true, false, 'compact')}
          >
            <Delete className="w-4 h-4" />
          </button>
        </div>

        {/* Unlock progress bar when previewing a locked pad */}
        {!isPreviewUnlocked && previewProgress && (
          <div className="space-y-1 pt-0.5">
            <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
              <span className="text-[var(--mute)] flex items-center gap-1 min-w-0">
                <Lock className="w-3 h-3 shrink-0" />
                <span className="truncate">{activeDef.unlockRequirement}</span>
              </span>
              <span className="font-mono-num text-[var(--ink)] shrink-0">
                {previewProgress.label}
              </span>
            </div>
            <ProgressBar
              value={previewProgress.current}
              max={previewProgress.target}
              size="sm"
              tone="accent"
              ariaLabel={`${activeDef.name} unlock progress`}
            />
          </div>
        )}

        {/* Equip control — never enables for locked pads */}
        <button
          type="button"
          data-testid={`${testIdPrefix}-equip`}
          disabled={!isPreviewUnlocked || isPreviewEquipped}
          onClick={handleEquip}
          className={`w-full min-h-[44px] px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 transition-colors ${
            isPreviewEquipped
              ? 'bg-[var(--ok-soft)] text-[var(--ok)] border border-[var(--line)] cursor-default'
              : isPreviewUnlocked
              ? 'bg-[var(--accent)] text-[var(--on-accent)] hover:opacity-95'
              : 'bg-[var(--surface)] text-[var(--mute)] border border-[var(--line)] cursor-not-allowed'
          }`}
        >
          {isPreviewEquipped ? (
            <>
              <Check className="w-4 h-4 shrink-0" />
              <span>Equipped</span>
            </>
          ) : isPreviewUnlocked ? (
            <span>Equip {activeDef.name}</span>
          ) : (
            <>
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                Locked{previewProgress ? ` · ${previewProgress.current}/${previewProgress.target}` : ''}
              </span>
            </>
          )}
        </button>
      </div>

      {/* Horizontal scroll-snap carousel with miniature 3x3 previews */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs text-[var(--mute)] px-0.5">
          <span>Tap any pad to preview</span>
          <span>Swipe for more</span>
        </div>
        <div
          className="flex gap-2.5 overflow-x-auto snap-x snap-mandatory pb-2 -mx-1 px-1 cc-no-scrollbar"
          role="listbox"
          aria-label="Number pad styles"
        >
          {PAD_STYLES.map((pad) => {
            const unlocked = pad.isUnlocked(profile);
            const equipped = equippedPad === pad.id;
            const selectedForPreview = previewPadId === pad.id;
            const prog = !unlocked ? pad.getProgress(profile) : null;

            return (
              <button
                key={pad.id}
                type="button"
                role="option"
                aria-selected={selectedForPreview}
                data-testid={`${testIdPrefix}-card-${pad.id}`}
                data-pad-unlocked={unlocked ? 'true' : 'false'}
                data-pad-equipped={equipped ? 'true' : 'false'}
                onClick={() => handleSelectCard(pad.id)}
                className={`snap-start shrink-0 w-[166px] sm:w-[178px] min-h-[44px] rounded-2xl border p-3 text-left transition-colors flex flex-col gap-2.5 ${
                  selectedForPreview
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                    : equipped
                    ? 'border-[var(--ok)] bg-[var(--surface)]'
                    : 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-strong)]'
                }`}
              >
                {/* Miniature 3×3 keypad using shared getPadKeyClasses */}
                <div
                  aria-hidden="true"
                  className="grid grid-cols-3 gap-1 p-1.5 rounded-xl bg-[var(--surface-alt)] border border-[var(--line)] pointer-events-none"
                >
                  {MINI_DIGITS.map((d) => {
                    const keyCls = getPadKeyClasses(pad.id, false, false, 'compact');
                    return (
                      <div
                        key={d}
                        className={`${keyCls} !h-7 !min-h-0 !text-[11px] !leading-none`}
                      >
                        {d}
                      </div>
                    );
                  })}
                </div>

                <div className="min-w-0 space-y-1 flex-1 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="font-display font-bold text-sm text-[var(--ink)] truncate">
                        {pad.name}
                      </span>
                      {equipped ? (
                        <Check className="w-3.5 h-3.5 text-[var(--ok)] shrink-0" />
                      ) : !unlocked ? (
                        <Lock className="w-3.5 h-3.5 text-[var(--mute)] shrink-0" />
                      ) : null}
                    </div>
                    <div
                      className={`text-[11px] font-semibold mt-0.5 ${
                        equipped
                          ? 'text-[var(--ok)]'
                          : unlocked
                          ? 'text-[var(--accent)]'
                          : 'text-[var(--mute)]'
                      }`}
                    >
                      {equipped ? 'Equipped' : unlocked ? 'Unlocked' : 'Locked'}
                    </div>
                  </div>

                  {!unlocked && prog && (
                    <div className="space-y-1 pt-0.5">
                      <ProgressBar
                        value={prog.current}
                        max={prog.target}
                        size="sm"
                        tone="accent"
                        ariaLabel={`${pad.name} progress`}
                      />
                      <div className="text-[10px] text-[var(--mute)] leading-tight line-clamp-2">
                        {pad.unlockRequirement}
                      </div>
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

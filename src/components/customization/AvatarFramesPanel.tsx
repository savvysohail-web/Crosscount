import React, { useMemo } from 'react';
import { Check, Lock } from 'lucide-react';
import { AvatarFrameId, PlayerProfile } from '../../types/game';
import { AVATAR_FRAMES, DEFAULT_AVATAR_FRAME_ID, isValidAvatarFrameId } from '../../utils/progression';
import { sound } from '../../utils/sound';
import { PlayerAvatar } from '../PlayerAvatar';
import { ProgressBar } from '../ui';

interface AvatarFramesPanelProps {
  profile: PlayerProfile;
  onEquipFrame: (frameId: AvatarFrameId) => void;
  testIdPrefix?: string;
}

export const AvatarFramesPanel: React.FC<AvatarFramesPanelProps> = ({
  profile,
  onEquipFrame,
  testIdPrefix = 'frame-picker',
}) => {
  const equippedFrame: AvatarFrameId = isValidAvatarFrameId(profile.cosmetics.avatarFrame)
    ? profile.cosmetics.avatarFrame
    : DEFAULT_AVATAR_FRAME_ID;

  const unlockedCount = useMemo(
    () => AVATAR_FRAMES.filter((f) => f.isUnlocked(profile)).length,
    [profile]
  );

  return (
    <div className="space-y-3" data-testid={testIdPrefix}>
      <div className="flex items-center justify-between text-xs text-[var(--mute)] px-0.5">
        <span>Frames wrap your active avatar everywhere</span>
        <span className="font-mono-num font-semibold">
          {unlockedCount}/{AVATAR_FRAMES.length} unlocked
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {AVATAR_FRAMES.map((frame) => {
          const unlocked = frame.isUnlocked(profile);
          const equipped = equippedFrame === frame.id;
          const prog = !unlocked ? frame.getProgress(profile) : null;

          return (
            <button
              key={frame.id}
              type="button"
              disabled={!unlocked}
              data-testid={`avatar-frame-${frame.id}`}
              data-unlocked={unlocked ? 'true' : 'false'}
              data-equipped={equipped ? 'true' : 'false'}
              data-frame-unlocked={unlocked ? 'true' : 'false'}
              data-frame-equipped={equipped ? 'true' : 'false'}
              onClick={() => {
                if (!unlocked || equipped) return;
                sound.play('tap');
                onEquipFrame(frame.id);
              }}
              className={`min-h-[72px] p-3 rounded-2xl border text-left transition-colors flex items-center gap-3 ${
                equipped
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                  : unlocked
                  ? 'border-[var(--line)] bg-[var(--surface)] hover:border-[var(--line-strong)]'
                  : 'border-[var(--line)] bg-[var(--surface-alt)] opacity-85 cursor-not-allowed'
              }`}
            >
              <PlayerAvatar
                avatarId={profile.avatarId}
                frameId={frame.id}
                size="lg"
                label={`${frame.name} frame preview`}
              />

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-display font-bold text-sm text-[var(--ink)] truncate">
                    {frame.name}
                  </span>
                  {equipped ? (
                    <Check className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  ) : !unlocked ? (
                    <Lock className="w-3.5 h-3.5 text-[var(--mute)] shrink-0" />
                  ) : null}
                </div>

                <p className="text-[11px] text-[var(--mute)] leading-snug line-clamp-2">
                  {unlocked ? frame.description : frame.unlockRequirement}
                </p>

                {equipped ? (
                  <div className="text-[11px] font-semibold text-[var(--accent)]">
                    Equipped
                  </div>
                ) : unlocked ? (
                  <div className="text-[11px] font-semibold text-[var(--ok)]">
                    Unlocked · Tap to equip
                  </div>
                ) : prog ? (
                  <div className="space-y-1 pt-0.5">
                    <ProgressBar
                      value={prog.current}
                      max={prog.target}
                      size="sm"
                      tone="accent"
                      ariaLabel={`${frame.name} unlock progress`}
                    />
                    <div className="text-[10px] font-mono-num font-semibold text-[var(--mute)]">
                      {prog.label}
                    </div>
                  </div>
                ) : null}
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};

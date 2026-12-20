import React, { useEffect, useId, useState } from 'react';
import { AnyAvatarId, AvatarFrameId, HumanAvatarId } from '../types/game';
import { AvatarDef, getAvatarById } from '../utils/avatars';
import { getHumanAvatarById, isValidHumanAvatarId } from '../utils/humanAvatars';
import { getHumanAvatarAssetUrl } from '../utils/humanAvatarAssets';
import { DEFAULT_AVATAR_FRAME_ID, isValidAvatarFrameId } from '../utils/progression';

type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

interface PlayerAvatarProps {
  avatarId: AnyAvatarId | string;
  frameId?: AvatarFrameId | string;
  size?: AvatarSize;
  level?: number;
  className?: string;
  label?: string;
}

const SIZE_CLASSES: Record<AvatarSize, string> = {
  xs: 'w-7 h-7 rounded-lg',
  sm: 'w-9 h-9 rounded-xl',
  md: 'w-11 h-11 rounded-2xl',
  lg: 'w-14 h-14 rounded-2xl',
  xl: 'w-20 h-20 rounded-3xl',
};

// Matches each CSS border-radius in the 64x64 SVG coordinate system so concentric frames stay razor-sharp.
const SVG_CORNER_RADIUS: Record<AvatarSize, number> = {
  xs: 18.3,
  sm: 21.3,
  md: 23.3,
  lg: 18.3,
  xl: 19.2,
};

function insetRectProps(outerRadius: number, inset: number) {
  return {
    x: inset,
    y: inset,
    width: 64 - inset * 2,
    height: 64 - inset * 2,
    rx: Math.max(2, outerRadius - inset),
  };
}

function renderAvatarFrame(frameId: AvatarFrameId, size: AvatarSize, goldGradId: string) {
  if (frameId === 'classic') return null;

  const r = SVG_CORNER_RADIUS[size];
  const isXs = size === 'xs';
  const isCompact = size === 'xs' || size === 'sm';
  const isLarge = size === 'lg' || size === 'xl';

  switch (frameId) {
    case 'vermilion-edge': {
      const outerSw = isCompact ? 7.8 : 6.6;
      const spacerInset = isCompact ? 4.6 : 4.0;
      const notchLen = isLarge ? 7 : 5.5;
      return (
        <g pointerEvents="none">
          <rect
            x="0"
            y="0"
            width="64"
            height="64"
            rx={r}
            fill="none"
            stroke="var(--frame-vermilion)"
            strokeWidth={outerSw}
          />
          <rect
            {...insetRectProps(r, spacerInset)}
            fill="none"
            stroke="var(--surface)"
            strokeWidth={isCompact ? 1.2 : 1.1}
          />
          {!isCompact && (
            <rect
              {...insetRectProps(r, 5.6)}
              fill="none"
              stroke="var(--frame-vermilion)"
              strokeWidth="0.95"
              opacity="0.82"
            />
          )}
          {!isXs && (
            <>
              <line
                x1={32 - notchLen / 2}
                y1="1.7"
                x2={32 + notchLen / 2}
                y2="1.7"
                stroke="var(--surface)"
                strokeWidth="1.25"
                strokeLinecap="round"
              />
              <line
                x1={32 - notchLen / 2}
                y1="62.3"
                x2={32 + notchLen / 2}
                y2="62.3"
                stroke="var(--surface)"
                strokeWidth="1.25"
                strokeLinecap="round"
              />
            </>
          )}
          {!isCompact && (
            <>
              <line
                x1="1.7"
                y1={32 - notchLen / 2}
                x2="1.7"
                y2={32 + notchLen / 2}
                stroke="var(--surface)"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
              <line
                x1="62.3"
                y1={32 - notchLen / 2}
                x2="62.3"
                y2={32 + notchLen / 2}
                stroke="var(--surface)"
                strokeWidth="1.2"
                strokeLinecap="round"
              />
            </>
          )}
        </g>
      );
    }

    case 'crosswise-grid': {
      const outerSw = isCompact ? 7.4 : 6.0;
      const spacerInset = isCompact ? 4.4 : 3.7;
      const dashInset = isCompact ? 6.0 : 5.3;
      return (
        <g pointerEvents="none">
          <rect
            x="0"
            y="0"
            width="64"
            height="64"
            rx={r}
            fill="none"
            stroke="var(--frame-grid)"
            strokeWidth={outerSw}
          />
          <rect
            {...insetRectProps(r, spacerInset)}
            fill="none"
            stroke="var(--surface)"
            strokeWidth={isCompact ? 1.2 : 1.1}
          />
          <rect
            {...insetRectProps(r, dashInset)}
            fill="none"
            stroke="var(--frame-grid)"
            strokeWidth={isCompact ? 1.05 : 0.95}
            strokeDasharray={isXs ? undefined : isCompact ? '3.4 2.4' : '3.2 2.2'}
          />
          {/* Cardinal registration ticks */}
          <rect x="31.2" y="0.6" width="1.6" height={isCompact ? 4.4 : 4.2} fill="var(--frame-grid-accent)" />
          <rect x="31.2" y={isCompact ? 59.0 : 59.2} width="1.6" height={isCompact ? 4.4 : 4.2} fill="var(--frame-grid-accent)" />
          <rect x="0.6" y="31.2" width={isCompact ? 4.4 : 4.2} height="1.6" fill="var(--frame-grid-accent)" />
          <rect x={isCompact ? 59.0 : 59.2} y="31.2" width={isCompact ? 4.4 : 4.2} height="1.6" fill="var(--frame-grid-accent)" />
          {/* Top-center crosswise crest plate on md+ */}
          {!isCompact && (
            <g>
              <rect
                x="26.8"
                y="0.5"
                width="10.4"
                height="6.4"
                rx="1.8"
                fill="var(--frame-grid)"
                stroke="var(--surface)"
                strokeWidth="0.9"
              />
              <path
                d="M30.2 2.2 L33.8 5.2 M33.8 2.2 L30.2 5.2"
                stroke="var(--surface)"
                strokeWidth="1.25"
                strokeLinecap="round"
              />
            </g>
          )}
          {/* Subtle top-left / top-right drafting squares on lg+ */}
          {isLarge && (
            <>
              <circle cx="10.2" cy="10.2" r="1.15" fill="var(--frame-grid-accent)" />
              <circle cx="53.8" cy="10.2" r="1.15" fill="var(--frame-grid-accent)" />
              <circle cx="10.2" cy="53.8" r="1.15" fill="var(--frame-grid-accent)" />
            </>
          )}
        </g>
      );
    }

    case 'mastery-laurel': {
      const outerSw = isCompact ? 7.6 : 6.4;
      const goldInset = isCompact ? 4.5 : 3.9;
      return (
        <g pointerEvents="none">
          <rect
            x="0"
            y="0"
            width="64"
            height="64"
            rx={r}
            fill="none"
            stroke="var(--frame-laurel)"
            strokeWidth={outerSw}
          />
          <rect
            {...insetRectProps(r, goldInset)}
            fill="none"
            stroke="var(--surface)"
            strokeWidth="0.95"
            opacity="0.92"
          />
          <rect
            {...insetRectProps(r, isCompact ? 5.6 : 5.0)}
            fill="none"
            stroke="var(--frame-laurel-accent)"
            strokeWidth={isCompact ? 1.35 : 1.25}
          />
          {/* Top-center gold accent diamond */}
          <polygon
            points={isCompact ? '32,0.8 34.4,3.1 32,5.4 29.6,3.1' : '32,0.7 34.3,2.9 32,5.1 29.7,2.9'}
            fill="var(--frame-laurel-accent)"
            stroke="var(--surface)"
            strokeWidth="0.7"
          />
          {/* Minimalist symmetrical laurel leaves along flanks & crown on sm+ */}
          {!isXs && (
            <>
              <ellipse
                cx="26.2"
                cy="3.0"
                rx="2.3"
                ry="1.05"
                transform="rotate(-14 26.2 3.0)"
                fill="var(--surface)"
                opacity="0.92"
              />
              <ellipse
                cx="37.8"
                cy="3.0"
                rx="2.3"
                ry="1.05"
                transform="rotate(14 37.8 3.0)"
                fill="var(--surface)"
                opacity="0.92"
              />
            </>
          )}
          {!isCompact && (
            <g fill="var(--frame-laurel)" stroke="var(--surface)" strokeWidth="0.45">
              {/* Left sprig */}
              <path d="M7.6 25.0 Q10.0 25.8 9.2 28.4 Q6.8 27.6 7.6 25.0 Z" />
              <path d="M7.3 30.8 Q9.9 31.8 9.0 34.4 Q6.5 33.4 7.3 30.8 Z" />
              <path d="M7.8 36.6 Q10.2 37.8 9.2 40.2 Q6.8 39.0 7.8 36.6 Z" />
              {/* Right sprig */}
              <path d="M56.4 25.0 Q54.0 25.8 54.8 28.4 Q57.2 27.6 56.4 25.0 Z" />
              <path d="M56.7 30.8 Q54.1 31.8 55.0 34.4 Q57.5 33.4 56.7 30.8 Z" />
              <path d="M56.2 36.6 Q53.8 37.8 54.8 40.2 Q57.2 39.0 56.2 36.6 Z" />
            </g>
          )}
          {isLarge && (
            <>
              <circle cx="22.1" cy="3.1" r="0.95" fill="var(--frame-laurel-accent)" />
              <circle cx="41.9" cy="3.1" r="0.95" fill="var(--frame-laurel-accent)" />
            </>
          )}
        </g>
      );
    }

    case 'obsidian-halo': {
      const bezelInset = isCompact ? 2.8 : 2.6;
      const bezelSw = isCompact ? 4.4 : 3.9;
      const haloInset = isCompact ? 5.6 : 5.2;
      return (
        <g pointerEvents="none">
          {/* Outer obsidian fill up to clipped corner */}
          <rect
            x="0"
            y="0"
            width="64"
            height="64"
            rx={r}
            fill="none"
            stroke="var(--frame-obsidian)"
            strokeWidth={isCompact ? 9.6 : 8.8}
          />
          {/* Crisp fine outer gold micro-rim for separation on dark surfaces */}
          <rect
            x="0"
            y="0"
            width="64"
            height="64"
            rx={r}
            fill="none"
            stroke={`url(#${goldGradId})`}
            strokeWidth={isCompact ? 2.4 : 2.0}
          />
          {/* Recessed obsidian cushion */}
          <rect
            {...insetRectProps(r, bezelInset)}
            fill="none"
            stroke="var(--frame-obsidian)"
            strokeWidth={bezelSw}
          />
          {/* Brushed-gold inner halo ring */}
          <rect
            {...insetRectProps(r, haloInset)}
            fill="none"
            stroke={`url(#${goldGradId})`}
            strokeWidth={isCompact ? 1.65 : 1.55}
          />
          {/* Cardinal gold diamond pips */}
          {!isXs && (
            <g fill="var(--frame-gold)">
              <polygon points="32,1.5 33.7,3.1 32,4.7 30.3,3.1" />
              <polygon points="32,59.3 33.7,60.9 32,62.5 30.3,60.9" />
              <polygon points="1.5,32 3.1,30.3 4.7,32 3.1,33.7" />
              <polygon points="59.3,32 60.9,30.3 62.5,32 60.9,33.7" />
            </g>
          )}
          {isLarge && (
            <g fill="var(--frame-gold)" opacity="0.9">
              <circle cx="26.5" cy="3.1" r="0.85" />
              <circle cx="37.5" cy="3.1" r="0.85" />
              <circle cx="26.5" cy="60.9" r="0.85" />
              <circle cx="37.5" cy="60.9" r="0.85" />
            </g>
          )}
        </g>
      );
    }

    default:
      return null;
  }
}

function renderAvatarMotif(avatar: AvatarDef) {
  switch (avatar.motif) {
    case 'meridian':
      return (
        <>
          <circle cx="32" cy="32" r="20" stroke={avatar.fg} strokeWidth="2.2" fill="none" opacity="0.26" />
          <path d="M32 10 V54 M10 32 H54" stroke={avatar.fg} strokeWidth="1.8" opacity="0.35" />
          <path d="M18 46 L46 18" stroke={avatar.accent} strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="32" cy="32" r="6" fill={avatar.fg} />
          <circle cx="46" cy="18" r="4" fill={avatar.accent} />
        </>
      );

    case 'tangent':
      return (
        <>
          <polygon points="32,12 52,48 12,48" fill="none" stroke={avatar.fg} strokeWidth="2.6" strokeLinejoin="round" />
          <circle cx="32" cy="35" r="9.5" fill="none" stroke={avatar.accent} strokeWidth="2.6" />
          <line x1="12" y1="24" x2="52" y2="24" stroke={avatar.fg} strokeWidth="2" opacity="0.45" />
          <circle cx="32" cy="35" r="3" fill={avatar.fg} />
        </>
      );

    case 'apex':
      return (
        <>
          <polygon points="32,11 51,32 32,53 13,32" fill="none" stroke={avatar.fg} strokeWidth="2.4" />
          <polygon points="32,20 42,32 32,44 22,32" fill={avatar.accent} opacity="0.88" />
          <circle cx="32" cy="32" r="4.2" fill={avatar.bg} />
        </>
      );

    case 'prism':
      return (
        <>
          <rect x="14" y="14" width="24" height="24" rx="4" fill="none" stroke={avatar.fg} strokeWidth="2.4" opacity="0.85" />
          <rect x="26" y="26" width="24" height="24" rx="4" fill="none" stroke={avatar.accent} strokeWidth="2.6" />
          <line x1="14" y1="14" x2="26" y2="26" stroke={avatar.fg} strokeWidth="2" opacity="0.45" />
          <line x1="38" y1="38" x2="50" y2="50" stroke={avatar.accent} strokeWidth="2" opacity="0.65" />
        </>
      );

    case 'lattice':
      return (
        <>
          <line x1="22" y1="12" x2="22" y2="52" stroke={avatar.fg} strokeWidth="2" opacity="0.42" />
          <line x1="42" y1="12" x2="42" y2="52" stroke={avatar.fg} strokeWidth="2" opacity="0.42" />
          <line x1="12" y1="22" x2="52" y2="22" stroke={avatar.fg} strokeWidth="2" opacity="0.42" />
          <line x1="12" y1="42" x2="52" y2="42" stroke={avatar.fg} strokeWidth="2" opacity="0.42" />
          <line x1="22" y1="22" x2="42" y2="42" stroke={avatar.accent} strokeWidth="3.2" strokeLinecap="round" />
          <line x1="42" y1="22" x2="22" y2="42" stroke={avatar.fg} strokeWidth="3.2" strokeLinecap="round" />
          <circle cx="22" cy="22" r="3.4" fill={avatar.accent} />
          <circle cx="42" cy="42" r="3.4" fill={avatar.accent} />
        </>
      );

    case 'abacus':
      return (
        <>
          <line x1="14" y1="20" x2="50" y2="20" stroke={avatar.fg} strokeWidth="2.2" opacity="0.45" />
          <line x1="14" y1="32" x2="50" y2="32" stroke={avatar.fg} strokeWidth="2.2" opacity="0.45" />
          <line x1="14" y1="44" x2="50" y2="44" stroke={avatar.fg} strokeWidth="2.2" opacity="0.45" />
          <circle cx="24" cy="20" r="4.5" fill={avatar.fg} />
          <circle cx="38" cy="20" r="4.5" fill={avatar.accent} />
          <circle cx="32" cy="32" r="5" fill={avatar.accent} />
          <circle cx="22" cy="44" r="4.5" fill={avatar.accent} />
          <circle cx="42" cy="44" r="4.5" fill={avatar.fg} />
        </>
      );

    case 'matrix':
      return (
        <>
          {[19, 32, 45].map((y, rIdx) =>
            [19, 32, 45].map((x, cIdx) => {
              const isDiag = rIdx === cIdx;
              const isAnti = rIdx + cIdx === 2;
              return (
                <rect
                  key={`${x}-${y}`}
                  x={x - 3.8}
                  y={y - 3.8}
                  width="7.6"
                  height="7.6"
                  rx="2"
                  fill={isDiag ? avatar.accent : isAnti ? avatar.fg : avatar.fg}
                  opacity={isDiag ? 1 : isAnti ? 0.85 : 0.28}
                />
              );
            })
          )}
        </>
      );

    case 'astrolabe':
      return (
        <>
          <circle cx="32" cy="32" r="20" fill="none" stroke={avatar.fg} strokeWidth="2.2" opacity="0.55" />
          <circle cx="36" cy="28" r="12" fill="none" stroke={avatar.accent} strokeWidth="2.5" />
          <line x1="15" y1="49" x2="49" y2="15" stroke={avatar.fg} strokeWidth="2" opacity="0.7" />
          <circle cx="36" cy="28" r="3.5" fill={avatar.accent} />
          <circle cx="20" cy="44" r="2.8" fill={avatar.fg} />
        </>
      );

    case 'fibonacci':
      return (
        <>
          <path
            d="M32 32 m0 -4 a4 4 0 0 1 4 4 a6 6 0 0 1 -6 6 a10 10 0 0 1 -10 -10 a15 15 0 0 1 15 -15 a21 21 0 0 1 21 21"
            fill="none"
            stroke={avatar.accent}
            strokeWidth="2.8"
            strokeLinecap="round"
          />
          <circle cx="32" cy="32" r="2.8" fill={avatar.fg} />
          <circle cx="15" cy="18" r="2.2" fill={avatar.fg} opacity="0.5" />
        </>
      );

    case 'orbit':
      return (
        <>
          <ellipse cx="32" cy="32" rx="22" ry="9" transform="rotate(-28 32 32)" fill="none" stroke={avatar.fg} strokeWidth="2.1" opacity="0.65" />
          <ellipse cx="32" cy="32" rx="22" ry="9" transform="rotate(28 32 32)" fill="none" stroke={avatar.accent} strokeWidth="2.1" opacity="0.9" />
          <circle cx="32" cy="32" r="5" fill={avatar.fg} />
          <circle cx="49" cy="23" r="3" fill={avatar.accent} />
        </>
      );

    case 'contour':
      return (
        <>
          <path d="M10 42 Q22 24 34 34 T54 20" fill="none" stroke={avatar.fg} strokeWidth="2.4" strokeLinecap="round" opacity="0.45" />
          <path d="M10 34 Q24 14 36 26 T54 14" fill="none" stroke={avatar.accent} strokeWidth="2.8" strokeLinecap="round" />
          <path d="M10 50 Q24 33 36 43 T54 30" fill="none" stroke={avatar.fg} strokeWidth="2.2" strokeLinecap="round" opacity="0.85" />
        </>
      );

    case 'harmonic':
    default:
      return (
        <>
          <path
            d="M11 32 C18 14, 26 14, 32 32 C38 50, 46 50, 53 32"
            fill="none"
            stroke={avatar.accent}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M11 32 C18 46, 26 46, 32 32 C38 18, 46 18, 53 32"
            fill="none"
            stroke={avatar.fg}
            strokeWidth="2.2"
            strokeLinecap="round"
            opacity="0.72"
          />
          <circle cx="32" cy="32" r="3" fill={avatar.fg} />
        </>
      );
  }
}

export const PlayerAvatar: React.FC<PlayerAvatarProps> = ({
  avatarId,
  frameId,
  size = 'md',
  level,
  className = '',
  label,
}) => {
  const isHuman = isValidHumanAvatarId(avatarId);
  const humanDef = isHuman ? getHumanAvatarById(avatarId) : null;
  const humanSrc = isHuman ? getHumanAvatarAssetUrl(avatarId as HumanAvatarId) : null;
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [avatarId, humanSrc]);

  const avatar = getAvatarById(avatarId);
  const resolvedFrame: AvatarFrameId = isValidAvatarFrameId(frameId)
    ? frameId
    : DEFAULT_AVATAR_FRAME_ID;
  const isFramed = resolvedFrame !== 'classic';
  const motifScale = size === 'xs' || size === 'sm' ? 0.8 : 0.82;
  const gradId = useId();
  const goldGradId = `${gradId}-gold`;
  const frameInsetPct = isFramed ? (size === 'xs' || size === 'sm' ? '9%' : '8%') : '0%';
  const showHumanImg = Boolean(isHuman && humanDef && humanSrc && !imgFailed);
  const displayName = humanDef ? humanDef.name : avatar.name;

  return (
    <div
      data-frame={resolvedFrame}
      data-avatar-id={isHuman ? avatarId : avatar.id}
      data-avatar-kind={isHuman ? 'human' : 'geometric'}
      className={`${SIZE_CLASSES[size]} relative shrink-0 select-none ${className}`}
      aria-label={label ?? `${displayName} avatar`}
    >
      {showHumanImg && humanDef && humanSrc ? (
        <div className="relative w-full h-full rounded-[inherit] overflow-hidden shadow-xs" style={{ backgroundColor: humanDef.bg }}>
          <img
            src={humanSrc}
            alt=""
            draggable={false}
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="w-full h-full object-cover object-top block"
            style={
              isFramed
                ? {
                    position: 'absolute',
                    inset: frameInsetPct,
                    width: `calc(100% - ${size === 'xs' || size === 'sm' ? '18%' : '16%'})`,
                    height: `calc(100% - ${size === 'xs' || size === 'sm' ? '18%' : '16%'})`,
                    borderRadius: 'inherit',
                  }
                : undefined
            }
          />
          {isFramed && (
            <svg
              viewBox="0 0 64 64"
              className="absolute inset-0 w-full h-full pointer-events-none block"
              aria-hidden="true"
            >
              {resolvedFrame === 'obsidian-halo' && (
                <defs>
                  <linearGradient id={goldGradId} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="var(--frame-gold)" stopOpacity="0.92" />
                    <stop offset="50%" stopColor="var(--frame-gold)" stopOpacity="1" />
                    <stop offset="100%" stopColor="var(--frame-gold)" stopOpacity="0.82" />
                  </linearGradient>
                </defs>
              )}
              {renderAvatarFrame(resolvedFrame, size, goldGradId)}
            </svg>
          )}
        </div>
      ) : isHuman && humanDef ? (
        <div
          className="relative w-full h-full rounded-[inherit] overflow-hidden shadow-xs grid place-items-center font-display font-bold text-[#1f2937]"
          style={{ backgroundColor: humanDef.bg }}
          aria-hidden="true"
        >
          <span className={size === 'xs' ? 'text-xs' : size === 'sm' ? 'text-sm' : size === 'xl' ? 'text-2xl' : 'text-lg'}>
            {humanDef.name.charAt(0)}
          </span>
          {isFramed && (
            <svg
              viewBox="0 0 64 64"
              className="absolute inset-0 w-full h-full pointer-events-none block"
              aria-hidden="true"
            >
              {resolvedFrame === 'obsidian-halo' && (
                <defs>
                  <linearGradient id={goldGradId} x1="0" y1="0" x2="1" y2="1">
                    <stop offset="0%" stopColor="var(--frame-gold)" stopOpacity="0.92" />
                    <stop offset="50%" stopColor="var(--frame-gold)" stopOpacity="1" />
                    <stop offset="100%" stopColor="var(--frame-gold)" stopOpacity="0.82" />
                  </linearGradient>
                </defs>
              )}
              {renderAvatarFrame(resolvedFrame, size, goldGradId)}
            </svg>
          )}
        </div>
      ) : (
        <svg
          viewBox="0 0 64 64"
          className="w-full h-full rounded-[inherit] block overflow-hidden shadow-xs"
          role="img"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={avatar.bg} />
              <stop offset="100%" stopColor={avatar.bgSecondary} />
            </linearGradient>
            {resolvedFrame === 'obsidian-halo' && (
              <linearGradient id={goldGradId} x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="var(--frame-gold)" stopOpacity="0.92" />
                <stop offset="50%" stopColor="var(--frame-gold)" stopOpacity="1" />
                <stop offset="100%" stopColor="var(--frame-gold)" stopOpacity="0.82" />
              </linearGradient>
            )}
          </defs>
          <rect width="64" height="64" fill={`url(#${gradId})`} />
          {isFramed ? (
            <g transform={`translate(32 32) scale(${motifScale}) translate(-32 -32)`}>
              {renderAvatarMotif(avatar)}
            </g>
          ) : (
            renderAvatarMotif(avatar)
          )}
          {renderAvatarFrame(resolvedFrame, size, goldGradId)}
        </svg>
      )}

      {typeof level === 'number' && (
        <span className="absolute -bottom-1 -right-1 z-10 min-w-[18px] h-[18px] px-1 rounded-md bg-[var(--ink)] text-[var(--surface)] border border-[var(--surface)] font-mono-num text-[10px] font-bold grid place-items-center leading-none">
          {level}
        </span>
      )}
    </div>
  );
};

import { Difficulty, TopicId } from '../types/game';
import { DIFFICULTY_LABELS } from './math';
import { formatDurationShort, parseDateKey } from './progression';

/** Minimum answered questions required to share an open-ended Practice session. */
export const MIN_PRACTICE_SHARE_ATTEMPTS = 3;

export interface SharePayload {
  title: string;
  text: string;
}

export type ShareOutcome =
  | { status: 'shared'; method: 'native'; message: string }
  | { status: 'copied'; method: 'clipboard'; message: string }
  | { status: 'cancelled'; message: string }
  | { status: 'failed'; message: string };

const OPERATION_LABELS: Record<TopicId, string> = {
  addition: 'Addition',
  subtraction: 'Subtraction',
  multiplication: 'Multiplication',
  division: 'Division',
  percentages: 'Percentages',
};

function clampInt(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, Math.round(value)));
}

/**
 * Formats a YYYY-MM-DD local date key into a compact, readable date for shared
 * summaries (e.g. "Dec 18, 2026" or "18 Dec 2026"). Falls back to the raw key.
 */
export function formatShareDate(dateKey: string): string {
  const dt = parseDateKey(dateKey);
  if (!dt) return dateKey;
  return dt.toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

/**
 * Formats an elapsed or average solve time in seconds without exaggerated precision.
 */
export function formatShareTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0.0s';
  if (seconds < 60) return `${(Math.round(seconds * 10) / 10).toFixed(1)}s`;
  return formatDurationShort(seconds);
}

export interface DailyFiveShareInput {
  dateKey: string;
  score: number;
  total?: number;
  timeSec: number;
  isReplay?: boolean;
}

/**
 * Builds plain-text share content for a completed Daily 5 session.
 * Never includes private profile fields such as display name, XP, or history.
 */
export function buildDailyFiveSharePayload(input: DailyFiveShareInput): SharePayload {
  const total = Math.max(1, clampInt(input.total ?? 5, 1, 20));
  const score = clampInt(input.score, 0, total);
  const accuracy = Math.round((score / total) * 100);
  const isReplay = Boolean(input.isReplay);

  let closing: string;
  if (isReplay) {
    closing = 'Extra practice completed!';
  } else if (score === total) {
    closing = "Today's challenge completed — clean sweep!";
  } else if (score >= Math.ceil(total * 0.6)) {
    closing = "Today's challenge completed!";
  } else {
    closing = "Today's challenge completed — every session builds fluency!";
  }

  const lines = [
    isReplay ? 'CROSSCOUNT — DAILY 5 (REPLAY)' : 'CROSSCOUNT — DAILY 5',
    `Date: ${formatShareDate(input.dateKey)}`,
    `Score: ${score}/${total}`,
    `Accuracy: ${accuracy}%`,
    `Time: ${formatShareTime(input.timeSec)}`,
    closing,
  ];

  return {
    title: isReplay ? 'CrossCount — Daily 5 Replay' : 'CrossCount — Daily 5',
    text: lines.join('\n'),
  };
}

export interface PracticeShareInput {
  dateKey: string;
  operation: TopicId;
  difficulty: Difficulty;
  correct: number;
  attempted: number;
  avgTimeSec: number | null;
  passed?: boolean;
}

/**
 * Builds plain-text share content for a completed Practice session.
 * Includes only operation, difficulty, score, accuracy, average pace (when
 * available), date, and a grounded closing line.
 */
export function buildPracticeSharePayload(input: PracticeShareInput): SharePayload {
  const attempted = Math.max(1, clampInt(input.attempted, 1, 10_000));
  const correct = clampInt(input.correct, 0, attempted);
  const accuracy = Math.round((correct / attempted) * 100);
  const opLabel = OPERATION_LABELS[input.operation] ?? 'Mental Maths';
  const diffLabel = DIFFICULTY_LABELS[input.difficulty] ?? 'Easy';

  const lines = [
    'CROSSCOUNT — PRACTICE',
    `Date: ${formatShareDate(input.dateKey)}`,
    `Operation: ${opLabel}`,
    `Difficulty: ${diffLabel}`,
    `Correct: ${correct}/${attempted}`,
    `Accuracy: ${accuracy}%`,
  ];

  if (
    typeof input.avgTimeSec === 'number' &&
    Number.isFinite(input.avgTimeSec) &&
    input.avgTimeSec > 0
  ) {
    lines.push(`Avg Time: ${formatShareTime(input.avgTimeSec)}`);
  }

  if (input.passed === false) {
    lines.push('Practice set finished — keep building fluency!');
  } else if (accuracy >= 90) {
    lines.push('Practice completed — strong accuracy!');
  } else {
    lines.push('Practice completed!');
  }

  return {
    title: `CrossCount — ${opLabel} Practice`,
    text: lines.join('\n'),
  };
}

export interface RaceShareInput {
  dateKey: string;
  operation: TopicId;
  difficulty: Difficulty;
  score: number;
  attempted: number;
  avgTimeSec: number | null;
  isNewRecord?: boolean;
  durationSec?: number;
}

/**
 * Builds plain-text share content for a completed Race sprint.
 * Only mentions a personal best when `isNewRecord` is verified and score > 0.
 */
export function buildRaceSharePayload(input: RaceShareInput): SharePayload {
  const attempted = Math.max(1, clampInt(input.attempted, 1, 10_000));
  const score = clampInt(input.score, 0, attempted);
  const accuracy = Math.round((score / attempted) * 100);
  const durationSec = clampInt(input.durationSec ?? 60, 1, 3600);
  const opLabel = OPERATION_LABELS[input.operation] ?? 'Mental Maths';
  const diffLabel = DIFFICULTY_LABELS[input.difficulty] ?? 'Easy';

  const lines = [
    'CROSSCOUNT — RACE',
    `Date: ${formatShareDate(input.dateKey)}`,
    `Operation: ${opLabel}`,
    `Difficulty: ${diffLabel}`,
    `Score: ${score} (${durationSec}s)`,
    `Correct: ${score}/${attempted}`,
    `Accuracy: ${accuracy}%`,
  ];

  if (
    typeof input.avgTimeSec === 'number' &&
    Number.isFinite(input.avgTimeSec) &&
    input.avgTimeSec > 0
  ) {
    lines.push(`Avg Time: ${formatShareTime(input.avgTimeSec)}`);
  }

  if (input.isNewRecord && score > 0) {
    lines.push('New personal best!');
  } else if (score > 0) {
    lines.push(`${durationSec}-second sprint completed!`);
  } else {
    lines.push(`${durationSec}-second sprint finished — ready for the next round!`);
  }

  return {
    title: `CrossCount — ${opLabel} Race`,
    text: lines.join('\n'),
  };
}

function isAbortError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  return (err as { name?: unknown }).name === 'AbortError';
}

/**
 * Detects whether the Web Share API is available and accepts a text share payload.
 */
export function canUseWebShare(payload?: SharePayload): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return false;
  }
  if (payload && typeof navigator.canShare === 'function') {
    try {
      return navigator.canShare({ title: payload.title, text: payload.text });
    } catch {
      return false;
    }
  }
  return true;
}

/**
 * Copies plain text to the clipboard using the async Clipboard API, with a
 * guarded textarea fallback for browsers/WebViews where clipboard.writeText is
 * unavailable or blocked. Never throws.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (
    typeof navigator !== 'undefined' &&
    navigator.clipboard &&
    typeof navigator.clipboard.writeText === 'function'
  ) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea copy when available
    }
  }

  if (typeof document === 'undefined' || !document.body) {
    return false;
  }

  const prevActive =
    document.activeElement instanceof HTMLElement ? document.activeElement : null;
  let textarea: HTMLTextAreaElement | null = null;

  try {
    textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.setAttribute('aria-hidden', 'true');
    textarea.style.position = 'fixed';
    textarea.style.top = '0';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.focus({ preventScroll: true });
    textarea.select();
    textarea.setSelectionRange(0, text.length);
    return document.execCommand('copy') === true;
  } catch {
    return false;
  } finally {
    if (textarea && textarea.parentNode) {
      textarea.parentNode.removeChild(textarea);
    }
    if (prevActive && typeof prevActive.focus === 'function') {
      try {
        prevActive.focus({ preventScroll: true });
      } catch {
        // Ignore focus restore errors
      }
    }
  }
}

/**
 * Shares a formatted result via the Web Share API when available, keeping the
 * call synchronous inside the invoking user gesture (no preceding await).
 * Falls back to clipboard copy when native sharing is unavailable or fails for
 * a non-cancellation reason. Never throws.
 */
export async function shareResult(payload: SharePayload): Promise<ShareOutcome> {
  if (canUseWebShare(payload)) {
    try {
      await navigator.share({ title: payload.title, text: payload.text });
      return {
        status: 'shared',
        method: 'native',
        message: 'Result shared!',
      };
    } catch (err) {
      if (isAbortError(err)) {
        return {
          status: 'cancelled',
          message: 'Share cancelled.',
        };
      }
      const copied = await copyTextToClipboard(payload.text);
      if (copied) {
        return {
          status: 'copied',
          method: 'clipboard',
          message: 'Share unavailable — copied to clipboard instead.',
        };
      }
      return {
        status: 'failed',
        message: 'Could not share or copy right now. Please try again.',
      };
    }
  }

  const copied = await copyTextToClipboard(payload.text);
  if (copied) {
    return {
      status: 'copied',
      method: 'clipboard',
      message: 'Result copied to clipboard!',
    };
  }
  return {
    status: 'failed',
    message: 'Could not copy to clipboard. Check browser permissions and try again.',
  };
}

/**
 * Explicitly copies a formatted result to the clipboard without invoking the
 * native share sheet. Never throws.
 */
export async function copyResult(payload: SharePayload): Promise<ShareOutcome> {
  const copied = await copyTextToClipboard(payload.text);
  if (copied) {
    return {
      status: 'copied',
      method: 'clipboard',
      message: 'Result copied to clipboard!',
    };
  }
  return {
    status: 'failed',
    message: 'Could not copy to clipboard. Check browser permissions and try again.',
  };
}

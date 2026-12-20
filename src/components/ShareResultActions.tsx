import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, Copy, Share2 } from 'lucide-react';
import {
  ShareOutcome,
  SharePayload,
  canUseWebShare,
  copyResult,
  shareResult,
} from '../utils/share';
import { sound } from '../utils/sound';

interface ShareResultActionsProps {
  payload: SharePayload;
  /** Optional key that clears stale feedback when a new result is displayed. */
  resetKey?: string;
  /** Layout variant matching the host summary container. */
  layout?: 'full' | 'inline';
  /** Test id prefix for targeting Share / Copy controls cleanly. */
  testIdPrefix?: string;
  /** Alignment for the status feedback message. */
  feedbackAlign?: 'center' | 'left';
}

const FEEDBACK_RESET_MS = 4000;

export const ShareResultActions: React.FC<ShareResultActionsProps> = ({
  payload,
  resetKey,
  layout = 'full',
  testIdPrefix = 'result',
  feedbackAlign = 'center',
}) => {
  const [outcome, setOutcome] = useState<ShareOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const mountedRef = useRef(true);

  const nativeShareSupported = canUseWebShare(payload);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    setOutcome(null);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, [resetKey, payload.text]);

  const showOutcome = (next: ShareOutcome) => {
    if (!mountedRef.current) return;
    setOutcome(next);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      if (mountedRef.current) {
        setOutcome(null);
      }
    }, FEEDBACK_RESET_MS);
  };

  const handlePrimaryShare = () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    sound.play('tap');
    // Invoke shareResult synchronously inside the click handler to preserve user activation.
    void shareResult(payload).then((res) => {
      busyRef.current = false;
      if (mountedRef.current) setBusy(false);
      showOutcome(res);
    });
  };

  const handleCopyOnly = () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    sound.play('tap');
    void copyResult(payload).then((res) => {
      busyRef.current = false;
      if (mountedRef.current) setBusy(false);
      showOutcome(res);
    });
  };

  const isSuccess = outcome?.status === 'shared' || outcome?.status === 'copied';
  const isError = outcome?.status === 'failed';
  const copiedJustNow = outcome?.status === 'copied';
  const sharedJustNow = outcome?.status === 'shared';

  const wrapperClass = layout === 'full' ? 'w-full space-y-1.5' : 'space-y-1.5';
  const rowClass =
    layout === 'full'
      ? 'w-full flex items-center gap-2'
      : 'flex items-center gap-2 w-full sm:w-auto';

  const primaryBtnClass =
    layout === 'full'
      ? 'flex-1 min-w-0 min-h-[44px] px-4 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)] text-sm font-semibold hover:bg-[var(--surface-alt)] inline-flex items-center justify-center gap-2 whitespace-nowrap active:scale-[0.98] transition-transform disabled:opacity-60'
      : 'flex-1 sm:flex-initial min-w-0 min-h-[44px] px-4 rounded-xl border border-[var(--line-strong)] bg-[var(--surface)] text-[var(--ink)] text-sm font-semibold hover:bg-[var(--surface-alt)] inline-flex items-center justify-center gap-2 whitespace-nowrap active:scale-[0.98] transition-transform disabled:opacity-60';

  const copyBtnClass =
    'shrink-0 min-h-[44px] px-3.5 rounded-xl border border-[var(--line)] bg-[var(--surface-alt)] text-[var(--ink)] text-sm font-semibold hover:border-[var(--line-strong)] inline-flex items-center justify-center gap-1.5 whitespace-nowrap active:scale-[0.98] transition-transform disabled:opacity-60';

  return (
    <div className={wrapperClass}>
      <div className={rowClass}>
        <button
          type="button"
          data-testid={`${testIdPrefix}-share-btn`}
          disabled={busy}
          onClick={handlePrimaryShare}
          className={primaryBtnClass}
        >
          {nativeShareSupported ? (
            sharedJustNow ? (
              <>
                <Check className="w-4 h-4 shrink-0 text-[var(--ok)]" aria-hidden="true" />
                <span>Shared</span>
              </>
            ) : (
              <>
                <Share2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Share Result</span>
              </>
            )
          ) : copiedJustNow ? (
            <>
              <Check className="w-4 h-4 shrink-0 text-[var(--ok)]" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Copy Result</span>
            </>
          )}
        </button>

        {nativeShareSupported && (
          <button
            type="button"
            data-testid={`${testIdPrefix}-copy-btn`}
            disabled={busy}
            onClick={handleCopyOnly}
            aria-label="Copy result text"
            className={copyBtnClass}
          >
            {copiedJustNow ? (
              <>
                <Check className="w-4 h-4 shrink-0 text-[var(--ok)]" aria-hidden="true" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Copy</span>
              </>
            )}
          </button>
        )}
      </div>

      {outcome && (
        <p
          role="status"
          aria-live="polite"
          data-testid={`${testIdPrefix}-share-feedback`}
          data-status={outcome.status}
          className={`text-xs font-medium leading-snug inline-flex items-start gap-1.5 w-full ${
            feedbackAlign === 'center' ? 'justify-center text-center' : 'justify-start text-left'
          } ${
            isSuccess
              ? 'text-[var(--ok)]'
              : isError
              ? 'text-[var(--bad)]'
              : 'text-[var(--mute)]'
          }`}
        >
          {isSuccess && <Check className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />}
          {isError && <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />}
          <span>{outcome.message}</span>
        </p>
      )}
    </div>
  );
};

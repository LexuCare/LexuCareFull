import { useCallback, useEffect, useRef, useState } from "react";
import {
  SILENCE_NUDGE_COPY,
  SILENCE_NUDGE_DELAY_MS,
  SILENCE_SPOKEN_DELAY_MS,
  type SilenceNudgeCopy,
} from "@/lib/silence-nudge";

interface UseSilenceNudgeOptions {
  language: string;
  /** Visual nudge delay (ms). Default 12s. */
  visualDelayMs?: number;
  /** Spoken nudge delay (ms). Default 26s. Set 0 to disable. */
  spokenDelayMs?: number;
  /**
   * Fired once per arm cycle after spoken delay.
   * Client should call response.create with buildSpokenSilenceInstructions().
   */
  onSpokenNudge?: () => void;
}

interface UseSilenceNudgeResult {
  showNudge: boolean;
  copy: SilenceNudgeCopy;
  /** Start (or restart) visual + spoken patience timers for one question cycle. */
  arm: () => void;
  /** Cancel timers and hide visual nudge. */
  dismiss: () => void;
}

/**
 * Two-tier patient silence patience (SOTA):
 * 1) ~12s — visual-only “still listening” (no TTS)
 * 2) ~26s — optional client-orchestrated spoken reassurance (one line, no script advance)
 */
export function useSilenceNudge(options: UseSilenceNudgeOptions): UseSilenceNudgeResult {
  const visualDelayMs = options.visualDelayMs ?? SILENCE_NUDGE_DELAY_MS;
  const spokenDelayMs =
    options.spokenDelayMs === undefined ? SILENCE_SPOKEN_DELAY_MS : options.spokenDelayMs;
  const onSpokenNudge = options.onSpokenNudge;

  const [showNudge, setShowNudge] = useState(false);
  const visualTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const spokenTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const epochRef = useRef(0);
  const spokenFiredRef = useRef(false);
  const onSpokenNudgeRef = useRef(onSpokenNudge);
  onSpokenNudgeRef.current = onSpokenNudge;

  const clearVisualTimer = useCallback(() => {
    if (visualTimerRef.current) {
      clearTimeout(visualTimerRef.current);
      visualTimerRef.current = null;
    }
  }, []);

  const clearSpokenTimer = useCallback(() => {
    if (spokenTimerRef.current) {
      clearTimeout(spokenTimerRef.current);
      spokenTimerRef.current = null;
    }
  }, []);

  const clearAllTimers = useCallback(() => {
    clearVisualTimer();
    clearSpokenTimer();
  }, [clearSpokenTimer, clearVisualTimer]);

  const dismiss = useCallback(() => {
    epochRef.current = 0;
    spokenFiredRef.current = false;
    clearAllTimers();
    setShowNudge(false);
  }, [clearAllTimers]);

  const arm = useCallback(() => {
    clearAllTimers();
    setShowNudge(false);
    spokenFiredRef.current = false;

    const epoch = Date.now();
    epochRef.current = epoch;

    visualTimerRef.current = setTimeout(() => {
      if (epochRef.current !== epoch) return;
      setShowNudge(true);
    }, visualDelayMs);

    if (spokenDelayMs > 0 && onSpokenNudgeRef.current) {
      spokenTimerRef.current = setTimeout(() => {
        if (epochRef.current !== epoch) return;
        if (spokenFiredRef.current) return;
        spokenFiredRef.current = true;
        onSpokenNudgeRef.current?.();
      }, spokenDelayMs);
    }
  }, [clearAllTimers, spokenDelayMs, visualDelayMs]);

  useEffect(() => () => clearAllTimers(), [clearAllTimers]);

  const copy = SILENCE_NUDGE_COPY[options.language] || SILENCE_NUDGE_COPY.en;

  return { showNudge, copy, arm, dismiss };
}

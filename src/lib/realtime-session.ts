import { supabase } from "@/integrations/supabase/client";
import {
  consumePrefetchedToken,
  peekPrefetchedToken,
  storePrefetchedToken,
  type RealtimeTokenResult,
} from "@/lib/realtime-prefetch-cache";

export type { RealtimeTokenResult };
export {
  storePrefetchedToken,
  parseTokenResponse,
  LEXUCARE_PREFETCH_MESSAGE,
} from "@/lib/realtime-prefetch-cache";

export interface RealtimeTokenRequest {
  clinicId?: string | null;
  language: string;
  mode: "embed" | "sales";
  sessionId: string;
}

let inflightPrefetch: Promise<RealtimeTokenResult | null> | null = null;

export async function fetchRealtimeToken(req: RealtimeTokenRequest): Promise<RealtimeTokenResult> {
  const { data, error } = await supabase.functions.invoke("get-realtime-token", {
    body: {
      clinicId: req.clinicId ?? null,
      language: req.language,
      mode: req.mode,
      sessionId: req.sessionId,
    },
  });
  if (error) throw new Error(`Token: ${error.message}`);
  if (data?.error) throw new Error(String(data.error));
  const value = data?.client_secret?.value ?? data?.value;
  if (!value) throw new Error("No ephemeral key returned");
  return {
    value,
    expires_at: data?.expires_at ?? data?.client_secret?.expires_at,
    session_id: data?.session_id ?? req.sessionId,
    fetchedAt: Date.now(),
  };
}

/** Warm token + edge clinic cache before WebRTC connect. Safe to call multiple times. */
export async function prefetchRealtimeToken(req: RealtimeTokenRequest): Promise<void> {
  if (peekPrefetchedToken(req.sessionId)) return;

  if (!inflightPrefetch) {
    inflightPrefetch = fetchRealtimeToken(req)
      .then((token) => {
        storePrefetchedToken(
          {
            value: token.value,
            expires_at: token.expires_at,
            session_id: token.session_id,
          },
          req.sessionId,
        );
        return token;
      })
      .catch(() => null)
      .finally(() => {
        inflightPrefetch = null;
      });
  }
  await inflightPrefetch;
}

export async function resolveRealtimeToken(req: RealtimeTokenRequest): Promise<RealtimeTokenResult> {
  const cached = consumePrefetchedToken(req.sessionId);
  if (cached) return cached;
  if (inflightPrefetch) {
    const pending = await inflightPrefetch;
    if (pending && pending.session_id === req.sessionId) {
      return pending;
    }
  }
  return fetchRealtimeToken(req);
}

/** Acquire mic or silent fallback track for WebRTC. */
export async function acquireMicForPc(
  pc: RTCPeerConnection,
): Promise<{ stream: MediaStream | null; hasMic: boolean }> {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
        channelCount: 1,
        sampleRate: 24000,
      },
    });
    stream.getAudioTracks().forEach((t) => pc.addTrack(t, stream));
    return { stream, hasMic: true };
  } catch {
    const ctx = new AudioContext();
    const dest = ctx.createMediaStreamDestination();
    dest.stream.getAudioTracks().forEach((t) => pc.addTrack(t, dest.stream));
    return { stream: null, hasMic: false };
  }
}

export function waitForIceGathering(pc: RTCPeerConnection, maxMs = 1500): Promise<void> {
  if (pc.iceGatheringState === "complete") return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => resolve();
    pc.onicegatheringstatechange = () => {
      if (pc.iceGatheringState === "complete") done();
    };
    setTimeout(done, maxMs);
  });
}

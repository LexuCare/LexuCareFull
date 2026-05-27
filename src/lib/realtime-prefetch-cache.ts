export interface RealtimeTokenResult {
  value: string;
  expires_at?: number;
  session_id: string;
  fetchedAt: number;
}

const PREFETCH_MAX_AGE_MS = 45_000;

let prefetched: RealtimeTokenResult | null = null;

export const parseTokenResponse = (
  data: Record<string, unknown> | null | undefined,
  sessionId: string,
): RealtimeTokenResult | null => {
  if (!data || data.error) return null;
  const value = (data.client_secret as { value?: string } | undefined)?.value ??
    (data.value as string | undefined);
  if (!value) return null;
  return {
    value,
    expires_at: (data.expires_at as number | undefined) ??
      (data.client_secret as { expires_at?: number } | undefined)?.expires_at,
    session_id: (data.session_id as string | undefined) ?? sessionId,
    fetchedAt: Date.now(),
  };
};

export const storePrefetchedToken = (
  data: Record<string, unknown> | null | undefined,
  sessionId: string,
): void => {
  const parsed = parseTokenResponse(data, sessionId);
  if (parsed) prefetched = parsed;
};

export const consumePrefetchedToken = (sessionId: string): RealtimeTokenResult | null => {
  if (!prefetched || prefetched.session_id !== sessionId) return null;
  if (Date.now() - prefetched.fetchedAt > PREFETCH_MAX_AGE_MS) {
    prefetched = null;
    return null;
  }
  const token = prefetched;
  prefetched = null;
  return token;
};

export const peekPrefetchedToken = (sessionId: string): RealtimeTokenResult | null => {
  if (!prefetched || prefetched.session_id !== sessionId) return null;
  if (Date.now() - prefetched.fetchedAt > PREFETCH_MAX_AGE_MS) {
    prefetched = null;
    return null;
  }
  return prefetched;
};

export const clearPrefetchedToken = (): void => {
  prefetched = null;
};

export const LEXUCARE_PREFETCH_MESSAGE = "lexucare:prefetch-token" as const;

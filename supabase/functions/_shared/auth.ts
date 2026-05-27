// API key authentication + rate limiting for the MCP server and the public API.
// Keys are stored as SHA-256 hashes in clinic_api_keys; we hash the incoming
// secret and compare. The plaintext is never persisted server-side.

import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";

export const createServiceClient = (): SupabaseClient => {
  const url = Deno.env.get("SUPABASE_URL");
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) throw new Error("Supabase env not configured");
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
};

const enc = new TextEncoder();

export const sha256Hex = async (input: string): Promise<string> => {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(input));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};

export interface AuthResult {
  clinicId: string;
  apiKeyId: string;
  scopes: string[];
}

export const extractApiKey = (req: Request): string | null => {
  const auth = req.headers.get("authorization");
  if (auth) {
    const m = auth.match(/^Bearer\s+(.+)$/i);
    if (m) return m[1].trim();
  }
  const explicit = req.headers.get("x-lexucare-api-key");
  if (explicit) return explicit.trim();
  return null;
};

export const authenticateApiKey = async (
  req: Request,
  supabase: SupabaseClient,
): Promise<AuthResult | null> => {
  const key = extractApiKey(req);
  if (!key) return null;
  const hash = await sha256Hex(key);

  const { data, error } = await supabase
    .from("clinic_api_keys")
    .select("id, clinic_id, scopes, revoked_at, expires_at")
    .eq("key_hash", hash)
    .maybeSingle();

  if (error || !data) return null;
  if (data.revoked_at) return null;
  if (data.expires_at && new Date(data.expires_at).getTime() < Date.now()) return null;

  // Best-effort last-used timestamp (don't block on failure).
  void supabase
    .from("clinic_api_keys")
    .update({ last_used_at: new Date().toISOString() })
    .eq("id", data.id)
    .then(() => undefined, () => undefined);

  return {
    clinicId: data.clinic_id,
    apiKeyId: data.id,
    scopes: Array.isArray(data.scopes) ? data.scopes : [],
  };
};

export interface RateLimitVerdict {
  allowed: boolean;
  remaining: number;
  retryAfter: number; // seconds
}

// Sliding-window rate limiter backed by the rate_limits table.
// Default: 60 requests per 60 seconds per (scope, identifier).
export const checkRateLimit = async (
  supabase: SupabaseClient,
  scope: string,
  identifier: string,
  options: { limit?: number; windowSeconds?: number } = {},
): Promise<RateLimitVerdict> => {
  const limit = options.limit ?? 60;
  const windowSeconds = options.windowSeconds ?? 60;
  const now = Date.now();
  const windowStart = new Date(now - windowSeconds * 1000).toISOString();

  // Insert this hit then count recent hits.
  const { error: insertErr } = await supabase
    .from("rate_limits")
    .insert({ scope, identifier });
  if (insertErr) {
    // Fail-open on infra error — better to serve a few extra requests than to
    // 500 the whole API if the rate_limits table is unavailable.
    return { allowed: true, remaining: limit - 1, retryAfter: 0 };
  }

  const { count } = await supabase
    .from("rate_limits")
    .select("id", { count: "exact", head: true })
    .eq("scope", scope)
    .eq("identifier", identifier)
    .gte("created_at", windowStart);

  const used = count ?? 1;
  const remaining = Math.max(0, limit - used);
  return {
    allowed: used <= limit,
    remaining,
    retryAfter: used > limit ? windowSeconds : 0,
  };
};

export const recordAudit = async (
  supabase: SupabaseClient,
  payload: {
    actor: string;
    action: string;
    target?: string | null;
    clinic_id?: string | null;
    trace_id: string;
    metadata?: Record<string, unknown>;
  },
): Promise<void> => {
  const { error } = await supabase.from("audit_events").insert({
    actor: payload.actor,
    action: payload.action,
    target: payload.target ?? null,
    clinic_id: payload.clinic_id ?? null,
    trace_id: payload.trace_id,
    metadata: payload.metadata ?? {},
  });
  if (error) {
    console.error(
      JSON.stringify({
        level: "error",
        msg: "audit_insert_failed",
        action: payload.action,
        err: error.message,
      }),
    );
  }
};

// HMAC-SHA256 signing for outbound webhook bodies.
export const hmacSha256Hex = async (
  secret: string,
  body: string,
): Promise<string> => {
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(body));
  return Array.from(new Uint8Array(sig))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
};

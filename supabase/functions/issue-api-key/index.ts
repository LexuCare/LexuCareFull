// supabase/functions/issue-api-key/index.ts
//
// Mints a new clinic API key for the authenticated clinic owner. The plaintext
// key is returned ONCE in the response; only the SHA-256 hash is persisted.
//
// Body:
//   { name?: string, scopes?: string[], expires_at?: string }
//
// Auth: requires a Supabase user JWT (Authorization: Bearer <user-token>).
// The endpoint resolves the clinic via clinics.user_id = auth.uid().

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders, jsonResponse, handleOptions } from "../_shared/cors.ts";
import { loggerFor } from "../_shared/logger.ts";
import { sha256Hex, recordAudit, createServiceClient } from "../_shared/auth.ts";

const DEFAULT_SCOPES = ["mcp", "booking.write", "booking.read"];
const VALID_SCOPES = new Set([
  "mcp",
  "booking.write",
  "booking.read",
  "transcripts.read",
  "webhooks.manage",
]);

// Generate a 32-byte random key, base64url-encoded, prefixed for visual ID.
const newKey = (): { key: string; prefix: string } => {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  const b64 = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  const key = `lxc_live_${b64}`;
  return { key, prefix: key.slice(0, 16) };
};

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const log = loggerFor("issue-api-key", req);

  // Authenticate the calling user via the JWT in the Authorization header.
  const authHeader = req.headers.get("authorization") ?? "";
  const userClient = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_ANON_KEY")!,
    { global: { headers: { Authorization: authHeader } } },
  );
  const { data: userResp, error: userErr } = await userClient.auth.getUser();
  if (userErr || !userResp.user) {
    return jsonResponse({ error: "Unauthorised" }, 401);
  }
  const userId = userResp.user.id;

  // Resolve clinic via service role (RLS bypass) to be robust to RLS quirks.
  const supabase = createServiceClient();
  const { data: clinic, error: clinicErr } = await supabase
    .from("clinics")
    .select("id, clinic_name")
    .eq("user_id", userId)
    .maybeSingle();
  if (clinicErr || !clinic) {
    return jsonResponse({ error: "Clinic record not found for this user" }, 404);
  }

  let body: { name?: string; scopes?: string[]; expires_at?: string } = {};
  try {
    body = await req.json();
  } catch { /* allow empty body */ }

  const scopes = Array.isArray(body.scopes) && body.scopes.length > 0
    ? body.scopes.filter((s) => VALID_SCOPES.has(s))
    : DEFAULT_SCOPES;
  if (scopes.length === 0) {
    return jsonResponse({ error: "scopes contained no valid values" }, 400);
  }
  const name = (body.name ?? "default").toString().slice(0, 80);
  const expiresAt = body.expires_at ? new Date(body.expires_at) : null;
  if (expiresAt && isNaN(expiresAt.getTime())) {
    return jsonResponse({ error: "expires_at is not a valid timestamp" }, 400);
  }

  const { key, prefix } = newKey();
  const key_hash = await sha256Hex(key);

  const { data: inserted, error: insertErr } = await supabase
    .from("clinic_api_keys")
    .insert({
      clinic_id: clinic.id,
      name,
      key_hash,
      prefix,
      scopes,
      expires_at: expiresAt?.toISOString() ?? null,
      created_by: userId,
    })
    .select("id, prefix, scopes, expires_at, created_at")
    .single();
  if (insertErr || !inserted) {
    log.error("insert_failed", { err: insertErr?.message });
    return jsonResponse({ error: insertErr?.message ?? "Insert failed" }, 500);
  }

  await recordAudit(supabase, {
    actor: `user:${userId}`,
    action: "api_key.created",
    target: inserted.id,
    clinic_id: clinic.id,
    trace_id: log.ctx.trace_id,
    metadata: { name, scopes },
  });

  // Return the plaintext key ONCE. It is never retrievable again.
  return jsonResponse(
    {
      ok: true,
      id: inserted.id,
      key,
      prefix,
      scopes: inserted.scopes,
      expires_at: inserted.expires_at,
      clinic_id: clinic.id,
      clinic_name: clinic.clinic_name,
      warning: "Store this key securely. It will NOT be shown again.",
    },
    201,
  );
});

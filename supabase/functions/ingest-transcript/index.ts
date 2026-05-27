// supabase/functions/ingest-transcript/index.ts
//
// Appends one or more transcript entries for a Realtime session. Called by
// the embedded avatar after each finalized utterance / assistant turn so that:
//   * The full conversation persists even if the patient reloads the page.
//   * Doctors can later review the verbatim transcript.
//   * The audit log has a complete record per session_id.
//
// Body:
//   {
//     session_id: string,
//     clinic_id?: string,
//     entries: Array<{
//        role: "user" | "assistant" | "system" | "tool",
//        content: string,
//        language?: string,
//        ts?: string         -- ISO; defaults to server time
//     }>
//   }

import { corsHeaders, jsonResponse, handleOptions } from "../_shared/cors.ts";
import { loggerFor } from "../_shared/logger.ts";
import { createServiceClient } from "../_shared/auth.ts";

const VALID_ROLES = new Set(["user", "assistant", "system", "tool"]);
const MAX_ENTRIES = 50;
const MAX_CONTENT_CHARS = 4000;

interface Entry {
  role: string;
  content: string;
  language?: string;
  ts?: string;
}

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const log = loggerFor("ingest-transcript", req);

  let body: { session_id?: string; clinic_id?: string; entries?: Entry[] };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  const sessionId = body.session_id?.trim();
  if (!sessionId) return jsonResponse({ error: "session_id required" }, 400);
  const entries = Array.isArray(body.entries) ? body.entries : [];
  if (entries.length === 0) return jsonResponse({ ok: true, inserted: 0 });
  if (entries.length > MAX_ENTRIES) {
    return jsonResponse({ error: `Too many entries (max ${MAX_ENTRIES})` }, 400);
  }

  const rows = entries
    .filter((e) => VALID_ROLES.has(e.role) && typeof e.content === "string" && e.content.trim().length > 0)
    .map((e) => ({
      session_id: sessionId,
      clinic_id: body.clinic_id ?? null,
      role: e.role,
      content: e.content.slice(0, MAX_CONTENT_CHARS),
      language: e.language ?? null,
      ts: e.ts ?? new Date().toISOString(),
    }));

  if (rows.length === 0) return jsonResponse({ ok: true, inserted: 0 });

  const supabase = createServiceClient();
  const { error } = await supabase.from("session_transcripts").insert(rows);
  if (error) {
    log.error("insert_failed", { err: error.message });
    return jsonResponse({ error: error.message }, 500);
  }

  log.info("inserted", { session_id: sessionId, count: rows.length });
  return jsonResponse({ ok: true, inserted: rows.length });
});

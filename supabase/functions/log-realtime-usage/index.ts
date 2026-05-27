// supabase/functions/log-realtime-usage/index.ts
//
// Records REAL per-session Realtime token usage into audit_events so the clinic
// dashboard can show cost-per-booking. The client accumulates usage from the
// Realtime API's `response.done` events (ground truth — never estimated counts)
// and POSTs the totals once at session end.
//
// Body:
//   {
//     session_id: string,
//     clinic_id?: string,
//     model?: string,
//     turns?: number,
//     duration_ms?: number,
//     usage: {
//       input_text_tokens?, input_audio_tokens?, input_cached_tokens?,
//       output_text_tokens?, output_audio_tokens?,
//       input_tokens?, output_tokens?, total_tokens?
//     }
//   }
//
// Cost is an ESTIMATE derived from the real token counts × published rates
// (overridable via env). Token counts are the source of truth; cost is labelled
// estimated so nothing is ever fabricated.

import { jsonResponse, handleOptions } from "../_shared/cors.ts";
import { loggerFor } from "../_shared/logger.ts";
import { createServiceClient } from "../_shared/auth.ts";

// USD per 1,000,000 tokens (gpt-realtime GA defaults; override via env if rates change).
const RATE = {
  audioIn: Number(Deno.env.get("RATE_AUDIO_IN_PER_M") ?? "32"),
  audioOut: Number(Deno.env.get("RATE_AUDIO_OUT_PER_M") ?? "64"),
  textIn: Number(Deno.env.get("RATE_TEXT_IN_PER_M") ?? "4"),
  textOut: Number(Deno.env.get("RATE_TEXT_OUT_PER_M") ?? "16"),
  cachedIn: Number(Deno.env.get("RATE_CACHED_IN_PER_M") ?? "0.4"),
};

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const num = (v: unknown): number => {
  const n = typeof v === "number" ? v : Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
};

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;
  if (req.method !== "POST") return jsonResponse({ error: "Method not allowed" }, 405);

  const log = loggerFor("log-realtime-usage", req);

  let body: {
    session_id?: string;
    clinic_id?: string;
    model?: string;
    turns?: number;
    duration_ms?: number;
    usage?: Record<string, unknown>;
  };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: "Invalid JSON" }, 400);
  }

  const sessionId = body.session_id?.trim();
  if (!sessionId) return jsonResponse({ error: "session_id required" }, 400);

  const u = body.usage ?? {};
  const usage = {
    input_text_tokens: num(u.input_text_tokens),
    input_audio_tokens: num(u.input_audio_tokens),
    input_cached_tokens: num(u.input_cached_tokens),
    output_text_tokens: num(u.output_text_tokens),
    output_audio_tokens: num(u.output_audio_tokens),
    input_tokens: num(u.input_tokens),
    output_tokens: num(u.output_tokens),
    total_tokens: num(u.total_tokens),
  };

  // Drop empty payloads (no real usage to record).
  if (usage.total_tokens === 0 && usage.input_tokens === 0 && usage.output_tokens === 0) {
    return jsonResponse({ ok: true, recorded: false });
  }

  const estCostUsd =
    (usage.input_audio_tokens * RATE.audioIn +
      usage.output_audio_tokens * RATE.audioOut +
      usage.input_text_tokens * RATE.textIn +
      usage.output_text_tokens * RATE.textOut +
      usage.input_cached_tokens * RATE.cachedIn) /
    1_000_000;

  const clinicId = body.clinic_id && UUID_RE.test(body.clinic_id) ? body.clinic_id : null;

  const supabase = createServiceClient();
  const { error } = await supabase.from("audit_events").insert({
    actor: "realtime-avatar",
    action: "session_usage",
    target: sessionId,
    clinic_id: clinicId,
    trace_id: req.headers.get("x-trace-id"),
    metadata: {
      model: typeof body.model === "string" ? body.model.slice(0, 80) : null,
      turns: num(body.turns),
      duration_ms: num(body.duration_ms),
      usage,
      est_cost_usd: Math.round(estCostUsd * 1e6) / 1e6, // 6 dp; estimate from real tokens
      rate_per_million: RATE,
    },
  });

  if (error) {
    log.error("insert_failed", { err: error.message });
    return jsonResponse({ error: error.message }, 500);
  }

  log.info("usage_recorded", { session_id: sessionId, est_cost_usd: estCostUsd });
  return jsonResponse({ ok: true, recorded: true, est_cost_usd: estCostUsd });
});

// supabase/functions/dispatch-webhook/index.ts
//
// Two HTTP modes:
//   POST  { clinic_id, event, payload }
//       → enqueue: insert a row per active subscriber in webhook_deliveries.
//       → then immediately attempts ONE delivery for each new row so happy-path
//         delivery is near-instant. Failures stay queued for retry.
//   POST  { mode: "drain" }
//       → process all pending deliveries whose next_attempt_at <= now().
//       → call from pg_cron every minute (configure separately).
//
// Retry policy: up to 6 attempts at 30s, 2m, 10m, 1h, 6h, 24h. After that
// status becomes "dead".

import { corsHeaders, jsonResponse, handleOptions } from "../_shared/cors.ts";
import { loggerFor } from "../_shared/logger.ts";
import { createServiceClient, hmacSha256Hex } from "../_shared/auth.ts";

const ATTEMPT_DELAYS_MS = [
  30_000,        // 30s
  120_000,       // 2m
  600_000,       // 10m
  3_600_000,     // 1h
  21_600_000,    // 6h
  86_400_000,    // 24h
];

const DELIVERY_TIMEOUT_MS = 8_000;

interface EnqueueBody {
  clinic_id?: string;
  event?: string;
  payload?: unknown;
  mode?: "drain";
}

interface DeliveryRow {
  id: string;
  webhook_id: string;
  clinic_id: string;
  event: string;
  payload: unknown;
  attempts: number;
}

interface WebhookRow {
  id: string;
  url: string;
  secret: string;
  events: string[];
  is_active: boolean;
}

async function attemptDelivery(
  delivery: DeliveryRow,
  webhook: WebhookRow,
  supabase: ReturnType<typeof createServiceClient>,
): Promise<{ ok: boolean; status?: number; error?: string }> {
  const body = JSON.stringify({
    id: delivery.id,
    event: delivery.event,
    clinic_id: delivery.clinic_id,
    delivered_at: new Date().toISOString(),
    payload: delivery.payload,
  });
  const sig = await hmacSha256Hex(webhook.secret, body);

  const controller = new AbortController();
  const t = setTimeout(() => controller.abort(), DELIVERY_TIMEOUT_MS);
  try {
    const res = await fetch(webhook.url, {
      method: "POST",
      signal: controller.signal,
      headers: {
        "Content-Type": "application/json",
        "X-LexuCare-Event": delivery.event,
        "X-LexuCare-Delivery": delivery.id,
        "X-LexuCare-Signature": `sha256=${sig}`,
        "User-Agent": "LexuCare-Webhook/1.0",
      },
      body,
    });
    clearTimeout(t);
    if (res.ok) {
      await supabase
        .from("webhook_deliveries")
        .update({
          status: "succeeded",
          attempts: delivery.attempts + 1,
          last_status_code: res.status,
          last_error: null,
          delivered_at: new Date().toISOString(),
        })
        .eq("id", delivery.id);
      await supabase
        .from("clinic_webhooks")
        .update({ last_success_at: new Date().toISOString(), failure_count: 0 })
        .eq("id", webhook.id);
      return { ok: true, status: res.status };
    }
    const errText = (await res.text().catch(() => "")).slice(0, 500);
    await recordFailure(delivery, supabase, res.status, errText);
    return { ok: false, status: res.status, error: errText };
  } catch (e) {
    clearTimeout(t);
    const errText = e instanceof Error ? e.message : String(e);
    await recordFailure(delivery, supabase, null, errText);
    return { ok: false, error: errText };
  }
}

async function recordFailure(
  delivery: DeliveryRow,
  supabase: ReturnType<typeof createServiceClient>,
  statusCode: number | null,
  errText: string,
) {
  const nextAttempts = delivery.attempts + 1;
  const dead = nextAttempts >= ATTEMPT_DELAYS_MS.length;
  const nextDelay = dead
    ? 0
    : ATTEMPT_DELAYS_MS[Math.min(nextAttempts, ATTEMPT_DELAYS_MS.length - 1)];
  await supabase
    .from("webhook_deliveries")
    .update({
      status: dead ? "dead" : "pending",
      attempts: nextAttempts,
      last_status_code: statusCode,
      last_error: errText,
      next_attempt_at: new Date(Date.now() + nextDelay).toISOString(),
    })
    .eq("id", delivery.id);
  await supabase
    .from("clinic_webhooks")
    .update({ last_failure_at: new Date().toISOString() })
    .eq("id", delivery.webhook_id);
}

async function processDue(
  supabase: ReturnType<typeof createServiceClient>,
  limit = 50,
): Promise<{ processed: number; succeeded: number; failed: number }> {
  const { data, error } = await supabase
    .from("webhook_deliveries")
    .select("id, webhook_id, clinic_id, event, payload, attempts")
    .eq("status", "pending")
    .lte("next_attempt_at", new Date().toISOString())
    .order("next_attempt_at", { ascending: true })
    .limit(limit);
  if (error) throw new Error(error.message);

  let succeeded = 0;
  let failed = 0;

  for (const row of (data ?? []) as DeliveryRow[]) {
    const { data: hook } = await supabase
      .from("clinic_webhooks")
      .select("id, url, secret, events, is_active")
      .eq("id", row.webhook_id)
      .maybeSingle();
    if (!hook || !hook.is_active) {
      await supabase
        .from("webhook_deliveries")
        .update({ status: "dead", last_error: "Webhook inactive" })
        .eq("id", row.id);
      failed++;
      continue;
    }
    const r = await attemptDelivery(row, hook as WebhookRow, supabase);
    if (r.ok) succeeded++;
    else failed++;
  }

  return { processed: (data ?? []).length, succeeded, failed };
}

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const log = loggerFor("dispatch-webhook", req);

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  const supabase = createServiceClient();
  let body: EnqueueBody;
  try {
    body = (await req.json()) as EnqueueBody;
  } catch {
    return jsonResponse({ error: "Invalid JSON body" }, 400);
  }

  // Drain mode — process pending deliveries.
  if (body.mode === "drain") {
    try {
      const result = await processDue(supabase);
      log.info("drained", result);
      return jsonResponse({ ok: true, ...result });
    } catch (e) {
      log.error("drain_failed", { err: e instanceof Error ? e.message : String(e) });
      return jsonResponse({ error: e instanceof Error ? e.message : String(e) }, 500);
    }
  }

  // Enqueue mode.
  const clinicId = body.clinic_id?.trim();
  const event = body.event?.trim();
  if (!clinicId || !event) {
    return jsonResponse({ error: "clinic_id and event are required" }, 400);
  }

  const { data: hooks, error: hooksErr } = await supabase
    .from("clinic_webhooks")
    .select("id, url, secret, events, is_active")
    .eq("clinic_id", clinicId)
    .eq("is_active", true);
  if (hooksErr) {
    log.error("hooks_lookup_failed", { err: hooksErr.message });
    return jsonResponse({ error: hooksErr.message }, 500);
  }

  const matching = (hooks ?? []).filter((h) =>
    Array.isArray(h.events) && h.events.includes(event),
  );

  if (matching.length === 0) {
    log.info("no_subscribers", { event, clinic_id: clinicId });
    return jsonResponse({ enqueued: 0, delivered: 0, deferred: 0 });
  }

  const rows = matching.map((h) => ({
    webhook_id: h.id,
    clinic_id: clinicId,
    event,
    payload: body.payload ?? {},
    status: "pending",
    attempts: 0,
    next_attempt_at: new Date().toISOString(),
  }));

  const { data: inserted, error: insertErr } = await supabase
    .from("webhook_deliveries")
    .insert(rows)
    .select("id, webhook_id, clinic_id, event, payload, attempts");
  if (insertErr) {
    log.error("enqueue_failed", { err: insertErr.message });
    return jsonResponse({ error: insertErr.message }, 500);
  }

  // Best-effort immediate first attempt for each delivery.
  let delivered = 0;
  let deferred = 0;
  for (const row of (inserted ?? []) as DeliveryRow[]) {
    const hook = matching.find((h) => h.id === row.webhook_id);
    if (!hook) {
      deferred++;
      continue;
    }
    const r = await attemptDelivery(row, hook as WebhookRow, supabase);
    if (r.ok) delivered++;
    else deferred++;
  }

  log.info("enqueued", { event, clinic_id: clinicId, delivered, deferred });
  return jsonResponse({ enqueued: rows.length, delivered, deferred });
});

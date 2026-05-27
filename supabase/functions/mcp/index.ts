// supabase/functions/mcp/index.ts
//
// LexuCare MCP server — Streamable HTTP transport (JSON-RPC 2.0).
// Public URL:  https://<project>.supabase.co/functions/v1/mcp
//
// Compatible with:
//   - OpenAI Realtime (type: "mcp")
//   - ChatGPT custom connectors (MCP)
//   - Claude Desktop / Claude.ai connectors
//   - Cursor MCP, n8n MCP, etc.
//
// Auth: Authorization: Bearer <clinic_api_key>   (or x-lexucare-api-key)
//       Anonymous calls work for read-only discovery (search_clinics,
//       list_services, list_available_slots) — booking requires a key.
//
// Spec: implements the minimum JSON-RPC surface MCP clients require:
//   initialize, initialized (notification), ping, tools/list, tools/call,
//   resources/list, resources/read.

import { createClient, SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders, jsonResponse, handleOptions } from "../_shared/cors.ts";
import { loggerFor, Logger } from "../_shared/logger.ts";
import {
  authenticateApiKey,
  AuthResult,
  checkRateLimit,
  createServiceClient,
  recordAudit,
} from "../_shared/auth.ts";
import { executeBooking } from "../_shared/booking.ts";
import {
  AvailabilityWindow,
  generateSlotsForDoctor,
  parseSlotLabelToISO,
} from "../_shared/slots.ts";

const PROTOCOL_VERSION = "2025-06-18";
const SERVER_NAME = "lexucare-mcp";
const SERVER_VERSION = "1.0.0";

// ─── JSON-RPC types ─────────────────────────────────────────────────────────
interface JsonRpcRequest {
  jsonrpc: "2.0";
  id?: number | string | null;
  method: string;
  params?: Record<string, unknown>;
}
interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: number | string | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

const rpcResult = (id: JsonRpcRequest["id"], result: unknown): JsonRpcResponse => ({
  jsonrpc: "2.0",
  id: id ?? null,
  result,
});
const rpcError = (
  id: JsonRpcRequest["id"],
  code: number,
  message: string,
  data?: unknown,
): JsonRpcResponse => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message, data } });

// MCP standard error codes
const E_PARSE = -32700;
const E_INVALID_REQUEST = -32600;
const E_METHOD_NOT_FOUND = -32601;
const E_INVALID_PARAMS = -32602;
const E_INTERNAL = -32603;
const E_UNAUTHORIZED = -32001;
const E_RATE_LIMITED = -32002;

// ─── Tool definitions ──────────────────────────────────────────────────────
const TOOL_DEFS = [
  {
    name: "search_clinics",
    description:
      "Find clinics matching a query (clinic name, specialty, or country). Fuzzy match. Returns up to 10 clinics with their id, name, specialties, country.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "Search text — clinic name, specialty, or location." },
        country: { type: "string", description: "Optional ISO country filter, e.g. 'DE'." },
        limit: { type: "integer", minimum: 1, maximum: 25, default: 10 },
      },
      required: ["query"],
    },
  },
  {
    name: "list_services",
    description:
      "List the services offered by a clinic with their EUR price. Use this before booking.",
    inputSchema: {
      type: "object",
      properties: {
        clinic_id: { type: "string", description: "Clinic UUID." },
      },
      required: ["clinic_id"],
    },
  },
  {
    name: "list_available_slots",
    description:
      "List the next available appointment slots for a clinic, optionally filtered by doctor name or service. Returns ISO timestamps and human-readable labels.",
    inputSchema: {
      type: "object",
      properties: {
        clinic_id: { type: "string" },
        doctor_name: { type: "string", description: "Optional. If omitted, returns slots for all doctors." },
        service_name: { type: "string", description: "Optional service filter." },
        max_slots: { type: "integer", minimum: 1, maximum: 30, default: 10 },
        horizon_days: { type: "integer", minimum: 1, maximum: 60, default: 14 },
      },
      required: ["clinic_id"],
    },
  },
  {
    name: "book_appointment",
    description:
      "Book an appointment. Idempotent: pass an idempotency_key to safely retry. Requires API key with scope 'booking.write'.",
    inputSchema: {
      type: "object",
      properties: {
        clinic_id: { type: "string" },
        service_name: { type: "string" },
        doctor_name: { type: "string" },
        slot: { type: "string", description: "ISO timestamp preferred, e.g. 2026-05-22T10:00:00Z." },
        patient_name: { type: "string" },
        patient_email: { type: "string" },
        patient_phone: { type: "string" },
        symptoms: { type: "string" },
        idempotency_key: { type: "string" },
        language: { type: "string", enum: ["en", "lv", "ru"] },
        ai_client: { type: "string", description: "Identifier of the calling AI (e.g. 'chatgpt', 'claude-desktop')." },
      },
      required: ["clinic_id", "service_name", "doctor_name", "slot", "patient_name", "patient_email"],
    },
  },
  {
    name: "get_appointment",
    description: "Look up an appointment by confirmation_id and patient_email. Patient self-serve; no API key needed.",
    inputSchema: {
      type: "object",
      properties: {
        confirmation_id: { type: "string" },
        patient_email: { type: "string" },
      },
      required: ["confirmation_id", "patient_email"],
    },
  },
  {
    name: "cancel_appointment",
    description: "Cancel an appointment by confirmation_id and patient_email. Patient self-serve.",
    inputSchema: {
      type: "object",
      properties: {
        confirmation_id: { type: "string" },
        patient_email: { type: "string" },
        reason: { type: "string" },
      },
      required: ["confirmation_id", "patient_email"],
    },
  },
] as const;

// ─── Tool implementations ──────────────────────────────────────────────────
interface ToolCtx {
  supabase: SupabaseClient;
  auth: AuthResult | null;
  log: Logger;
  aiClient: string | null;
  referrer: string | null;
  source: string;
}

const requireAuth = (auth: AuthResult | null, scope: string): void => {
  if (!auth) throw { code: E_UNAUTHORIZED, message: "API key required" };
  if (!auth.scopes.includes(scope)) {
    throw { code: E_UNAUTHORIZED, message: `Missing scope: ${scope}` };
  }
};

const ensureClinicAccess = (auth: AuthResult | null, clinicId: string): void => {
  if (auth && auth.clinicId !== clinicId) {
    throw { code: E_UNAUTHORIZED, message: "API key not authorised for this clinic" };
  }
};

const tools: Record<string, (args: Record<string, unknown>, ctx: ToolCtx) => Promise<unknown>> = {
  async search_clinics(args, ctx) {
    const query = String(args.query ?? "").trim();
    if (!query) throw { code: E_INVALID_PARAMS, message: "query is required" };
    const country = typeof args.country === "string" ? args.country.toUpperCase() : null;
    const limit = Math.min(25, Math.max(1, Number(args.limit ?? 10)));

    let q = ctx.supabase
      .from("clinics")
      .select("id, clinic_name, specialties, country, website")
      .order("clinic_name", { ascending: true })
      .limit(limit);

    if (country) q = q.eq("country", country);
    q = q.or(`clinic_name.ilike.%${query}%,specialties.ilike.%${query}%`);

    const { data, error } = await q;
    if (error) throw { code: E_INTERNAL, message: error.message };
    return {
      results: (data ?? []).map((c) => ({
        clinic_id: c.id,
        name: c.clinic_name,
        specialties: c.specialties ?? null,
        country: c.country ?? null,
        website: c.website ?? null,
      })),
    };
  },

  async list_services(args, ctx) {
    const clinicId = String(args.clinic_id ?? "").trim();
    if (!clinicId) throw { code: E_INVALID_PARAMS, message: "clinic_id is required" };

    const { data, error } = await ctx.supabase
      .from("clinics")
      .select("id, clinic_name, services_list")
      .eq("id", clinicId)
      .maybeSingle();
    if (error) throw { code: E_INTERNAL, message: error.message };
    if (!data) throw { code: E_INVALID_PARAMS, message: "Clinic not found" };

    const services = Array.isArray((data as { services_list?: unknown }).services_list)
      ? ((data as { services_list: Array<{ name: string; price: string | number; description?: string }> }).services_list)
      : [];

    return {
      clinic_id: data.id,
      clinic_name: data.clinic_name,
      services: services
        .filter((s) => s.name?.trim())
        .map((s) => ({
          name: s.name,
          price_eur: Number(String(s.price ?? "0").replace(/[^\d.]/g, "")) || 0,
          description: s.description ?? null,
        })),
    };
  },

  async list_available_slots(args, ctx) {
    const clinicId = String(args.clinic_id ?? "").trim();
    if (!clinicId) throw { code: E_INVALID_PARAMS, message: "clinic_id is required" };
    const doctorName = typeof args.doctor_name === "string" ? args.doctor_name.toLowerCase() : null;
    const maxSlots = Math.min(30, Math.max(1, Number(args.max_slots ?? 10)));
    const horizon = Math.min(60, Math.max(1, Number(args.horizon_days ?? 14)));

    const { data: docs } = await ctx.supabase
      .from("doctors")
      .select("id, name, specialty, email")
      .eq("clinic_id", clinicId);
    let filtered = docs ?? [];
    if (doctorName) {
      filtered = filtered.filter((d) => d.name.toLowerCase().includes(doctorName));
      if (filtered.length === 0) {
        return { clinic_id: clinicId, slots: [], note: "No doctor matched that name." };
      }
    }
    const ids = filtered.map((d) => d.id);
    if (ids.length === 0) return { clinic_id: clinicId, slots: [] };

    const { data: avail } = await ctx.supabase
      .from("doctor_availability")
      .select("doctor_id, day_of_week, start_time, end_time, slot_duration_minutes, is_active")
      .in("doctor_id", ids);

    const { data: taken } = await ctx.supabase
      .from("booking_sessions")
      .select("doctor_email, scheduled_at, status")
      .in("status", ["confirmed", "paid", "pending"])
      .gte("scheduled_at", new Date().toISOString());

    const slots: Array<{ doctor_name: string; specialty: string; slot_iso: string; slot_label: string }> = [];
    for (const d of filtered) {
      const takenIso = new Set(
        (taken ?? [])
          .filter((t: { doctor_email?: string }) => t.doctor_email && t.doctor_email.toLowerCase() === (d.email ?? "").toLowerCase())
          .map((t: { scheduled_at: string }) => new Date(t.scheduled_at).toISOString()),
      );
      const doctorSlots = generateSlotsForDoctor(
        d.id,
        (avail ?? []) as AvailabilityWindow[],
        { maxSlots, horizonDays: horizon, booked: takenIso },
      );
      for (const s of doctorSlots) {
        slots.push({
          doctor_name: d.name,
          specialty: d.specialty,
          slot_iso: s.iso,
          slot_label: s.label,
        });
      }
    }

    // Sort by time, cap at maxSlots overall.
    slots.sort((a, b) => a.slot_iso.localeCompare(b.slot_iso));
    return { clinic_id: clinicId, slots: slots.slice(0, maxSlots) };
  },

  async book_appointment(args, ctx) {
    const clinicId = String(args.clinic_id ?? "").trim();
    if (!clinicId) throw { code: E_INVALID_PARAMS, message: "clinic_id is required" };
    requireAuth(ctx.auth, "booking.write");
    ensureClinicAccess(ctx.auth, clinicId);

    const result = await executeBooking(ctx.supabase, {
      clinic_id: clinicId,
      service_name: String(args.service_name ?? ""),
      doctor_name: String(args.doctor_name ?? ""),
      slot: String(args.slot ?? ""),
      patient_name: String(args.patient_name ?? ""),
      patient_email: String(args.patient_email ?? ""),
      patient_phone: args.patient_phone ? String(args.patient_phone) : undefined,
      symptoms: args.symptoms ? String(args.symptoms) : undefined,
      conversation_language: typeof args.language === "string" ? args.language : "en",
      idempotency_key: typeof args.idempotency_key === "string" ? args.idempotency_key : undefined,
      source: ctx.source,
      ai_client: (typeof args.ai_client === "string" ? args.ai_client : ctx.aiClient) ?? null,
      referrer: ctx.referrer,
    });

    if (!result.success) {
      // Surface validation errors as structured tool errors, not RPC errors.
      return result;
    }

    // Fire the booking-email function in the background.
    void ctx.supabase.functions.invoke("send-booking-email", {
      body: {
        patientName: args.patient_name,
        patientEmail: args.patient_email,
        doctorName: args.doctor_name,
        scheduledAt: result.scheduled_at,
        slot: args.slot,
        consultationType: result.service_name,
        symptoms: args.symptoms ?? "",
        includePaymentButton: true,
        confirmationId: result.confirmation_id,
        serviceName: result.service_name,
        priceEur: result.price_eur,
        doctorEmail: result.doctor_email,
      },
    }).catch((e) => ctx.log.warn("send_booking_email_failed", { err: String(e) }));

    // Fan out webhook event.
    void ctx.supabase.functions.invoke("dispatch-webhook", {
      body: {
        clinic_id: clinicId,
        event: "booking.created",
        payload: {
          confirmation_id: result.confirmation_id,
          scheduled_at: result.scheduled_at,
          doctor_name: result.doctor_name,
          service_name: result.service_name,
          price_eur: result.price_eur,
          source: ctx.source,
          ai_client: ctx.aiClient,
        },
      },
    }).catch((e) => ctx.log.warn("dispatch_webhook_failed", { err: String(e) }));

    await recordAudit(ctx.supabase, {
      actor: ctx.auth ? `apikey:${ctx.auth.apiKeyId}` : "anonymous",
      action: "booking.created",
      target: result.confirmation_id,
      clinic_id: clinicId,
      trace_id: ctx.log.ctx.trace_id,
      metadata: {
        source: ctx.source,
        ai_client: ctx.aiClient,
        reused: result.reused,
      },
    });

    return result;
  },

  async get_appointment(args, ctx) {
    const id = String(args.confirmation_id ?? "").trim();
    const email = String(args.patient_email ?? "").trim().toLowerCase();
    if (!id || !email) throw { code: E_INVALID_PARAMS, message: "confirmation_id and patient_email required" };
    const { data, error } = await ctx.supabase
      .from("booking_sessions")
      .select("confirmation_id, scheduled_at, slot, doctor_name, doctor_specialty, service_name, price_eur, status, paid")
      .eq("confirmation_id", id)
      .ilike("patient_email", email)
      .maybeSingle();
    if (error) throw { code: E_INTERNAL, message: error.message };
    if (!data) throw { code: E_INVALID_PARAMS, message: "Booking not found" };
    return data;
  },

  async cancel_appointment(args, ctx) {
    const id = String(args.confirmation_id ?? "").trim();
    const email = String(args.patient_email ?? "").trim().toLowerCase();
    const reason = typeof args.reason === "string" ? args.reason : null;
    if (!id || !email) throw { code: E_INVALID_PARAMS, message: "confirmation_id and patient_email required" };

    const { data: existing, error: lookupErr } = await ctx.supabase
      .from("booking_sessions")
      .select("id, confirmation_id, clinic_id, status, scheduled_at")
      .eq("confirmation_id", id)
      .ilike("patient_email", email)
      .maybeSingle();
    if (lookupErr) throw { code: E_INTERNAL, message: lookupErr.message };
    if (!existing) throw { code: E_INVALID_PARAMS, message: "Booking not found" };
    if (existing.status === "cancelled") {
      return { success: true, status: "cancelled", confirmation_id: id, already_cancelled: true };
    }

    const { error: updErr } = await ctx.supabase
      .from("booking_sessions")
      .update({ status: "cancelled" })
      .eq("id", existing.id);
    if (updErr) throw { code: E_INTERNAL, message: updErr.message };

    void ctx.supabase.functions.invoke("dispatch-webhook", {
      body: {
        clinic_id: existing.clinic_id,
        event: "booking.cancelled",
        payload: { confirmation_id: id, reason, cancelled_at: new Date().toISOString() },
      },
    }).catch(() => undefined);

    await recordAudit(ctx.supabase, {
      actor: "patient",
      action: "booking.cancelled",
      target: id,
      clinic_id: existing.clinic_id ?? null,
      trace_id: ctx.log.ctx.trace_id,
      metadata: { reason },
    });

    return { success: true, status: "cancelled", confirmation_id: id };
  },
};

// ─── Resources ─────────────────────────────────────────────────────────────
const buildResources = async (supabase: SupabaseClient) => {
  const { data } = await supabase
    .from("clinics")
    .select("id, clinic_name")
    .order("clinic_name", { ascending: true })
    .limit(50);
  return (data ?? []).map((c) => ({
    uri: `lexucare://clinics/${c.id}`,
    name: c.clinic_name,
    mimeType: "application/json",
    description: `Clinic profile for ${c.clinic_name}`,
  }));
};

const readResource = async (uri: string, supabase: SupabaseClient) => {
  const m = uri.match(/^lexucare:\/\/clinics\/([0-9a-fA-F-]+)$/);
  if (!m) throw { code: E_INVALID_PARAMS, message: "Unknown resource URI" };
  const clinicId = m[1];
  const { data, error } = await supabase
    .from("clinics")
    .select("id, clinic_name, specialties, country, website, services_list, doctors_list")
    .eq("id", clinicId)
    .maybeSingle();
  if (error) throw { code: E_INTERNAL, message: error.message };
  if (!data) throw { code: E_INVALID_PARAMS, message: "Clinic not found" };
  return {
    contents: [
      {
        uri,
        mimeType: "application/json",
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
};

// ─── Prompts ───────────────────────────────────────────────────────────────
const PROMPT_DEFS = [
  {
    name: "triage_and_book",
    description:
      "Medical intake assistant prompt that mirrors the LexuCare clinic intake flow — triage symptoms, recommend a doctor, confirm slot, collect verified contact info, then call book_appointment.",
    arguments: [
      { name: "clinic_id", description: "Clinic UUID to book against", required: true },
      { name: "language", description: "en | lv | ru", required: false },
    ],
  },
] as const;

const renderPrompt = (name: string, args: Record<string, string>) => {
  if (name !== "triage_and_book") {
    throw { code: E_INVALID_PARAMS, message: "Unknown prompt" };
  }
  const clinicId = args.clinic_id ?? "";
  const language = args.language ?? "en";
  const text = `You are a clinic intake assistant. The clinic id is ${clinicId}. Conversation language: ${language}.

1. Call list_services to learn what this clinic offers.
2. Greet the patient briefly and ask what symptoms brought them in.
3. Probe one focused detail at a time (onset, duration, severity).
4. Call list_available_slots once you know which service is needed.
5. Recommend ONE doctor and ONE slot from the result.
6. Collect full name, then email — read the email back letter-by-letter and wait for "yes". Collect phone — read it back digit-by-digit.
7. Call book_appointment with an idempotency_key.
8. Confirm the booking aloud and stop.

Never invent doctors, services, prices, or slots. Never diagnose. Red-flag symptoms → advise calling 112 immediately.`;
  return {
    description: "LexuCare clinic intake flow",
    messages: [{ role: "user", content: { type: "text", text } }],
  };
};

// ─── Method dispatch ───────────────────────────────────────────────────────
async function dispatch(
  rpc: JsonRpcRequest,
  ctx: ToolCtx,
): Promise<JsonRpcResponse | null> {
  switch (rpc.method) {
    case "initialize":
      return rpcResult(rpc.id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: {
          tools: { listChanged: false },
          resources: { listChanged: false, subscribe: false },
          prompts: { listChanged: false },
          logging: {},
        },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
        instructions:
          "LexuCare booking. Always call list_services and list_available_slots before booking. book_appointment is idempotent — pass an idempotency_key to safely retry. Booking requires an API key with scope booking.write; read tools are public.",
      });

    case "notifications/initialized":
    case "initialized":
      return null; // notification, no response

    case "ping":
      return rpcResult(rpc.id, {});

    case "tools/list":
      return rpcResult(rpc.id, { tools: TOOL_DEFS });

    case "tools/call": {
      const name = String((rpc.params as { name?: string })?.name ?? "");
      const args = ((rpc.params as { arguments?: Record<string, unknown> })?.arguments) ?? {};
      const tool = tools[name];
      if (!tool) return rpcError(rpc.id, E_METHOD_NOT_FOUND, `Unknown tool: ${name}`);
      try {
        const result = await tool(args, ctx);
        return rpcResult(rpc.id, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          structuredContent: result,
          isError: false,
        });
      } catch (e) {
        if (e && typeof e === "object" && "code" in e && "message" in e) {
          const err = e as { code: number; message: string; data?: unknown };
          return rpcResult(rpc.id, {
            content: [{ type: "text", text: err.message }],
            structuredContent: { error: err },
            isError: true,
          });
        }
        ctx.log.error("tool_uncaught", { tool: name, err: String(e) });
        return rpcResult(rpc.id, {
          content: [{ type: "text", text: "Internal tool error" }],
          isError: true,
        });
      }
    }

    case "resources/list":
      return rpcResult(rpc.id, { resources: await buildResources(ctx.supabase) });

    case "resources/read": {
      const uri = String((rpc.params as { uri?: string })?.uri ?? "");
      try {
        return rpcResult(rpc.id, await readResource(uri, ctx.supabase));
      } catch (e) {
        if (e && typeof e === "object" && "code" in e) {
          const err = e as { code: number; message: string };
          return rpcError(rpc.id, err.code, err.message);
        }
        return rpcError(rpc.id, E_INTERNAL, String(e));
      }
    }

    case "prompts/list":
      return rpcResult(rpc.id, { prompts: PROMPT_DEFS });

    case "prompts/get": {
      const name = String((rpc.params as { name?: string })?.name ?? "");
      const args = ((rpc.params as { arguments?: Record<string, string> })?.arguments) ?? {};
      try {
        return rpcResult(rpc.id, renderPrompt(name, args));
      } catch (e) {
        if (e && typeof e === "object" && "code" in e) {
          const err = e as { code: number; message: string };
          return rpcError(rpc.id, err.code, err.message);
        }
        return rpcError(rpc.id, E_INTERNAL, String(e));
      }
    }

    default:
      return rpcError(rpc.id, E_METHOD_NOT_FOUND, `Unknown method: ${rpc.method}`);
  }
}

// ─── HTTP entry ────────────────────────────────────────────────────────────
Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const log = loggerFor("mcp", req);
  const url = new URL(req.url);
  const supabase = createServiceClient();

  // GET on the endpoint returns a minimal discovery document so curl /
  // browsers can introspect.
  if (req.method === "GET") {
    return jsonResponse({
      protocol: "mcp",
      transport: "streamable-http",
      protocolVersion: PROTOCOL_VERSION,
      serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      endpoint: req.url.split("?")[0],
      methods: [
        "initialize",
        "tools/list",
        "tools/call",
        "resources/list",
        "resources/read",
        "prompts/list",
        "prompts/get",
        "ping",
      ],
      tools: TOOL_DEFS.map((t) => ({ name: t.name, description: t.description })),
    });
  }

  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed" }, 405);
  }

  // Body parse.
  let raw: string;
  try {
    raw = await req.text();
  } catch {
    return jsonResponse(rpcError(null, E_PARSE, "Body unreadable"));
  }
  let parsed: JsonRpcRequest | JsonRpcRequest[];
  try {
    parsed = JSON.parse(raw);
  } catch {
    return jsonResponse(rpcError(null, E_PARSE, "Invalid JSON"));
  }

  // Auth (optional; required for booking.write).
  const auth = await authenticateApiKey(req, supabase);

  // Rate-limit per key (or per IP if anonymous).
  const ipHeader = req.headers.get("x-forwarded-for") ?? req.headers.get("cf-connecting-ip") ?? "anon";
  const identifier = auth?.apiKeyId ?? `ip:${ipHeader.split(",")[0].trim()}`;
  const verdict = await checkRateLimit(supabase, "mcp", identifier, {
    limit: auth ? 600 : 60,
    windowSeconds: 60,
  });
  if (!verdict.allowed) {
    log.warn("rate_limited", { identifier, retry_after: verdict.retryAfter });
    return jsonResponse(rpcError(null, E_RATE_LIMITED, "Rate limit exceeded"), 429, {
      "Retry-After": String(verdict.retryAfter),
    });
  }

  const ctx: ToolCtx = {
    supabase,
    auth,
    log,
    aiClient:
      req.headers.get("x-lexucare-ai-client") ??
      req.headers.get("user-agent") ??
      null,
    referrer: req.headers.get("referer") ?? null,
    source: req.headers.get("x-lexucare-source") ?? "mcp",
  };

  const handle = async (rpc: JsonRpcRequest): Promise<JsonRpcResponse | null> => {
    if (!rpc || rpc.jsonrpc !== "2.0" || typeof rpc.method !== "string") {
      return rpcError(rpc?.id ?? null, E_INVALID_REQUEST, "Not a JSON-RPC 2.0 request");
    }
    log.info("rpc", { method: rpc.method, id: rpc.id });
    try {
      return await dispatch(rpc, ctx);
    } catch (e) {
      log.error("rpc_uncaught", { method: rpc.method, err: String(e) });
      return rpcError(rpc.id ?? null, E_INTERNAL, e instanceof Error ? e.message : String(e));
    }
  };

  if (Array.isArray(parsed)) {
    const responses = (await Promise.all(parsed.map(handle))).filter(
      (r): r is JsonRpcResponse => r !== null,
    );
    return jsonResponse(responses, 200, { "x-trace-id": log.ctx.trace_id });
  }

  const response = await handle(parsed);
  if (response === null) {
    // Notification — return 204 with no body per JSON-RPC spec.
    return new Response(null, { status: 204, headers: corsHeaders });
  }
  return jsonResponse(response, 200, { "x-trace-id": log.ctx.trace_id });
});

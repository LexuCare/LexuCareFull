// supabase/functions/get-realtime-token/index.ts
//
// Mints an ephemeral OpenAI Realtime client_secret with a FULL server-side
// session config:
//   * Language pinned (transcription + instructions + voice).
//   * Voice "marin" (recommended GA Realtime voice).
//   * server_vad with interrupt_response for clean barge-in.
//   * create_response: false on embed — client gates response.create after transcript validation.
//   * Structured markdown system prompt built from CLINIC_CONTEXT.
//   * Tools registered (book_appointment + MCP relay).
//   * 600-second expiry (10 min) — long enough to absorb consent/intro
//     reading without falling out of cache mid-call.
//
// Request body (POST):
//   {
//     clinicId?:   string  -- if present → patient-intake prompt
//     language?:   "en" | "lv" | "ru"  -- default: "en"
//     mode?:       "embed" | "sales"   -- default: derived from clinicId
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { corsHeaders, jsonResponse, handleOptions } from "../_shared/cors.ts";
import { loggerFor } from "../_shared/logger.ts";
import {
  buildClinicIntakePrompt,
  buildSalesPrompt,
  buildTranscriptionPrompt,
  ClinicContext,
} from "../_shared/prompt.ts";
import { loadClinicContext } from "../_shared/clinic-context-loader.ts";

const OPENAI_TOKEN_URL = "https://api.openai.com/v1/realtime/client_secrets";
const REALTIME_MODEL = Deno.env.get("REALTIME_MODEL") ?? "gpt-realtime";
// Input transcription model. whisper-1 hallucinates phrases from silence/noise;
// gpt-4o-mini-transcribe hallucinates far less and still accepts a vocab prompt.
// If this model isn't enabled on the account, the mint auto-falls back to
// whisper-1 (see buildSession/mintToken), so this is safe to ship by default.
const TRANSCRIBE_MODEL = Deno.env.get("REALTIME_TRANSCRIBE_MODEL") ?? "gpt-4o-mini-transcribe";
const TOKEN_TTL_SECONDS = Number(Deno.env.get("REALTIME_TOKEN_TTL_SECONDS") ?? "600");

// ─── Tools the Realtime session can call ────────────────────────────────────
// `book_appointment` is the local function tool (handled by the client today;
// see _shared/booking.ts for the canonical executor). The MCP tool entry
// is added below when LEXUCARE_MCP_URL is set, which lets gpt-realtime call
// our MCP server *directly* server-side without a client-side dispatcher.
const localTools = [
  {
    type: "function",
    name: "wait_for_user",
    description:
      "Call when the latest audio does NOT need a spoken response: silence, background noise, cough, TV, side conversation, backchannel filler, or speech not directed at the assistant. Ends the turn silently without speaking.",
    parameters: { type: "object", properties: {}, required: [] },
  },
  {
    type: "function",
    name: "offer_appointment_slots",
    description:
      "Fetch and open database-backed appointment slot cards for the selected doctor. Call this before speaking appointment times; the tool result returns the exact visible slot labels that must be spoken to the patient.",
    parameters: {
      type: "object",
      properties: {
        doctor_name: { type: "string", description: "Optional — filter slots to this doctor." },
        max_slots: { type: "number", description: "How many doctor cards to show (default 3, max 5)." },
      },
      required: [],
    },
  },
  {
    type: "function",
    name: "book_appointment",
    description:
      "Books the appointment. Call only after service, doctor, slot, patient name, and email are confirmed once. Phone optional. Use exact CLINIC_CONTEXT values — never invent.",
    parameters: {
      type: "object",
      properties: {
        service_name: { type: "string", description: "EXACT service name from CLINIC_CONTEXT." },
        doctor_name:  { type: "string", description: "EXACT doctor name from CLINIC_CONTEXT." },
        doctor_title: { type: "string", description: "Doctor's specialty as listed." },
        slot:         { type: "string", description: "Chosen slot — ISO timestamp preferred." },
        patient_name: { type: "string" },
        patient_email:{ type: "string" },
        patient_phone:{ type: "string" },
        symptoms:     { type: "string", description: "Summary of reported symptoms." },
        visual_findings: { type: "string" },
        has_visual:   { type: "boolean" },
        language:     { type: "string", enum: ["en", "lv", "ru"] },
      },
      required: ["service_name", "doctor_name", "doctor_title", "slot", "patient_name", "patient_email"],
    },
  },
] as const;

const buildMcpTool = (clinicId: string, apiKey: string) => {
  const mcpUrl = Deno.env.get("LEXUCARE_MCP_URL");
  if (!mcpUrl) return null;
  return {
    type: "mcp",
    server_label: "lexucare",
    server_url: `${mcpUrl}?clinic_id=${encodeURIComponent(clinicId)}`,
    require_approval: "never",
    authorization: apiKey,
    allowed_tools: [
      "list_services",
      "list_available_slots",
      "book_appointment",
      "get_appointment",
      "cancel_appointment",
    ],
    server_description:
      "LexuCare clinic booking. Use list_services and list_available_slots before booking. book_appointment is idempotent.",
  };
};

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const log = loggerFor("get-realtime-token", req);

  try {
    const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");
    if (!OPENAI_API_KEY) {
      log.error("missing OPENAI_API_KEY");
      return jsonResponse({ error: "OPENAI_API_KEY not configured" }, 500);
    }

    // Body is optional (legacy callers send none). Defaults: sales mode, English.
    let body: {
      clinicId?: string;
      language?: string;
      mode?: string;
      sessionId?: string;
      instructionsOnly?: boolean;
    } = {};
    if (req.method === "POST") {
      try {
        body = await req.json();
      } catch {
        body = {};
      }
    } else {
      const url = new URL(req.url);
      body = {
        clinicId: url.searchParams.get("clinicId") ?? url.searchParams.get("clinic") ?? undefined,
        language: url.searchParams.get("language") ?? undefined,
        mode: url.searchParams.get("mode") ?? undefined,
        sessionId: url.searchParams.get("sessionId") ?? undefined,
      };
    }

    const clinicId = body.clinicId?.trim() || undefined;
    const mode = body.mode === "sales" || body.mode === "embed" ? body.mode : clinicId ? "embed" : "sales";
    const sessionId = body.sessionId?.trim() || crypto.randomUUID();
    // Requested conversation language (informational — echoed back to the client).
    // gpt-realtime itself mirrors whatever language the patient speaks; this is
    // just the UI hint. Declared explicitly to avoid a ReferenceError on return.
    const language =
      typeof body.language === "string" && body.language.trim()
        ? body.language.trim().toLowerCase()
        : "en";

    const logCtx = log.child({ clinic_id: clinicId, mode, session_id: sessionId });

    // Resolve clinic context server-side so the prompt + tool list are correct
    // at token mint and we don't pay a follow-up session.update round-trip.
    let clinicCtx: ClinicContext | null = null;
    if (mode === "embed" && clinicId) {
      const supabase = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );
      clinicCtx = await loadClinicContext(supabase, clinicId);
      if (!clinicCtx) {
        logCtx.warn("clinic_not_found");
        return jsonResponse({ error: "Clinic not found" }, 404);
      }
    }

    const instructions =
      mode === "embed" && clinicCtx
        ? buildClinicIntakePrompt(clinicCtx)
        : buildSalesPrompt();

    const tools: unknown[] = [...localTools];
    const mcpKey = Deno.env.get("LEXUCARE_MCP_API_KEY");
    if (clinicId && mcpKey) {
      const mcp = buildMcpTool(clinicId, mcpKey);
      if (mcp) tools.push(mcp);
    }

    const isEmbed = mode === "embed" && !!clinicId;
    const maxTokens = Number(
      Deno.env.get(isEmbed ? "REALTIME_EMBED_MAX_TOKENS" : "REALTIME_SALES_MAX_TOKENS") ??
        (isEmbed ? "400" : "600"),
    );

    // Instructions-only refresh (language re-pin without new WebRTC session).
    if (body.instructionsOnly) {
      return jsonResponse({ instructions, mode }, 200);
    }

    // Build the session config. `enhanced` adds the anti-hallucination upgrades
    // (better transcription model + noise reduction). If the account doesn't
    // support them, we retry once WITHOUT them so booking voice never breaks.
    const buildSession = (transcribeModel: string, enhanced: boolean) => ({
      type: "realtime",
      model: REALTIME_MODEL,
      instructions,
      output_modalities: ["audio"],
      max_output_tokens: maxTokens,
      audio: {
        input: {
          format: { type: "audio/pcm", rate: 24000 },
          // Strip room/line noise before transcription — a major source of
          // ASR hallucinations ("phantom" patient sentences during silence).
          ...(enhanced ? { noise_reduction: { type: "near_field" } } : {}),
          transcription: {
            model: enhanced ? transcribeModel : "whisper-1",
            // Anchor the transcriber to clinical vocabulary so symptom words
            // ("chest", "ache", "stomach") aren't misheard ("best", "eight",
            // "stop"). Clinic intake only — kept off the sales flow.
            ...(isEmbed ? { prompt: buildTranscriptionPrompt() } : {}),
          },
          // Turn detection. enhanced → semantic_vad: the model decides when the
          // patient has actually finished a thought (handles pauses / "umm" and
          // captures quiet or partial speech far better than a volume threshold).
          // Fallback path uses server_vad @ 0.5 (still better than the old 0.65).
          turn_detection: enhanced
            ? {
                type: "semantic_vad",
                eagerness: Deno.env.get("REALTIME_VAD_EAGERNESS") ?? "auto",
                create_response: !isEmbed,
              }
            : {
                type: "server_vad",
                threshold: 0.5,
                prefix_padding_ms: 300,
                silence_duration_ms: isEmbed ? 700 : 500,
                create_response: !isEmbed,
              },
        },
        output: {
          format: { type: "audio/pcm", rate: 24000 },
          voice: Deno.env.get("REALTIME_VOICE") ?? "marin",
        },
      },
      tools,
      tool_choice: "auto",
    });

    const mintToken = (session: unknown) =>
      fetch(OPENAI_TOKEN_URL, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${OPENAI_API_KEY}`,
          "Content-Type": "application/json",
          "OpenAI-Safety-Identifier": sessionId,
        },
        body: JSON.stringify({
          expires_after: { anchor: "created_at", seconds: TOKEN_TTL_SECONDS },
          session,
        }),
      });

    let res = await mintToken(buildSession(TRANSCRIBE_MODEL, true));
    let data = await res.json();

    // Safety net: if the upgraded transcription model / noise-reduction isn't
    // enabled on this account, retry once with the known-good baseline
    // (whisper-1, no noise reduction) instead of failing the whole call.
    if (!res.ok && TRANSCRIBE_MODEL !== "whisper-1") {
      logCtx.warn("realtime_session_fallback", { status: res.status, from: TRANSCRIBE_MODEL });
      res = await mintToken(buildSession("whisper-1", false));
      data = await res.json();
    }

    if (!res.ok) {
      logCtx.error("openai_token_error", { status: res.status, body: data });
      return jsonResponse(
        { error: `OpenAI ${res.status}: ${typeof data === "string" ? data : JSON.stringify(data)}` },
        res.status,
      );
    }

    const value = data?.value ?? data?.client_secret?.value;
    const expires_at = data?.expires_at ?? data?.client_secret?.expires_at;
    if (!value) {
      logCtx.error("openai_token_no_value", { body: data });
      return jsonResponse({ error: "OpenAI returned no client_secret value" }, 502);
    }

    logCtx.info("token_issued", { ttl_s: TOKEN_TTL_SECONDS });

    return jsonResponse(
      {
        value,
        expires_at,
        client_secret: { value, expires_at },
        session: data.session ?? null,
        session_id: sessionId,
        language,
        mode,
        clinic_id: clinicId ?? null,
        instructions,
      },
      200,
      {
        "Cache-Control": "private, no-store",
        "x-trace-id": logCtx.ctx.trace_id,
      },
    );
  } catch (err) {
    log.error("uncaught", { err: err instanceof Error ? err.message : String(err) });
    return jsonResponse(
      { error: err instanceof Error ? err.message : "Unknown error" },
      500,
    );
  }
});

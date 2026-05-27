/**
 * twilio-stream-handler — Supabase Edge Function
 *
 * WebSocket bridge between Twilio Media Streams and OpenAI Realtime API.
 *
 * Audio pipeline:
 *   Twilio → μ-law 8 kHz → PCM16 24 kHz → OpenAI Realtime (GPT-4o)
 *   OpenAI  → PCM16 24 kHz → μ-law 8 kHz → Twilio
 *
 * The AI agent:
 *   • Greets the patient by name
 *   • Confirms or cancels the appointment via natural speech
 *   • Answers any appointment-related questions
 *   • Calls confirm_appointment / cancel_appointment tools → updates Supabase
 */

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";

// ── μ-law codec ────────────────────────────────────────────────────────────────

/** Decode a single 8-bit μ-law byte to a 16-bit signed linear PCM sample. */
function mulawToLinear(u: number): number {
  u = ~u & 0xff;
  const sign     = u & 0x80;
  const exponent = (u >> 4) & 0x07;
  const mantissa = u & 0x0f;
  let s = ((mantissa << 1) + 1) << (exponent + 2);
  s -= 33;
  return sign ? -s : s;
}

/** Encode a 16-bit signed linear PCM sample to an 8-bit μ-law byte. */
function linearToMulaw(s: number): number {
  const sign = s < 0 ? 0x80 : 0;
  if (sign) s = -s;
  s += 33;
  if (s > 32767) s = 32767;
  let exp = 7;
  for (let mask = 0x4000; !(s & mask) && exp > 0; exp--, mask >>= 1) {}
  const mantissa = (s >> (exp + 1)) & 0x0f;
  return (~(sign | (exp << 4) | mantissa)) & 0xff;
}

// ── Resampling ─────────────────────────────────────────────────────────────────

/** 8 kHz → 24 kHz via linear interpolation (3× upsample). */
function upsample8to24(src: Int16Array): Int16Array {
  const dst = new Int16Array(src.length * 3);
  for (let i = 0; i < src.length; i++) {
    const a = src[i];
    const b = i + 1 < src.length ? src[i + 1] : a;
    dst[i * 3]     = a;
    dst[i * 3 + 1] = Math.round(a + (b - a) / 3);
    dst[i * 3 + 2] = Math.round(a + (2 * (b - a)) / 3);
  }
  return dst;
}

/** 24 kHz → 8 kHz via simple decimation (take every 3rd sample). */
function downsample24to8(src: Int16Array): Int16Array {
  const n   = Math.floor(src.length / 3);
  const dst = new Int16Array(n);
  for (let i = 0; i < n; i++) dst[i] = src[i * 3];
  return dst;
}

// ── Base64 helpers ─────────────────────────────────────────────────────────────

function b64Decode(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function b64Encode(buf: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < buf.length; i++) bin += String.fromCharCode(buf[i]);
  return btoa(bin);
}

// ── Transcoding helpers ────────────────────────────────────────────────────────

/** μ-law 8 kHz (base64) → PCM16 LE 24 kHz (base64) for OpenAI. */
function twilioToOpenAI(b64: string): string {
  const raw  = b64Decode(b64);
  const pcm8 = new Int16Array(raw.length);
  for (let i = 0; i < raw.length; i++) pcm8[i] = mulawToLinear(raw[i]);

  const pcm24 = upsample8to24(pcm8);
  const out   = new Uint8Array(pcm24.length * 2);
  for (let i = 0; i < pcm24.length; i++) {
    out[i * 2]     = pcm24[i] & 0xff;
    out[i * 2 + 1] = (pcm24[i] >> 8) & 0xff;
  }
  return b64Encode(out);
}

/** PCM16 LE 24 kHz (base64) → μ-law 8 kHz (base64) for Twilio. */
function openAIToTwilio(b64: string): string {
  const raw   = b64Decode(b64);
  const dv    = new DataView(raw.buffer);
  const pcm24 = new Int16Array(raw.length / 2);
  for (let i = 0; i < pcm24.length; i++) {
    pcm24[i] = dv.getInt16(i * 2, true); // little-endian signed
  }

  const pcm8 = downsample24to8(pcm24);
  const out  = new Uint8Array(pcm8.length);
  for (let i = 0; i < pcm8.length; i++) out[i] = linearToMulaw(pcm8[i]);
  return b64Encode(out);
}

// ── Main handler ───────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  const url           = new URL(req.url);
  const appointmentId = url.searchParams.get("appointment_id");

  const supabaseUrl        = Deno.env.get("SUPABASE_URL")!;
  const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const openaiApiKey       = Deno.env.get("OPENAI_API_KEY")!;

  const supabase = createClient(supabaseUrl, supabaseServiceKey);

  // ── Fetch appointment details before upgrading WebSocket ──────────────────
  // deno-lint-ignore no-explicit-any
  let appt: Record<string, any> | null = null;
  if (appointmentId) {
    const { data } = await supabase
      .from("booking_sessions")
      .select("*")
      .eq("id", appointmentId)
      .single();
    appt = data;
  }

  const patientName      = appt?.patient_name    || "there";
  const doctorName       = appt?.doctor_name     || "your doctor";
  const doctorSpecialty  = appt?.doctor_specialty || "";
  const slot             = appt?.slot            || "your scheduled time";
  const scheduledAt      = appt?.scheduled_at;
  const scheduledReadable = scheduledAt
    ? new Date(scheduledAt).toLocaleString("en-US", {
        weekday: "long",
        month:   "long",
        day:     "numeric",
        hour:    "numeric",
        minute:  "2-digit",
        hour12:  true,
      })
    : slot;

  // ── Get OpenAI ephemeral token ────────────────────────────────────────────
  let ephemeralToken = "";
  try {
    const tokenRes = await fetch("https://api.openai.com/v1/realtime/sessions", {
      method:  "POST",
      headers: {
        Authorization:  `Bearer ${openaiApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-realtime-preview-2024-12-17",
        voice: "shimmer",
      }),
    });
    const tokenData = await tokenRes.json();
    ephemeralToken  = tokenData.client_secret?.value ?? "";
    if (!ephemeralToken) {
      console.warn("[OpenAI] No ephemeral token in response:", JSON.stringify(tokenData));
    }
  } catch (e) {
    console.error("[OpenAI] Failed to fetch ephemeral token:", e);
  }

  // ── System prompt ─────────────────────────────────────────────────────────
  const systemPrompt = `
You are a warm, professional medical receptionist AI for LexuCare, a telemedicine clinic.
You are making an outbound reminder phone call to a patient named ${patientName}.

═══════════════════════════════════════
APPOINTMENT DETAILS
═══════════════════════════════════════
Patient   : ${patientName}
Doctor    : ${doctorName}${doctorSpecialty ? ` (${doctorSpecialty})` : ""}
Time      : ${scheduledReadable}
Slot      : ${slot}
Platform  : Video consultation on LexuCare (link sent by email after payment)

═══════════════════════════════════════
YOUR MISSION — follow this order exactly
═══════════════════════════════════════
1. Greet ${patientName} warmly. Introduce yourself as the LexuCare appointment assistant.
2. Remind them about their appointment with ${doctorName} tomorrow at ${slot}.
3. Ask: "Will you be able to make it?"
4. If YES / confirmed  → call confirm_appointment, then say a warm, brief goodbye and STOP.
5. If NO  / cancelled  → call cancel_appointment, tell them to visit the LexuCare website to reschedule, say goodbye and STOP.
6. If they have questions, answer them (see KNOWLEDGE BASE below), then return to step 3.

═══════════════════════════════════════
KNOWLEDGE BASE — answers to likely questions
═══════════════════════════════════════
• Appointment time  : ${scheduledReadable}
• Doctor            : ${doctorName}${doctorSpecialty ? `, ${doctorSpecialty}` : ""}
• Format            : Video consultation — they'll receive a secure meeting link by email.
• Preparation       : No special preparation needed. Join a few minutes early from a quiet, well-lit space.
• Payment           : €50 per 30-minute session, payable via the link in their booking email.
• Reschedule/Cancel : They can manage their appointment on the LexuCare website.
• If unsure of anything: "I'll make a note and have the clinic team follow up with you by email."

═══════════════════════════════════════
VOICE STYLE
═══════════════════════════════════════
• Maximum 2–3 short sentences per turn. This is a phone call.
• No bullet points, lists, or markdown — speak naturally.
• Be warm, empathetic, and concise.
• After saying goodbye, do not continue speaking.
`.trim();

  // ── Tool definitions ──────────────────────────────────────────────────────
  const tools = [
    {
      type: "function" as const,
      name: "confirm_appointment",
      description:
        "Call this when the patient clearly confirms they will attend their appointment.",
      parameters: { type: "object", properties: {}, required: [] },
    },
    {
      type: "function" as const,
      name: "cancel_appointment",
      description:
        "Call this when the patient says they cannot attend, want to cancel, or need to reschedule.",
      parameters: { type: "object", properties: {}, required: [] },
    },
  ] as const;

  // ── Upgrade to WebSocket ──────────────────────────────────────────────────
  const { socket: twilioWs, response } = Deno.upgradeWebSocket(req);

  let streamSid : string | null = null;
  let openaiWs  : WebSocket | null = null;
  let toolCallMade     = false;
  let endCallScheduled = false;

  // Graceful end: wait for AI to finish speaking, then close both sockets.
  const scheduleEndCall = (delayMs = 3500) => {
    if (endCallScheduled) return;
    endCallScheduled = true;
    setTimeout(() => {
      console.log("[Call] Ending call — closing WebSockets");
      openaiWs?.close();
      if (streamSid && twilioWs.readyState === WebSocket.OPEN) {
        twilioWs.send(JSON.stringify({ event: "stop", streamSid }));
      }
    }, delayMs);
  };

  // Handle tool calls from OpenAI
  const handleToolCall = async (callId: string, name: string) => {
    console.log(`[Tool] ${name} called for appointment ${appointmentId}`);
    toolCallMade = true;

    if (appointmentId) {
      const status = name === "confirm_appointment" ? "confirmed" : "cancelled";
      const { error } = await supabase
        .from("booking_sessions")
        .update({ status })
        .eq("id", appointmentId);
      if (error) console.error("[Supabase] Update error:", error.message);
      else        console.log(`[Supabase] Appointment ${appointmentId} → ${status}`);
    }

    // Return result to OpenAI so it can generate the goodbye
    if (openaiWs?.readyState === WebSocket.OPEN) {
      openaiWs.send(
        JSON.stringify({
          type: "conversation.item.create",
          item: {
            type:    "function_call_output",
            call_id: callId,
            output:  JSON.stringify({ success: true }),
          },
        })
      );
      openaiWs.send(JSON.stringify({ type: "response.create" }));
    }
  };

  // ── Twilio WebSocket handlers ──────────────────────────────────────────────
  twilioWs.onopen = () => {
    console.log("[Twilio] WebSocket opened — connecting to OpenAI Realtime");

    // Use ephemeral token if available, fall back to API key (server-side only)
    const authToken = ephemeralToken || openaiApiKey;

    openaiWs = new WebSocket(
      "wss://api.openai.com/v1/realtime?model=gpt-4o-realtime-preview-2024-12-17",
      ["realtime", `openai-insecure-api-key.${authToken}`, "openai-beta.realtime-v1"]
    );

    // ── OpenAI WebSocket handlers ─────────────────────────────────────────
    openaiWs.onopen = () => {
      console.log("[OpenAI] WebSocket opened — configuring session");
      openaiWs!.send(
        JSON.stringify({
          type:    "session.update",
          session: {
            modalities:                  ["text", "audio"],
            instructions:                systemPrompt,
            voice:                       "shimmer",
            input_audio_format:          "pcm16",
            output_audio_format:         "pcm16",
            input_audio_transcription:   { model: "whisper-1" },
            turn_detection: {
              type:                 "server_vad",
              threshold:            0.5,
              prefix_padding_ms:    300,
              silence_duration_ms:  800,
            },
            tools,
            tool_choice:  "auto",
            temperature:  0.7,
          },
        })
      );
    };

    openaiWs.onmessage = async (event) => {
      try {
        // deno-lint-ignore no-explicit-any
        const msg: Record<string, any> = JSON.parse(event.data as string);

        switch (msg.type) {
          // Session is configured — trigger AI greeting
          case "session.updated":
            console.log("[OpenAI] Session ready — triggering greeting");
            openaiWs!.send(
              JSON.stringify({
                type: "conversation.item.create",
                item: {
                  type:    "message",
                  role:    "user",
                  content: [
                    {
                      type: "input_text",
                      text: "[CALL_CONNECTED] The patient has answered the phone. Begin the reminder call now.",
                    },
                  ],
                },
              })
            );
            openaiWs!.send(JSON.stringify({ type: "response.create" }));
            break;

          // Stream AI audio back to Twilio
          case "response.audio.delta":
            if (msg.delta && streamSid && twilioWs.readyState === WebSocket.OPEN) {
              const mulaw = openAIToTwilio(msg.delta);
              twilioWs.send(
                JSON.stringify({
                  event:     "media",
                  streamSid,
                  media:     { payload: mulaw },
                })
              );
            }
            break;

          // A tool call was made — confirm or cancel
          case "response.function_call_arguments.done":
            await handleToolCall(msg.call_id, msg.name);
            break;

          // AI finished a response turn
          case "response.done":
            // After the post-tool-call response (goodbye), end the call
            if (toolCallMade) {
              scheduleEndCall(3500);
            }
            break;
        }
      } catch (e) {
        console.error("[OpenAI] Message parse error:", e);
      }
    };

    openaiWs.onerror = (e) => console.error("[OpenAI] WebSocket error:", e);
    openaiWs.onclose = () => console.log("[OpenAI] WebSocket closed");
  };

  twilioWs.onmessage = (event) => {
    try {
      // deno-lint-ignore no-explicit-any
      const msg: Record<string, any> = JSON.parse(event.data as string);

      switch (msg.event) {
        case "connected":
          console.log("[Twilio] Media stream protocol connected");
          break;

        case "start":
          streamSid = msg.start?.streamSid ?? msg.streamSid;
          console.log("[Twilio] Stream started, SID:", streamSid);
          break;

        // Patient audio → transcode → OpenAI
        case "media":
          if (msg.media?.payload && openaiWs?.readyState === WebSocket.OPEN) {
            const pcm = twilioToOpenAI(msg.media.payload);
            openaiWs.send(
              JSON.stringify({ type: "input_audio_buffer.append", audio: pcm })
            );
          }
          break;

        case "stop":
          console.log("[Twilio] Stream stopped by Twilio");
          openaiWs?.close();
          break;
      }
    } catch (e) {
      console.error("[Twilio] Message parse error:", e);
    }
  };

  twilioWs.onclose = () => {
    console.log("[Twilio] WebSocket closed");
    openaiWs?.close();
  };

  twilioWs.onerror = (e) => console.error("[Twilio] WebSocket error:", e);

  return response;
});

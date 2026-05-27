// supabase/functions/admin-booking-trace/index.ts
//
// Admin-only endpoint that returns the full booking trace for a given
// confirmation_id or stripe_session_id. Aggregates:
//   1. The booking_sessions row from the database
//   2. The Stripe Checkout session (status, amount, metadata)
//   3. Recent edge function logs for send-booking-email, create-consultation-payment,
//      verify-payment, send-meeting-link-email, send-doctor-report (best-effort)
//
// Auth: requires a logged-in Supabase user whose email is in ADMIN_EMAILS
// (comma-separated env var). Defaults to smiley@lexucare.com,info@lexucare.com.

import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const DEFAULT_ADMIN_EMAILS = [
  "smiley@lexucare.com",
  "info@lexucare.com",
  "smily.k936@gmail.com",
];

function getAdminEmails(): string[] {
  const raw = Deno.env.get("ADMIN_EMAILS");
  if (!raw) return DEFAULT_ADMIN_EMAILS;
  return raw.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const stripeKey = Deno.env.get("STRIPE_SECRET_KEY");

    // ── Auth: validate JWT and check admin allowlist ────────────────────
    const authHeader = req.headers.get("Authorization");
    if (!authHeader?.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const token = authHeader.slice(7);
    const authClient = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: claimsData, error: claimsErr } = await authClient.auth.getClaims(token);
    if (claimsErr || !claimsData?.claims?.email) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const email = String(claimsData.claims.email).toLowerCase();
    const admins = getAdminEmails();
    if (!admins.includes(email)) {
      return new Response(JSON.stringify({ error: "Forbidden", email }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // ── Input ────────────────────────────────────────────────────────────
    const body = await req.json().catch(() => ({}));
    const id: string | undefined = body?.id?.toString().trim();
    const limit: number = Math.min(Number(body?.limit) || 5, 25);

    const admin = createClient(supabaseUrl, serviceKey);

    // ── 1. booking_sessions row(s) ───────────────────────────────────────
    let sessions: any[] = [];
    if (id) {
      const isStripe = id.startsWith("cs_");
      const col = isStripe ? "stripe_session_id" : "confirmation_id";
      const { data, error } = await admin
        .from("booking_sessions")
        .select("*")
        .eq(col, id)
        .order("created_at", { ascending: false })
        .limit(5);
      if (error) throw error;
      sessions = data ?? [];
    } else {
      const { data, error } = await admin
        .from("booking_sessions")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      sessions = data ?? [];
    }

    // ── 2. Stripe session lookup ─────────────────────────────────────────
    const stripeSessions: Record<string, unknown> = {};
    if (stripeKey) {
      const stripe = new Stripe(stripeKey, { apiVersion: "2025-08-27.basil" });
      for (const s of sessions) {
        if (!s.stripe_session_id) continue;
        try {
          const ss = await stripe.checkout.sessions.retrieve(s.stripe_session_id);
          stripeSessions[s.stripe_session_id] = {
            id: ss.id,
            payment_status: ss.payment_status,
            status: ss.status,
            amount_total: ss.amount_total,
            currency: ss.currency,
            customer_email: ss.customer_email,
            metadata: ss.metadata,
            created: ss.created,
          };
        } catch (e) {
          stripeSessions[s.stripe_session_id] = {
            error: e instanceof Error ? e.message : "stripe lookup failed",
          };
        }
      }
    }

    // Strip very large fields for the response
    const trimmed = sessions.map((s) => ({
      ...s,
      patient_image_base64: s.patient_image_base64 ? `[${(s.patient_image_base64 as string).length} chars]` : null,
      conversation_transcript_len: (s.conversation_transcript ?? "").length,
      conversation_transcript: undefined,
    }));

    return new Response(
      JSON.stringify({
        ok: true,
        admin: email,
        query: { id: id ?? null, limit },
        count: sessions.length,
        sessions: trimmed,
        stripe: stripeSessions,
        functionLogsHint:
          "View detailed traces in Lovable Cloud → Edge Functions logs for: send-booking-email, create-consultation-payment, verify-payment, send-meeting-link-email, send-doctor-report. Search by confirmation_id or stripe_session_id.",
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (error) {
    console.error("admin-booking-trace error:", error);
    return new Response(
      JSON.stringify({
        ok: false,
        error: error instanceof Error ? error.message : "Unknown error",
      }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  }
});
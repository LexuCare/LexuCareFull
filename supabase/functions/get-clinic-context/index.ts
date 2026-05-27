// Public endpoint — returns clinic context (doctors, services, slots, prompt)
// for the embedded AI avatar on a clinic's website. No auth required.
//
// Edge-cached for 60s via Cache-Control. Shares in-memory clinic loader with
// get-realtime-token so token mint reuses warm DB results.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.45.0";
import { jsonResponse, handleOptions } from "../_shared/cors.ts";
import { loggerFor } from "../_shared/logger.ts";
import { loadClinicContext } from "../_shared/clinic-context-loader.ts";

Deno.serve(async (req) => {
  const preflight = handleOptions(req);
  if (preflight) return preflight;

  const log = loggerFor("get-clinic-context", req);

  try {
    const url = new URL(req.url);
    const clinicId =
      url.searchParams.get("clinicId") ??
      url.searchParams.get("clinic") ??
      (req.method === "POST" ? (await req.json().catch(() => ({})))?.clinicId : null);

    if (!clinicId || typeof clinicId !== "string") {
      return jsonResponse({ error: "clinicId required" }, 400);
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const ctx = await loadClinicContext(supabase, clinicId);
    if (!ctx) {
      log.warn("clinic_not_found", { clinic_id: clinicId });
      return jsonResponse({ error: "Clinic not found" }, 404);
    }

    return jsonResponse(
      {
        clinicId: ctx.clinicId,
        clinicName: ctx.clinicName,
        doctors: ctx.doctors,
        services: ctx.services,
        customPrompt: ctx.customPrompt ?? null,
      },
      200,
      { "Cache-Control": "public, s-maxage=60, stale-while-revalidate=120" },
    );
  } catch (e) {
    log.error("uncaught", { err: e instanceof Error ? e.message : String(e) });
    return jsonResponse({ error: e instanceof Error ? e.message : String(e) }, 500);
  }
});

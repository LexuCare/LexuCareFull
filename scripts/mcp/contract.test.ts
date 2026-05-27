/**
 * LexuCare MCP contract + golden-path tests.
 *
 * Run (live Supabase):
 *   LEXUCARE_MCP_URL=https://<project>.supabase.co/functions/v1/mcp \
 *   LEXUCARE_MCP_API_KEY=lxc_live_... \
 *   npm run test:mcp
 *
 * Optional:
 *   LEXUCARE_MCP_CLINIC_ID=11111111-1111-4111-8111-111111111111
 *   LEXUCARE_MCP_SKIP_BOOKING=1   — read-only suite (no book/cancel)
 */
import { describe, it, expect, beforeAll } from "vitest";
import { LexuCareMcpClient } from "./client";
import { DEMO_CLINIC_ID, loadMcpTestEnv } from "./config";

const env = loadMcpTestEnv();
const describeLive = env ? describe : describe.skip;

const EXPECTED_TOOLS = [
  "search_clinics",
  "list_services",
  "list_available_slots",
  "book_appointment",
  "get_appointment",
  "cancel_appointment",
] as const;

describeLive("LexuCare MCP — live contract", () => {
  const cfg = env!;
  let anon: LexuCareMcpClient;
  let authed: LexuCareMcpClient | null = null;

  beforeAll(async () => {
    anon = new LexuCareMcpClient(cfg.baseUrl);
    if (cfg.apiKey) {
      authed = new LexuCareMcpClient(cfg.baseUrl, cfg.apiKey);
    }
  });

  it("GET discovery document lists all tools", async () => {
    const doc = await anon.getDiscovery();
    expect(doc.protocol).toBe("mcp");
    expect(doc.serverInfo.name).toBe("lexucare-mcp");
    const names = doc.tools.map((t) => t.name).sort();
    expect(names).toEqual([...EXPECTED_TOOLS].sort());
  });

  it("initialize → ping → tools/list", async () => {
    const init = await anon.initialize();
    expect(init).toBeTruthy();

    await anon.ping();

    const tools = await anon.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([...EXPECTED_TOOLS].sort());
    for (const name of EXPECTED_TOOLS) {
      const tool = tools.find((t) => t.name === name);
      expect(tool?.description?.length ?? 0).toBeGreaterThan(10);
    }
  });

  it("search_clinics (anonymous read)", async () => {
    await anon.initialize();
    const out = await anon.callTool("search_clinics", { query: "LexuCare", limit: 5 });
    expect(out.isError).not.toBe(true);
    const data = anon.parseStructured<{ results: Array<{ clinic_id: string; name: string }> }>(out);
    expect(Array.isArray(data.results)).toBe(true);
  });

  it("list_services for demo clinic", async () => {
    await anon.initialize();
    const out = await anon.callTool("list_services", { clinic_id: cfg.clinicId });
    expect(out.isError).not.toBe(true);
    const data = anon.parseStructured<{
      clinic_id: string;
      clinic_name: string;
      services: Array<{ name: string; price_eur: number }>;
    }>(out);
    expect(data.clinic_id).toBe(cfg.clinicId);
    expect(data.services.length).toBeGreaterThan(0);
    expect(data.services[0].name.length).toBeGreaterThan(0);
  });

  it("list_available_slots for demo clinic", async () => {
    await anon.initialize();
    const out = await anon.callTool("list_available_slots", {
      clinic_id: cfg.clinicId,
      max_slots: 5,
    });
    expect(out.isError).not.toBe(true);
    const data = anon.parseStructured<{
      clinic_id: string;
      slots: Array<{ doctor_name: string; slot_iso: string; slot_label: string }>;
    }>(out);
    expect(data.clinic_id).toBe(cfg.clinicId);
    expect(Array.isArray(data.slots)).toBe(true);
  });

  it("book_appointment without API key is rejected", async () => {
    await anon.initialize();
    const out = await anon.callTool("book_appointment", {
      clinic_id: cfg.clinicId,
      service_name: "General Consultation",
      doctor_name: "Dr. Test",
      slot: new Date(Date.now() + 86400000).toISOString(),
      patient_name: "MCP Test",
      patient_email: "mcp-anon-test@example.com",
    });
    expect(out.isError).toBe(true);
    expect(out.content[0]?.text.toLowerCase()).toMatch(/api key|unauthor|booking\.write/);
  });

  describe("authenticated booking golden path", () => {
    it("books, idempotency retries, lookup, cancel", async () => {
      if (cfg.skipBooking || !cfg.apiKey || !authed) return;

      await authed.initialize();

      const servicesOut = await authed.callTool("list_services", { clinic_id: cfg.clinicId });
      const services = authed.parseStructured<{ services: Array<{ name: string }> }>(servicesOut);

      const slotsOut = await authed.callTool("list_available_slots", {
        clinic_id: cfg.clinicId,
        max_slots: 3,
      });
      const slots = authed.parseStructured<{
        slots: Array<{ doctor_name: string; slot_iso: string }>;
      }>(slotsOut);

      if (slots.slots.length === 0) {
        console.warn("[mcp-test] No slots available — skipping booking assertions");
        return;
      }

      const slot = slots.slots[0];
      const serviceName = services.services[0]?.name;
      expect(serviceName).toBeTruthy();

      const email = `mcp-contract-${Date.now()}@example.com`;
      const idempotencyKey = `mcp-test-${Date.now()}`;

      const bookArgs = {
        clinic_id: cfg.clinicId,
        service_name: serviceName,
        doctor_name: slot.doctor_name,
        slot: slot.slot_iso,
        patient_name: "MCP Contract Test",
        patient_email: email,
        symptoms: "Automated MCP contract test",
        idempotency_key: idempotencyKey,
        language: "en",
        ai_client: "lexucare-mcp-contract-test",
      };

      const book1 = await authed.callTool("book_appointment", bookArgs);
      expect(book1.isError).not.toBe(true);
      const created = authed.parseStructured<{
        success: boolean;
        confirmation_id: string;
        reused?: boolean;
      }>(book1);
      expect(created.success).toBe(true);
      expect(created.confirmation_id).toMatch(/^LXC-/);
      expect(created.reused).not.toBe(true);

      const book2 = await authed.callTool("book_appointment", bookArgs);
      const reused = authed.parseStructured<{ success: boolean; reused?: boolean; confirmation_id: string }>(
        book2,
      );
      expect(reused.success).toBe(true);
      expect(reused.reused).toBe(true);
      expect(reused.confirmation_id).toBe(created.confirmation_id);

      const lookup = await anon.callTool("get_appointment", {
        confirmation_id: created.confirmation_id,
        patient_email: email,
      });
      expect(lookup.isError).not.toBe(true);
      const appt = anon.parseStructured<{ confirmation_id: string; status: string }>(lookup);
      expect(appt.confirmation_id).toBe(created.confirmation_id);

      const cancel = await anon.callTool("cancel_appointment", {
        confirmation_id: created.confirmation_id,
        patient_email: email,
        reason: "MCP contract test cleanup",
      });
      expect(cancel.isError).not.toBe(true);
      const cancelled = anon.parseStructured<{ success: boolean; status: string }>(cancel);
      expect(cancelled.success).toBe(true);
      expect(cancelled.status).toBe("cancelled");
    });
  });
});

describe("LexuCare MCP — config guard", () => {
  it("documents required env when live URL is unset", () => {
    if (env) {
      expect(env.baseUrl).toContain("/functions/v1/mcp");
      return;
    }
    expect(process.env.LEXUCARE_MCP_URL ?? "").toBe("");
  });

  it("demo clinic id is stable for docs and seeds", () => {
    expect(DEMO_CLINIC_ID).toBe("11111111-1111-4111-8111-111111111111");
  });
});

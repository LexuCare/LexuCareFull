/** Demo clinic seeded by scripts/seed-demo-clinic.sql */
export const DEMO_CLINIC_ID = "11111111-1111-4111-8111-111111111111";

export const MCP_PROTOCOL_VERSION = "2025-06-18";

export interface McpTestEnv {
  baseUrl: string;
  apiKey: string | null;
  clinicId: string;
  skipBooking: boolean;
}

export const loadMcpTestEnv = (): McpTestEnv | null => {
  const baseUrl = (process.env.LEXUCARE_MCP_URL ?? "").replace(/\/$/, "");
  if (!baseUrl) return null;

  return {
    baseUrl,
    apiKey: process.env.LEXUCARE_MCP_API_KEY?.trim() || null,
    clinicId: process.env.LEXUCARE_MCP_CLINIC_ID?.trim() || DEMO_CLINIC_ID,
    skipBooking: process.env.LEXUCARE_MCP_SKIP_BOOKING === "1",
  };
};

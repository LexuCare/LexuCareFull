import { describe, it, expect, beforeEach } from "vitest";
import {
  clearPrefetchedToken,
  consumePrefetchedToken,
  parseTokenResponse,
  storePrefetchedToken,
} from "./realtime-prefetch-cache";

describe("realtime-prefetch-cache", () => {
  beforeEach(() => {
    clearPrefetchedToken();
  });

  it("stores and consumes token for matching session", () => {
    storePrefetchedToken(
      { value: "ek_test", session_id: "sess-a", expires_at: 999999 },
      "sess-a",
    );
    const hit = consumePrefetchedToken("sess-a");
    expect(hit?.value).toBe("ek_test");
    expect(consumePrefetchedToken("sess-a")).toBeNull();
  });

  it("rejects mismatched session id", () => {
    storePrefetchedToken({ value: "ek_test" }, "sess-b");
    expect(consumePrefetchedToken("sess-a")).toBeNull();
  });

  it("parses client_secret shape", () => {
    const parsed = parseTokenResponse(
      { client_secret: { value: "ek_x", expires_at: 1 }, session_id: "s1" },
      "s1",
    );
    expect(parsed?.value).toBe("ek_x");
  });
});

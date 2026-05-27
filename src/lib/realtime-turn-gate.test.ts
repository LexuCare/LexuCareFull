import { describe, expect, it } from "vitest";
import { assistantExpectsReply, classifyPatientWait, buildSpokenSilenceInstructions, pickSpokenSilencePhrase, isSilencePhrase } from "./silence-nudge";
import {
  evaluateUserTranscript,
  extractEmail,
  inferAwaitingFromAssistant,
  extractNameCandidate,
  isEchoRejection,
  isHallucinatedForDuration,
  isForegroundSpeech,
} from "./realtime-turn-gate";

describe("realtime-turn-gate", () => {
  const embed = { embedMode: true, awaiting: null as const, msSinceAssistantDone: 5000 };

  it("blocks whisper hallucinations", () => {
    expect(evaluateUserTranscript("thank you for watching", embed).respond).toBe(false);
    expect(evaluateUserTranscript("give me", embed).respond).toBe(false);
    expect(evaluateUserTranscript("ok", embed).respond).toBe(false);
    expect(evaluateUserTranscript("Let me know.", embed).respond).toBe(false);
  });

  it("blocks assistant echo transcriptions", () => {
    const echo = evaluateUserTranscript(
      "Hello, this is the front desk at Natural English Clinic. How can I help you today?",
      {
        embedMode: true,
        awaiting: null,
        msSinceAssistantDone: 200,
        assistantSpeaking: false,
        recentAssistantText: "Hi, LexuCare Demo Clinic. How can I help you today?",
      },
    );
    expect(echo.respond).toBe(false);
    expect(echo.showInChat).toBe(false);
    expect(echo.reason).toBe("assistant_echo");
  });

  it("allows a real barge-in but suppresses echo/blips while assistant is speaking", () => {
    // Substantial, non-echo speech while Emily talks = real interruption → allow.
    const bargeIn = evaluateUserTranscript("I need an appointment", {
      embedMode: true,
      awaiting: null,
      assistantSpeaking: true,
      msSinceAssistantDone: 0,
    });
    expect(bargeIn.respond).toBe(true);
    // Echo of Emily's own words while she talks = suppress.
    const echo = evaluateUserTranscript("how can I help you today", {
      embedMode: true,
      awaiting: null,
      assistantSpeaking: true,
      recentAssistantText: "How can I help you today?",
      msSinceAssistantDone: 0,
    });
    expect(echo.respond).toBe(false);
    // Short blip / backchannel while talking = suppress.
    const blip = evaluateUserTranscript("yeah ok", {
      embedMode: true,
      awaiting: null,
      assistantSpeaking: true,
      msSinceAssistantDone: 0,
    });
    expect(blip.respond).toBe(false);
  });

  it("allows real answers", () => {
    expect(evaluateUserTranscript("I have a rash on my arm", embed).respond).toBe(true);
    expect(evaluateUserTranscript("yes", { ...embed, awaiting: "confirmation" }).respond).toBe(true);
  });

  it("blocks backchannels when awaiting an answer", () => {
    const r = evaluateUserTranscript("yeah", { ...embed, awaiting: "answer" });
    expect(r.respond).toBe(false);
  });

  it("requires email when awaiting email", () => {
    expect(
      evaluateUserTranscript("john@gmail.com", { ...embed, awaiting: "email" }).respond,
    ).toBe(true);
    expect(evaluateUserTranscript("uh", { ...embed, awaiting: "email" }).respond).toBe(false);
  });

  it("infers awaiting slot from assistant question", () => {
    expect(inferAwaitingFromAssistant("Which time works for you?")).toBe("slot");
    expect(
      inferAwaitingFromAssistant("Dr. Angela Williams has 9:30 or 10:00 available. Which time works for you?"),
    ).toBe("slot");
    expect(inferAwaitingFromAssistant("Alright, let's line up a slot with the right specialist for you.")).toBe("slot");
    expect(inferAwaitingFromAssistant("I can't offer times yet. How long have you had these symptoms?")).toBe("answer");
    expect(inferAwaitingFromAssistant("What's your name and email?")).toBe("email");
  });

  it("gates turn during slot state", () => {
    const slotState = { ...embed, awaiting: "slot" as const };
    // Backchannels are blocked
    expect(evaluateUserTranscript("yeah", slotState).respond).toBe(false);
    expect(evaluateUserTranscript("ok", slotState).respond).toBe(false);
    expect(evaluateUserTranscript("uh-huh", slotState).respond).toBe(false);
    // Unrelated short single-words are blocked
    expect(evaluateUserTranscript("hello", slotState).respond).toBe(false);
    // Correct slot selection is allowed
    expect(evaluateUserTranscript("9:30 works", slotState).respond).toBe(true);
    expect(evaluateUserTranscript("at 10:00", slotState).respond).toBe(true);
    // Substantial questions or comments are allowed
    expect(evaluateUserTranscript("who is the doctor?", slotState).respond).toBe(true);
  });

  it("extracts email", () => {
    expect(extractEmail("my email is jane.doe@gmail.com thanks")).toBe("jane.doe@gmail.com");
  });

  it("drops ASR hallucinations from too-short speech, never real speech", () => {
    // The reported bug: 8-word medical phrase from a ~1.3s echo blip (no real speech).
    expect(isHallucinatedForDuration("I have a sharp pain in my chest.", 1300)).toBe(true);
    // Pure silence / very short noise → hallucination.
    expect(isHallucinatedForDuration("My stomach has been hurting for days", 1000)).toBe(true);
    // A real patient saying the same 8 words takes ~3s of speech → measured ~3.8s → KEEP.
    expect(isHallucinatedForDuration("I have a sharp pain in my chest.", 3800)).toBe(false);
    // Short answers are never blocked, regardless of duration.
    expect(isHallucinatedForDuration("9:30 works", 500)).toBe(false);
    expect(isHallucinatedForDuration("yes", 200)).toBe(false);
    // Unknown duration → don't block here (defer to the text gate).
    expect(isHallucinatedForDuration("I have a sharp pain in my chest.", undefined)).toBe(false);
    expect(isHallucinatedForDuration("I have a sharp pain in my chest.", 0)).toBe(false);
  });

  it("suppresses faint background speech but never a real (loud) patient turn", () => {
    // Patient speaking INTO the device in a quiet room → loud, well above ambient → KEEP.
    expect(isForegroundSpeech(0.12, 0.004)).toBe(true);
    // Soft-spoken patient in a quiet room → low absolute but stands well above ambient → KEEP.
    expect(isForegroundSpeech(0.02, 0.003)).toBe(true);
    // TV / people across the room → faint at the mic → DROP (the reported phantom bubble).
    expect(isForegroundSpeech(0.008, 0.004)).toBe(false);
    // Mid-level audio in a noisy room that does NOT rise above ambient → background → DROP.
    expect(isForegroundSpeech(0.03, 0.02)).toBe(false);
    // Mid-level audio that clearly rises above ambient → foreground → KEEP.
    expect(isForegroundSpeech(0.03, 0.005)).toBe(true);
    // Clearly loud always wins, even in a loud room (real barge-in into the mic).
    expect(isForegroundSpeech(0.09, 0.05)).toBe(true);
    // FAIL-OPEN: no/implausible measurement or no ambient baseline yet → never drop.
    expect(isForegroundSpeech(0, 0.004)).toBe(true);
    expect(isForegroundSpeech(NaN, 0.004)).toBe(true);
    expect(isForegroundSpeech(-1, 0.004)).toBe(true);
    expect(isForegroundSpeech(0.03, 0)).toBe(true);
  });

  it("flags echo rejections so Emily is never cut off on her own voice", () => {
    // Echo of Emily's voice while she's mid-sentence must NOT interrupt her.
    // (recentAssistantText is always populated while she speaks in real use.)
    const echo = evaluateUserTranscript("How can I help you today?", {
      embedMode: true,
      awaiting: null,
      assistantSpeaking: true,
      recentAssistantText: "How can I help you today?",
      msSinceAssistantDone: 0,
    });
    expect(echo.respond).toBe(false);
    expect(isEchoRejection(echo.reason)).toBe(true);
    expect(isEchoRejection("assistant_echo")).toBe(true);
    // A real-but-insufficient answer (e.g. backchannel) is NOT echo — different handling.
    expect(isEchoRejection("backchannel")).toBe(false);
    expect(isEchoRejection("empty")).toBe(false);
  });

  it("detects when assistant expects a reply", () => {
    expect(assistantExpectsReply("What's your name?")).toBe(true);
    expect(assistantExpectsReply("Your payment link is on the way.")).toBe(false);
    expect(classifyPatientWait("Which time works for you?")).toBe("slot");
  });

  it("rotates spoken silence phrases", () => {
    expect(pickSpokenSilencePhrase("en", 0)).toContain("No rush");
    expect(pickSpokenSilencePhrase("en", 1)).not.toBe(pickSpokenSilencePhrase("en", 0));
    expect(buildSpokenSilenceInstructions("Hello")).toContain("Do not call any tools");
    expect(isSilencePhrase("Take your time — I'm listening.")).toBe(true);
    expect(isSilencePhrase("  No rush — I'm still right here whenever you're ready.  ")).toBe(true);
    expect(isSilencePhrase("Без спешки — я слушаю.")).toBe(true);
    expect(isSilencePhrase("What's your name?")).toBe(false);
  });

  it("extracts names correctly and avoids symptom collisions", () => {
    // 1. Should not extract symptom phrases as names
    expect(extractNameCandidate("I have back pain")).toBeNull();
    expect(extractNameCandidate("for three days")).toBeNull();
    expect(extractNameCandidate("headache")).toBeNull();
    expect(extractNameCandidate("severe pain", "name")).toBeNull();
    
    // 2. Explicit introductions should work
    expect(extractNameCandidate("my name is John Doe")).toBe("John Doe");
    expect(extractNameCandidate("I am Alice")).toBe("Alice");
    
    // 3. Regular names without intro should work ONLY if awaiting='name'
    expect(extractNameCandidate("Sarah Smith")).toBeNull(); 
    expect(extractNameCandidate("Sarah Smith", "name")).toBe("Sarah Smith");

    // 4. Numbers should be blocked
    expect(extractNameCandidate("4 days")).toBeNull();
    expect(extractNameCandidate("3")).toBeNull();
    expect(extractNameCandidate("2 weeks")).toBeNull();
  });
});

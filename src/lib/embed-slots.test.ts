import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  extractTimeHintsFromText,
  extractDoctorNameFromText,
  pickSlotIndex,
  sameSlotOptions,
  slotLabelMatchesTime,
  splitSlotDisplay,
  tryMatchOfferedSlot,
} from "./embed-slot-matching";
import { collectSlotRefreshOpts, fetchLiveSlots } from "./embed-slots";

const { invoke } = vi.hoisted(() => ({
  invoke: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: {
      invoke,
    },
  },
}));

describe("embed-slots matching", () => {
  beforeEach(() => {
    invoke.mockReset();
  });

  const labels = ["Fri, May 22, 09:00", "Fri, May 22, 09:30", "Fri, May 22, 10:00"];

  it("matches 9:30 in slot labels", () => {
    expect(slotLabelMatchesTime("Fri, May 22, 09:30", "9:30")).toBe(true);
    expect(slotLabelMatchesTime("Fri, May 22, 09:00", "9:30")).toBe(false);
  });

  it("picks 9:30 index when hinted", () => {
    expect(pickSlotIndex(labels, { slotTimes: ["9:30"] })).toBe(1);
    expect(pickSlotIndex(labels, { slotTimes: ["9:00"] })).toBe(0);
  });

  it("defaults to first slot without hints", () => {
    expect(pickSlotIndex(labels)).toBe(0);
  });

  it("extracts time from speech", () => {
    expect(extractTimeHintsFromText("I want a 9.30 appointment")).toContain("09:30");
    expect(extractTimeHintsFromText("still showing 9 o'clock but 9:30 works")).toContain("09:30");
  });

  it("splits slot label into date and time", () => {
    const fromLabel = splitSlotDisplay("Fri, May 22, 09:30");
    expect(fromLabel.time).toBe("09:30");
    expect(fromLabel.date).toContain("May");
    // Must not shift via UTC iso (09:00 UTC would become 12:00 in UTC+3)
    const fromLabelNine = splitSlotDisplay("Fri, May 22, 09:00", "2026-05-22T09:00:00.000Z");
    expect(fromLabelNine.time).toBe("09:00");
  });

  it("extracts doctor name from assistant message", () => {
    const name = extractDoctorNameFromText(
      "Dr. Lars Eriksen has slots at 9:00 and 9:30",
      ["Dr. Henrik Lindqvist", "Dr. Lars Eriksen"],
    );
    expect(name).toBe("Dr. Lars Eriksen");
  });

  it("matches offered slot from patient speech", () => {
    const slots = [
      { doctorName: "Dr. A", slotLabel: "Fri, May 22, 09:00", slotIso: "a" },
      { doctorName: "Dr. A", slotLabel: "Fri, May 22, 09:30", slotIso: "b" },
    ];
    expect(tryMatchOfferedSlot(slots, "9:30 please")?.slotIso).toBe("b");
    expect(tryMatchOfferedSlot(slots, "morning works")).toBeNull();
    expect(tryMatchOfferedSlot(slots, "10:30 please")).toBeNull();
  });

  it("detects unchanged slot lists", () => {
    const a = [{ doctorName: "Dr. A", slotIso: "1" }];
    const b = [{ doctorName: "Dr. A", slotIso: "1" }];
    expect(sameSlotOptions(a, b)).toBe(true);
    expect(sameSlotOptions(a, [{ doctorName: "Dr. A", slotIso: "2" }])).toBe(false);
  });

  it("uses database slots as source of truth for a selected doctor", async () => {
    invoke.mockResolvedValueOnce({
      data: {
        clinicName: "MediCore Health",
        services: [{ name: "Neurology Consultation", price: "50" }],
        doctors: [
          {
            name: "Dr. Lars Eriksen",
            specialty: "Neurologist",
            upcomingSlots: ["Mon, May 25, 13:00", "Mon, May 25, 13:30", "Mon, May 25, 14:00"],
            upcomingSlotsIso: ["slot-1", "slot-2", "slot-3"],
          },
        ],
      },
      error: null,
    });

    const slots = await fetchLiveSlots("clinic-1", {
      doctorName: "Dr. Lars Eriksen",
      maxSlots: 3,
      slotTimes: ["13:00"],
    });

    expect(slots.map((s) => s.slotLabel)).toEqual([
      "Mon, May 25, 13:00",
      "Mon, May 25, 13:30",
      "Mon, May 25, 14:00",
    ]);
  });

  it("deduplicates database slots before rendering cards", async () => {
    invoke.mockResolvedValueOnce({
      data: {
        clinicName: "MediCore Health",
        services: [{ name: "Neurology Consultation", price: "50" }],
        doctors: [
          {
            name: "Dr. Lars Eriksen",
            specialty: "Neurologist",
            upcomingSlots: ["Mon, May 25, 13:00", "Mon, May 25, 13:00", "Mon, May 25, 13:30"],
            upcomingSlotsIso: ["slot-1", "slot-1", "slot-2"],
          },
        ],
      },
      error: null,
    });

    const slots = await fetchLiveSlots("clinic-1", {
      doctorName: "Dr. Lars Eriksen",
      maxSlots: 3,
    });

    expect(slots.map((s) => s.slotIso)).toEqual(["slot-1", "slot-2"]);
  });

  it("does not pass spoken times back as display filters", () => {
    const opts = collectSlotRefreshOpts(
      "Available times are Monday at 13:00, 13:30, or 14:00.",
      ["Dr. Lars Eriksen"],
      { doctorName: "Dr. Lars Eriksen", maxSlots: 3 },
    );

    expect(opts.doctorName).toBe("Dr. Lars Eriksen");
    expect(opts.maxSlots).toBe(3);
    expect(opts.slotTimes).toBeUndefined();
  });
});

import { describe, it, expect } from "vitest";
import {
  classifyUrgency,
  buildRedFlags,
  buildDoctorReportPreview,
} from "./clinical-preview";

describe("clinical-preview", () => {
  it("classifies emergency symptoms", () => {
    const r = classifyUrgency("severe chest pain and difficulty breathing");
    expect(r.level).toBe("EMERGENCY");
  });

  it("classifies routine symptoms", () => {
    const r = classifyUrgency("annual checkup");
    expect(r.level).toBe("ROUTINE");
  });

  it("builds doctor report preview", () => {
    const report = buildDoctorReportPreview({
      symptoms: "rash on arm for 3 days",
      userMessages: ["I have a rash on my arm", "about three days"],
      doctorName: "Dr. Smith",
      doctorTitle: "Dermatology",
      serviceName: "Consultation",
      slotLabel: "Mon 10:00",
      patientName: "Jane",
    });
    expect(report.suggestedDoctor).toBe("Dr. Smith");
    expect(report.chiefComplaint.length).toBeGreaterThan(5);
    expect(report.redFlags.length).toBeGreaterThan(0);
  });

  it("flags infection in red flags", () => {
    const flags = buildRedFlags("pus discharge from wound");
    expect(flags.find((f) => f.flag.includes("infection"))?.present).toBe(true);
  });
});

export type BookingStage = "idle" | "validating" | "recording" | "email" | "confirmed" | "error";

const STAGES: Array<{ key: BookingStage; label: string }> = [
  { key: "validating", label: "Checking details" },
  { key: "recording", label: "Reserving slot" },
  { key: "email", label: "Sending confirmation" },
  { key: "confirmed", label: "Confirmed" },
];

interface BookingProgressProps {
  stage: BookingStage;
}

export function BookingProgress({ stage }: BookingProgressProps) {
  if (stage === "idle" || stage === "error") return null;

  const activeIdx = STAGES.findIndex((s) => s.key === stage);

  return (
    <div
      className="px-2 pt-1.5 pb-0.5 shrink-0"
      role="status"
      aria-live="polite"
      aria-label="Booking in progress"
    >
      <div className="p-2 rounded-lg border border-primary/20 bg-primary/5">
      <p className="text-[11px] font-semibold text-primary mb-1.5">Booking your appointment…</p>
      <div className="space-y-1.5">
        {STAGES.map((s, i) => {
          const done = activeIdx > i || stage === "confirmed";
          const active = s.key === stage;
          return (
            <div key={s.key} className="flex items-center gap-1.5">
              <span
                className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[9px] font-bold transition-colors ${
                  done
                    ? "bg-primary text-primary-foreground"
                    : active
                      ? "bg-primary/20 text-primary ring-1 ring-primary/30"
                      : "bg-muted text-muted-foreground"
                }`}
              >
                {done ? "✓" : i + 1}
              </span>
              <span
                className={`text-[10px] ${
                  done || active ? "font-medium text-foreground" : "text-muted-foreground"
                }`}
              >
                {s.label}
                {active && !done && (
                  <span className="ml-1 inline-block h-2.5 w-2.5 animate-spin rounded-full border border-primary border-t-transparent align-middle" />
                )}
              </span>
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
}

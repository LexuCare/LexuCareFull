import { Clock, Stethoscope } from "lucide-react";
import type { SlotOption } from "@/lib/embed-slots";

interface SlotPickerProps {
  slots: SlotOption[];
  selectedIso?: string | null;
  onSelect: (slot: SlotOption) => void;
  loading?: boolean;
}

export function SlotPicker({ slots, selectedIso, onSelect, loading }: SlotPickerProps) {
  if (loading) {
    return (
      <div className="mx-3 mt-1 p-3 rounded-xl border border-border bg-muted/30 shrink-0">
        <p className="text-xs text-muted-foreground animate-pulse">Loading available times…</p>
      </div>
    );
  }

  if (slots.length === 0) return null;

  return (
    <div className="mx-3 mt-1 shrink-0" role="group" aria-label="Available appointment times">
      <p className="text-[11px] font-medium text-muted-foreground mb-1.5 px-0.5">
        Tap a time or say it aloud
      </p>
      <div className="flex flex-col gap-1.5">
        {slots.map((slot) => {
          const selected = selectedIso === slot.slotIso;
          return (
            <button
              key={`${slot.doctorName}-${slot.slotIso}`}
              type="button"
              onClick={() => onSelect(slot)}
              className={`flex items-start gap-2.5 w-full text-left p-2.5 rounded-xl border transition-all duration-200 ${
                selected
                  ? "border-primary bg-primary/10 ring-1 ring-primary/30"
                  : "border-border bg-card hover:border-primary/40 hover:bg-primary/5"
              }`}
            >
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                  selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                }`}
              >
                <Clock className="w-4 h-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-foreground leading-tight">
                  {slot.slotLabel}
                </span>
                <span className="flex items-center gap-1 mt-0.5 text-xs text-muted-foreground">
                  <Stethoscope className="w-3 h-3 shrink-0" />
                  {slot.doctorName}
                  {slot.priceEur != null && (
                    <span className="ml-auto font-medium text-primary">€{slot.priceEur}</span>
                  )}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

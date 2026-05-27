import { CalendarDays, CheckCircle2, Clock, Stethoscope } from "lucide-react";
import { doctorInitials, type SlotOption } from "@/lib/embed-slots";
import { splitSlotDisplay } from "@/lib/embed-slot-matching";

interface DoctorSlotCardsProps {
  slots: SlotOption[];
  selectedIso?: string | null;
  onSelect: (slot: SlotOption) => void;
  loading?: boolean;
}

export function DoctorSlotCards({ slots, selectedIso, onSelect, loading }: DoctorSlotCardsProps) {
  if (loading && slots.length === 0) {
    return (
      <div className="border-t border-white/10 bg-slate-950/70 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-300">
              Available appointments
            </p>
            <p className="text-xs text-slate-400">Checking the clinic calendar…</p>
          </div>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="h-[118px] rounded-lg border border-white/10 bg-white/[0.04] animate-pulse"
            />
          ))}
        </div>
      </div>
    );
  }

  if (slots.length === 0) return null;

  return (
    <div className="border-t border-white/10 bg-slate-950/80 p-4" role="group" aria-label="Choose a doctor and time">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-300">
            Available appointments
          </p>
          <p className="mt-0.5 text-xs text-slate-400">Choose a time to continue booking.</p>
        </div>
        <span className="rounded-full border border-cyan-400/25 bg-cyan-400/10 px-2.5 py-1 text-[11px] font-semibold text-cyan-200">
          {slots.length} options
        </span>
      </div>

      <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-2.5">
        {slots.map((slot) => {
          const selected = selectedIso === slot.slotIso;
          const { date, time } = splitSlotDisplay(slot.slotLabel, slot.slotIso);
          return (
            <button
              key={`${slot.doctorName}-${slot.slotIso}`}
              type="button"
              onClick={() => onSelect(slot)}
              className={`group relative min-h-[128px] rounded-lg border p-3 text-left transition-all duration-200 ${
                selected
                  ? "border-cyan-300 bg-cyan-400/12 shadow-[0_0_0_1px_rgba(103,232,249,0.25),0_12px_30px_-18px_rgba(34,211,238,0.65)]"
                  : "border-white/10 bg-white/[0.055] hover:border-cyan-300/55 hover:bg-white/[0.08]"
              }`}
            >
              {selected && (
                <CheckCircle2 className="absolute right-2.5 top-2.5 h-4 w-4 text-cyan-200" />
              )}

              <div className="mb-3 flex items-start gap-2 pr-5">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                    selected
                      ? "bg-cyan-300 text-slate-950"
                      : "bg-slate-800 text-cyan-100 ring-1 ring-white/10"
                  }`}
                >
                  {doctorInitials(slot.doctorName)}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold leading-tight text-white line-clamp-2">
                    {slot.doctorName.replace(/^Dr\.\s*/i, "Dr. ")}
                  </span>
                  <span className="mt-1 flex items-center gap-1 text-[11px] text-slate-400 line-clamp-1">
                    <Stethoscope className="h-3 w-3 shrink-0" />
                    {slot.specialty}
                  </span>
                </span>
              </div>

              <div className={`rounded-md border px-3 py-2 ${selected ? "border-cyan-300/35 bg-cyan-300/10" : "border-white/10 bg-slate-950/45"}`}>
                <div className="flex items-center gap-2">
                  <Clock className={`h-4 w-4 shrink-0 ${selected ? "text-cyan-200" : "text-slate-400"}`} />
                  <span
                    className={`text-lg font-bold tabular-nums leading-none ${
                      selected ? "text-cyan-100" : "text-white"
                    }`}
                  >
                    {time || "—"}
                  </span>
                </div>
                <span className="mt-1.5 flex items-center gap-1.5 text-[11px] leading-tight text-slate-400">
                  <CalendarDays className="h-3 w-3 shrink-0" />
                  <span className="truncate">{date}</span>
                </span>
              </div>

              {slot.priceEur != null && (
                <span className="mt-2 block text-right text-xs font-semibold text-cyan-200">€{slot.priceEur}</span>
              )}
            </button>
          );
        })}
      </div>

      <p className="mt-3 text-center text-[11px] text-slate-500">Tap a card or say the time you prefer.</p>
    </div>
  );
}

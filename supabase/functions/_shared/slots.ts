// Slot generation utility shared by get-clinic-context and the MCP server.
// Computes the next N available slots per doctor from doctor_availability rows.

export interface AvailabilityWindow {
  doctor_id: string;
  day_of_week: number; // 0 = Sunday
  start_time: string; // "HH:MM:SS"
  end_time: string;
  slot_duration_minutes: number;
  is_active: boolean;
}

export interface SlotResult {
  iso: string; // ISO timestamp at start of slot
  label: string; // human readable "Mon Mar 11 · 10:00"
}

const pad = (n: number) => String(n).padStart(2, "0");

export const formatSlotLabel = (d: Date, locale = "en-US"): string =>
  d.toLocaleString(locale, {
    weekday: "short",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

export const generateSlotsForDoctor = (
  doctorId: string,
  windows: AvailabilityWindow[],
  options: {
    now?: Date;
    horizonDays?: number;
    maxSlots?: number;
    leadMinutes?: number;
    booked?: Set<string>; // ISO strings already taken
    locale?: string;
  } = {},
): SlotResult[] => {
  const now = options.now ?? new Date();
  const horizonDays = options.horizonDays ?? 14;
  const maxSlots = options.maxSlots ?? 8;
  const leadMinutes = options.leadMinutes ?? 30;
  const booked = options.booked ?? new Set<string>();
  const locale = options.locale ?? "en-US";

  const active = windows.filter(
    (w) => w.doctor_id === doctorId && w.is_active !== false,
  );
  if (active.length === 0) return [];

  const out: SlotResult[] = [];
  for (let dayOffset = 0; dayOffset < horizonDays && out.length < maxSlots; dayOffset++) {
    const day = new Date(now);
    day.setDate(day.getDate() + dayOffset);
    const dow = day.getDay();
    const dayWindows = active.filter((w) => w.day_of_week === dow);
    for (const w of dayWindows) {
      const [sh, sm] = String(w.start_time).split(":").map(Number);
      const [eh, em] = String(w.end_time).split(":").map(Number);
      const start = new Date(day);
      start.setHours(sh, sm ?? 0, 0, 0);
      const end = new Date(day);
      end.setHours(eh, em ?? 0, 0, 0);
      const step = (w.slot_duration_minutes || 30) * 60_000;
      for (let t = start.getTime(); t + step <= end.getTime() && out.length < maxSlots; t += step) {
        if (t < now.getTime() + leadMinutes * 60_000) continue;
        const d = new Date(t);
        const iso = d.toISOString();
        if (booked.has(iso)) continue;
        out.push({ iso, label: formatSlotLabel(d, locale) });
      }
    }
  }
  return out.sort((a, b) => a.iso.localeCompare(b.iso));
};

export const parseSlotLabelToISO = (
  label: string,
  fallbackDate?: Date,
): string | null => {
  // Try to detect an ISO string first.
  if (/^\d{4}-\d{2}-\d{2}T/.test(label)) {
    const d = new Date(label);
    if (!isNaN(d.getTime())) return d.toISOString();
  }
  // Patterns like "Mon Mar 11 · 10:00" or "Mon Mar 11, 10:00 AM".
  const m = label.match(
    /([A-Za-z]{3})\s+([A-Za-z]{3,9})\s+(\d{1,2})[^\d]+(\d{1,2}):(\d{2})\s*(AM|PM)?/i,
  );
  if (!m) return null;
  const [, , monthName, dayStr, hourStr, minStr, ap] = m;
  const months = [
    "jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec",
  ];
  const monthIdx = months.indexOf(monthName.slice(0, 3).toLowerCase());
  if (monthIdx === -1) return null;
  const now = fallbackDate ?? new Date();
  let hour = Number(hourStr);
  if (ap) {
    const upper = ap.toUpperCase();
    if (upper === "PM" && hour < 12) hour += 12;
    if (upper === "AM" && hour === 12) hour = 0;
  }
  const year = now.getFullYear();
  const d = new Date(year, monthIdx, Number(dayStr), hour, Number(minStr), 0, 0);
  // If the parsed date is in the past, bump to next year.
  if (d.getTime() < now.getTime() - 24 * 3600_000) d.setFullYear(year + 1);
  return d.toISOString();
};

export const isoToHumanLabel = formatSlotLabel;

export { pad };

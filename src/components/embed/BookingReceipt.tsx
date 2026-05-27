import { Calendar, CheckCircle2, Mail, User } from "lucide-react";
import { buildGoogleCalendarUrl } from "@/lib/clinical-preview";

export interface BookingReceiptInfo {
  confirmationId: string;
  doctorName: string;
  doctorTitle: string;
  slot: string;
  patientName: string;
  patientEmail: string;
  priceEur: number;
  serviceName: string;
  scheduledAt: string;
}

interface BookingReceiptProps {
  info: BookingReceiptInfo;
  clinicName?: string;
  hasVisual?: boolean;
}

export function BookingReceipt({ info, clinicName, hasVisual }: BookingReceiptProps) {
  return (
    <div className="p-1.5 pt-0.5" role="status" aria-live="polite">
      <div className="rounded-lg border border-emerald-500/30 bg-gradient-to-b from-emerald-50/80 to-card dark:from-emerald-950/20 dark:to-card overflow-hidden shadow-sm">
        <div className="px-2.5 py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 text-white shrink-0" />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-white leading-tight">Appointment confirmed</p>
            {clinicName && (
              <p className="text-[9px] text-white/80 truncate">{clinicName}</p>
            )}
          </div>
        </div>

        <div className="px-2.5 py-2 space-y-1.5">
          <div className="flex items-center justify-between gap-1.5">
            <span className="text-[9px] uppercase tracking-wider text-muted-foreground font-medium">
              Confirmation
            </span>
            <span className="text-[11px] font-mono font-bold text-emerald-700 dark:text-emerald-400">
              {info.confirmationId}
            </span>
          </div>

          <div className="rounded bg-muted/40 border border-border/50 px-2 py-1.5 space-y-0.5">
            <p className="text-xs font-semibold text-foreground">
              {info.doctorName}
              <span className="text-muted-foreground font-normal text-[10px]"> · {info.doctorTitle}</span>
            </p>
            <p className="text-[10px] text-foreground flex items-center gap-1">
              <Calendar className="w-3 h-3 text-primary shrink-0" />
              {info.slot}
            </p>
            <p className="text-[10px] text-muted-foreground">{info.serviceName}</p>
          </div>

          <div className="grid grid-cols-2 gap-1 text-[10px]">
            <div className="flex items-center gap-1 text-foreground min-w-0">
              <User className="w-3 h-3 text-muted-foreground shrink-0" />
              <span className="truncate">{info.patientName}</span>
            </div>
            <div className="flex items-center gap-1 text-foreground min-w-0 col-span-2 sm:col-span-1">
              <Mail className="w-3 h-3 text-muted-foreground shrink-0" />
              <span className="truncate">{info.patientEmail}</span>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-border/40">
            <span className="text-xs font-bold text-foreground">€{info.priceEur}</span>
            {hasVisual && (
              <span className="text-[9px] font-medium text-emerald-600 dark:text-emerald-400">Visual included</span>
            )}
          </div>

          <p className="text-[9px] text-muted-foreground leading-snug">
            Payment link sent to email. Check spam if not received in a minute.
          </p>

          <a
            href={buildGoogleCalendarUrl({
              title: `${info.serviceName} — ${info.doctorName}`,
              startIso: info.scheduledAt,
              details: `Confirmation: ${info.confirmationId}`,
            })}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1 w-full py-1 rounded-md bg-primary/10 text-primary text-[10px] font-semibold hover:bg-primary/15 transition-colors"
          >
            <Calendar className="w-2.5 h-2.5" />
            Add to Google Calendar
          </a>
        </div>
      </div>
    </div>
  );
}

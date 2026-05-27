import { AlertTriangle, Camera, FileText, Stethoscope } from "lucide-react";
import {
  type DoctorReportPreview,
  urgencyStyles,
} from "@/lib/clinical-preview";

interface DoctorReportPreviewCardProps {
  report: DoctorReportPreview;
}

export function DoctorReportPreviewCard({ report }: DoctorReportPreviewCardProps) {
  const style = urgencyStyles[report.urgency];
  const activeFlags = report.redFlags.filter((f) => f.present);

  return (
    <div className="px-1.5 pb-1.5 shrink-0">
      <div className="rounded-lg border border-border overflow-hidden shadow-sm">
        <div className="bg-gradient-to-r from-slate-800 to-slate-700 px-2 py-1 flex items-center gap-1.5">
          <FileText className="w-3 h-3 text-white/90" />
          <span className="text-[10px] font-semibold text-white">Doctor preview — before you arrive</span>
        </div>

        <div className="p-2 space-y-1.5 bg-card">
          <div className={`rounded border px-1.5 py-1 ${style.bg} ${style.border}`}>
            <p className={`text-[9px] font-bold uppercase tracking-wider ${style.text}`}>
              {report.urgencyLabel} · {report.urgencyReason}
            </p>
          </div>

          <div>
            <p className="text-[9px] font-semibold uppercase tracking-wider text-muted-foreground mb-0">
              Chief complaint
            </p>
            <p className="text-[11px] text-foreground leading-snug">{report.chiefComplaint}</p>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <div className="rounded bg-muted/50 p-1.5">
              <p className="text-[9px] text-muted-foreground mb-0 flex items-center gap-1">
                <Stethoscope className="w-2.5 h-2.5" /> Doctor
              </p>
              <p className="text-[11px] font-medium leading-tight">{report.suggestedDoctor}</p>
            </div>
            <div className="rounded bg-muted/50 p-1.5">
              <p className="text-[9px] text-muted-foreground mb-0">Service</p>
              <p className="text-[11px] font-medium leading-tight">{report.suggestedService}</p>
            </div>
          </div>

          {activeFlags.length > 0 && (
            <div className="flex flex-wrap gap-0.5">
              {activeFlags.map((f) => (
                <span
                  key={f.flag}
                  className="inline-flex items-center gap-0.5 text-[9px] font-medium px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                >
                  <AlertTriangle className="w-2.5 h-2.5" />
                  {f.flag}
                </span>
              ))}
            </div>
          )}

          {report.hasVisual && (
            <p className="text-[10px] text-emerald-700 dark:text-emerald-400 flex items-center gap-1 leading-tight">
              <Camera className="w-2.5 h-2.5" />
              Visual capture included
              {report.visualSummary && ` — ${report.visualSummary.slice(0, 60)}…`}
            </p>
          )}

          <p className="text-[9px] text-muted-foreground italic border-t border-border pt-1.5 leading-snug">
            "{report.transcriptExcerpt.slice(0, 100)}
            {report.transcriptExcerpt.length > 100 ? "…" : ""}"
          </p>
        </div>
      </div>
    </div>
  );
}

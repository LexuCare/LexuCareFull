import { useMemo, useState } from "react";
import { Slider } from "@/components/ui/slider";
import { TrendingUp, PhoneCall, Clock, UserCheck } from "lucide-react";
import { useTranslation } from "react-i18next";

const SliderRow = ({ label, value, suffix, min, max, step, onChange }: {
  label: string; value: number; suffix: string; min: number; max: number; step: number; onChange: (v: number) => void;
}) => (
  <div>
    <div className="flex justify-between text-sm mb-2">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-semibold text-foreground">{value}{suffix}</span>
    </div>
    <Slider value={[value]} min={min} max={max} step={step} onValueChange={(v) => onChange(v[0])} />
  </div>
);

const RoiCalculator = () => {
  const { t, i18n } = useTranslation();
  const localeMap: Record<string, string> = { en: "en-EU", de: "de-DE", fr: "fr-FR" };
  const fmt = (n: number) => new Intl.NumberFormat(localeMap[i18n.language?.slice(0, 2)] || "en-EU", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);
  const [visitorsPerDay, setVisitorsPerDay] = useState(80);
  const [missedRate, setMissedRate] = useState(60);
  const [callsPerDay, setCallsPerDay] = useState(40);
  const [missedCallRate, setMissedCallRate] = useState(35);
  const [noShowRate, setNoShowRate] = useState(15);
  const [avgTicket, setAvgTicket] = useState(80);

  const totals = useMemo(() => {
    const lostVisitors = visitorsPerDay * (missedRate / 100);
    const visitorBookings = lostVisitors * 0.35;
    const missedCalls = callsPerDay * (missedCallRate / 100);
    const callBookings = missedCalls * 0.9 * 0.45;
    const reducedNoShows = (visitorsPerDay * 0.15) * (noShowRate / 100) * 0.6;
    const dailyExtra = (visitorBookings + callBookings + reducedNoShows) * avgTicket;
    const monthly = dailyExtra * 22;
    const yearly = monthly * 12;
    const adminMinutesSaved = (callsPerDay * 0.85) * 5 * 22;
    const adminSavings = (adminMinutesSaved / 60) * 18;
    return {
      monthly, yearly,
      visitorRecovery: visitorBookings * avgTicket * 22,
      callRecovery: callBookings * avgTicket * 22,
      adminSavings,
    };
  }, [visitorsPerDay, missedRate, callsPerDay, missedCallRate, noShowRate, avgTicket]);

  return (
    <section id="roi" className="section-padding relative bg-secondary/20">
      <div className="container-tight">
        <div className="text-center max-w-3xl mx-auto mb-12">
          <span className="text-sm font-semibold text-primary uppercase tracking-wider">{t("roi.kicker")}</span>
          <h2 className="text-3xl md:text-5xl font-bold mt-3 mb-4">
            {t("roi.titleA")} <span className="text-gradient-animated">{t("roi.titleHighlight")}</span>{t("roi.titleB")}
          </h2>
        </div>

        <div className="grid lg:grid-cols-2 gap-8">
          <div className="card-elevated p-6 md:p-8 space-y-6">
            <SliderRow label={t("roi.labels.visitors")} value={visitorsPerDay} suffix="" min={0} max={500} step={5} onChange={setVisitorsPerDay} />
            <SliderRow label={t("roi.labels.missedRate")} value={missedRate} suffix="%" min={0} max={90} step={1} onChange={setMissedRate} />
            <SliderRow label={t("roi.labels.calls")} value={callsPerDay} suffix="" min={0} max={300} step={5} onChange={setCallsPerDay} />
            <SliderRow label={t("roi.labels.missedCall")} value={missedCallRate} suffix="%" min={0} max={80} step={1} onChange={setMissedCallRate} />
            <SliderRow label={t("roi.labels.noShow")} value={noShowRate} suffix="%" min={0} max={40} step={1} onChange={setNoShowRate} />
            <SliderRow label={t("roi.labels.avgTicket")} value={avgTicket} suffix=" €" min={20} max={400} step={5} onChange={setAvgTicket} />
          </div>

          <div className="card-elevated p-6 md:p-8 bg-gradient-to-br from-primary/15 via-primary/5 to-transparent border-primary/30 shadow-glow flex flex-col justify-between">
            <div>
              <div className="text-sm text-muted-foreground mb-2">{t("roi.results.header")}</div>
              <div className="text-5xl md:text-6xl font-bold text-gradient-animated mb-1">{fmt(totals.monthly)}</div>
              <div className="text-sm text-muted-foreground">{t("roi.results.perMonth", { yearly: fmt(totals.yearly) })}</div>
            </div>

            <div className="space-y-3 mt-8">
              <Stat icon={UserCheck} label={t("roi.results.fromVisitors")} value={fmt(totals.visitorRecovery)} />
              <Stat icon={PhoneCall} label={t("roi.results.fromCalls")} value={fmt(totals.callRecovery)} />
              <Stat icon={Clock} label={t("roi.results.adminTime")} value={fmt(totals.adminSavings)} />
              <Stat icon={TrendingUp} label={t("roi.results.noShowDown")} value="−60%" />
            </div>

            <p className="text-xs text-muted-foreground mt-6">
              {t("roi.results.disclaimer")}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

const Stat = ({ icon: Icon, label, value }: { icon: any; label: string; value: string }) => (
  <div className="flex items-center justify-between py-2 border-b border-border/40 last:border-b-0">
    <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
      <Icon className="w-4 h-4 text-primary" /> {label}
    </span>
    <span className="font-semibold">{value}</span>
  </div>
);

export default RoiCalculator;

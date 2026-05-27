import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertTriangle, PhoneOff, Users, Stethoscope, PhoneCall, MoonStar, TrendingDown, Wallet,
  Sparkles, Bot, FileCheck2, BellRing, Activity, Clock3, GripVertical, PenLine
} from "lucide-react";
import { useTranslation } from "react-i18next";

type ClinicSize = "small" | "mid" | "large";

type SizeImpact = {
  id: ClinicSize;
  label: string;
  sub: string;
  lostPerMonth: number;
  // "Without LexuCare" baseline pains
  visitorsLostPct: number;     // % of website visitors lost
  adminStaff: number;          // admin staff stuck on phones
  missedCallsToday: number;    // missed calls today
  noShowPct: number;           // current no-show rate %
  // "With LexuCare" gains (intentionally smaller for larger clinics)
  conversionLift: number;      // x conversion lift
  noShowAfterPct: number;      // no-show rate after
  adminSecPerPatient: number;  // avg admin seconds per patient after
};

const CLINIC_SIZES_BASE: Omit<SizeImpact, "label" | "sub">[] = [
  {
    id: "small", lostPerMonth: 11500,
    visitorsLostPct: 62, adminStaff: 2, missedCallsToday: 9, noShowPct: 31,
    conversionLift: 3.8, noShowAfterPct: 6, adminSecPerPatient: 90,
  },
  {
    id: "mid", lostPerMonth: 72000,
    visitorsLostPct: 48, adminStaff: 6, missedCallsToday: 38, noShowPct: 24,
    conversionLift: 2.4, noShowAfterPct: 9, adminSecPerPatient: 110,
  },
  {
    id: "large", lostPerMonth: 480000,
    visitorsLostPct: 34, adminStaff: 22, missedCallsToday: 210, noShowPct: 18,
    conversionLift: 1.6, noShowAfterPct: 11, adminSecPerPatient: 130,
  },
];

const formatEUR = (n: number) => "€" + n.toLocaleString("en-US");

const BeforeAfter = () => {
  const { t } = useTranslation();
  const CLINIC_SIZES: SizeImpact[] = CLINIC_SIZES_BASE.map((s) => ({
    ...s,
    label: t(`beforeAfter.sizes.${s.id}.label`),
    sub: t(`beforeAfter.sizes.${s.id}.sub`),
  }));
  const [pos, setPos] = useState(50);
  const [size, setSize] = useState<ClinicSize>("small");
  const containerRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const hasAnimatedRef = useRef(false);
  const userInteractedRef = useRef(false);

  const setFromClientX = useCallback((clientX: number) => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPos(Math.min(96, Math.max(4, pct)));
  }, []);

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      if (!draggingRef.current) return;
      e.preventDefault();
      setFromClientX(e.clientX);
    };
    const onUp = () => { draggingRef.current = false; document.body.style.userSelect = ""; };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
    };
  }, [setFromClientX]);

  const onPointerDown = (e: React.PointerEvent) => {
    draggingRef.current = true;
    userInteractedRef.current = true;
    document.body.style.userSelect = "none";
    setFromClientX(e.clientX);
  };

  const onKey = (e: React.KeyboardEvent) => {
    userInteractedRef.current = true;
    if (e.key === "ArrowLeft") setPos((p) => Math.max(4, p - 4));
    if (e.key === "ArrowRight") setPos((p) => Math.min(96, p + 4));
  };

  // Auto-sweep once when scrolled into view: 90% -> 10% -> 50%
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting || hasAnimatedRef.current) return;
          hasAnimatedRef.current = true;

          const startDelay = 350;
          const keyframes: { value: number; at: number }[] = [
            { value: 90, at: 0 },
            { value: 10, at: 1400 },
            { value: 50, at: 2400 },
          ];
          const startTime = performance.now() + startDelay;
          const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

          let raf = 0;
          const tick = (now: number) => {
            if (userInteractedRef.current) return;
            const elapsed = now - startTime;
            if (elapsed < 0) { raf = requestAnimationFrame(tick); return; }
            // find current segment
            let from = keyframes[0];
            let to = keyframes[keyframes.length - 1];
            for (let i = 0; i < keyframes.length - 1; i++) {
              if (elapsed >= keyframes[i].at && elapsed <= keyframes[i + 1].at) {
                from = keyframes[i];
                to = keyframes[i + 1];
                break;
              }
            }
            if (elapsed >= keyframes[keyframes.length - 1].at) {
              setPos(keyframes[keyframes.length - 1].value);
              return;
            }
            const segT = (elapsed - from.at) / (to.at - from.at);
            const eased = easeInOut(Math.max(0, Math.min(1, segT)));
            setPos(from.value + (to.value - from.value) * eased);
            raf = requestAnimationFrame(tick);
          };
          raf = requestAnimationFrame(tick);
          return () => cancelAnimationFrame(raf);
        });
      },
      { threshold: 0.45 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <section id="before-after" className="section-padding relative overflow-hidden">
      <div className="absolute inset-0 pointer-events-none">
        <div className="aurora-blob animate-aurora" style={{ top: "10%", right: "8%", width: "520px", height: "380px", background: "hsl(188 100% 55% / 0.10)" }} />
      </div>

      <div className="container-tight relative">
        <div className="text-center max-w-3xl mx-auto mb-10">
          <h2 className="text-3xl md:text-5xl font-bold mb-4">
            {t("beforeAfter.titleA")} <span className="text-gradient-animated">{t("beforeAfter.titleHighlight")}</span>
          </h2>
          <span className="text-sm font-semibold text-primary uppercase tracking-wider block mb-3">{t("beforeAfter.kicker")}</span>
          <p className="text-muted-foreground">
            {t("beforeAfter.subtitle")}
          </p>
        </div>

        {/* Clinic size selector */}
        <div className="mb-6 flex flex-col items-center gap-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t("beforeAfter.sizeLabel")}
          </span>
          <div className="inline-flex flex-wrap justify-center gap-2 p-1.5 rounded-2xl glass">
            {CLINIC_SIZES.map((s) => {
              const active = s.id === size;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSize(s.id)}
                  className={`px-3 md:px-4 py-2 rounded-xl text-xs md:text-sm font-semibold transition-all ${
                    active
                      ? "bg-primary text-primary-foreground shadow-glow"
                      : "text-foreground/80 hover:text-foreground hover:bg-foreground/5"
                  }`}
                  aria-pressed={active}
                >
                  <span className="block leading-tight">{s.label}</span>
                  <span className={`block text-[10px] md:text-[11px] font-normal mt-0.5 ${active ? "text-primary-foreground/80" : "text-muted-foreground"}`}>
                    {s.sub}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div
          ref={containerRef}
          className="relative card-elevated overflow-hidden select-none touch-none aspect-[16/10] md:aspect-[16/9] cursor-ew-resize"
          onPointerDown={onPointerDown}
        >
          {/* AFTER (full background — LexuCare) */}
          <Panel variant="after" size={size} sizes={CLINIC_SIZES} t={t} />

          {/* BEFORE (clipped to slider position — Clinic Today) */}
          <div
            className="absolute inset-0"
            style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
            aria-hidden={pos < 5}
          >
            <Panel variant="before" size={size} sizes={CLINIC_SIZES} t={t} />
          </div>

          {/* Labels */}
          <div className="absolute top-4 left-4 z-20 px-3 py-1.5 rounded-full glass text-xs font-semibold flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5 text-destructive" /> {t("beforeAfter.without")}
          </div>
          <div className="absolute top-4 right-4 z-20 px-3 py-1.5 rounded-full bg-primary text-primary-foreground text-xs font-semibold flex items-center gap-1.5 shadow-glow">
            <Sparkles className="w-3.5 h-3.5" /> {t("beforeAfter.with")}
          </div>

          {/* Divider + handle */}
          <div
            className="absolute top-0 bottom-0 z-30 pointer-events-none"
            style={{ left: `${pos}%` }}
          >
            <div className="absolute inset-y-0 -translate-x-1/2 w-px bg-gradient-to-b from-primary/40 via-primary to-primary/40 shadow-[0_0_20px_hsl(var(--primary)/0.6)]" />
            <button
              type="button"
              role="slider"
              aria-label="Drag to compare clinic today vs with LexuCare"
              aria-valuenow={Math.round(pos)}
              aria-valuemin={0}
              aria-valuemax={100}
              onKeyDown={onKey}
              onPointerDown={(e) => { e.stopPropagation(); onPointerDown(e); }}
              className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-12 h-12 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-glow pointer-events-auto cursor-ew-resize ring-4 ring-background/40 hover:scale-105 transition-transform"
            >
              <GripVertical className="w-5 h-5" />
            </button>
          </div>
        </div>

        <p className="text-center text-xs text-muted-foreground mt-4">
          {t("beforeAfter.tip")}
        </p>
      </div>
    </section>
  );
};

const Panel = ({ variant, size, sizes, t }: { variant: "before" | "after"; size: ClinicSize; sizes: SizeImpact[]; t: (k: string, o?: any) => string }) => {
  const isBefore = variant === "before";
  const sizeInfo = sizes.find((s) => s.id === size) ?? sizes[1];
  const lost = sizeInfo.lostPerMonth;
  const fmtX = (n: number) => (Number.isInteger(n) ? `${n}×` : `${n.toFixed(1)}×`);

  const beforeItems = [
    { icon: TrendingDown, title: t("beforeAfter.before.visitorsLost", { pct: sizeInfo.visitorsLostPct }), sub: t("beforeAfter.before.visitorsLostSub"), tone: "destructive" as const },
    { icon: Users, title: t("beforeAfter.before.adminStaff", { n: sizeInfo.adminStaff }), sub: t("beforeAfter.before.adminStaffSub", { missed: sizeInfo.missedCallsToday }), tone: "warning" as const },
    { icon: Stethoscope, title: t("beforeAfter.before.doctorsStuck"), sub: t("beforeAfter.before.doctorsStuckSub"), tone: "destructive" as const },
    { icon: PhoneCall, title: t("beforeAfter.before.manualReminders"), sub: t("beforeAfter.before.manualRemindersSub", { pct: sizeInfo.noShowPct }), tone: "warning" as const },
    { icon: MoonStar, title: t("beforeAfter.before.closed"), sub: t("beforeAfter.before.closedSub"), tone: "warning" as const },
    { icon: Wallet, title: t("beforeAfter.before.lost", { amount: formatEUR(lost) }), sub: t("beforeAfter.before.lostSub", { label: sizeInfo.label.toLowerCase() }), tone: "destructive" as const },
  ];

  const afterItems = [
    { icon: Bot, title: t("beforeAfter.after.answers"), sub: t("beforeAfter.after.answersSub"), tone: "primary" as const },
    { icon: Activity, title: t("beforeAfter.after.conversion", { x: fmtX(sizeInfo.conversionLift) }), sub: t("beforeAfter.after.conversionSub"), tone: "primary" as const },
    { icon: BellRing, title: t("beforeAfter.after.automated"), sub: t("beforeAfter.after.automatedSub", { pct: sizeInfo.noShowAfterPct }), tone: "primary" as const },
    { icon: FileCheck2, title: t("beforeAfter.after.soap"), sub: t("beforeAfter.after.soapSub"), tone: "primary" as const },
    { icon: PenLine, title: t("beforeAfter.after.review"), sub: t("beforeAfter.after.reviewSub", { sec: sizeInfo.adminSecPerPatient }), tone: "primary" as const },
    { icon: Clock3, title: t("beforeAfter.after.open"), sub: t("beforeAfter.after.openSub"), tone: "primary" as const },
  ];

  const items = isBefore ? beforeItems : afterItems;

  return (
    <div
      className="absolute inset-0 p-5 md:p-8 flex flex-col"
      style={{
        background: isBefore
          ? "linear-gradient(135deg, hsl(var(--secondary)) 0%, hsl(var(--muted)) 100%)"
          : "var(--gradient-card)",
      }}
    >
      {/* Faux dashboard chrome */}
      <div className="flex items-center gap-1.5 mb-5">
        <span className="w-2.5 h-2.5 rounded-full bg-destructive/60" />
        <span className="w-2.5 h-2.5 rounded-full bg-warning/60" />
        <span className="w-2.5 h-2.5 rounded-full bg-success/60" />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-2.5 md:gap-3 flex-1 content-start">
        {items.map((it, i) => (
          <div
            key={i}
            className={`rounded-xl p-3 md:p-5 border flex flex-col justify-between ${
              isBefore
                ? "bg-background/60 border-destructive/25"
                : "glass border-primary/25"
            }`}
          >
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center mb-3 ${
              it.tone === "destructive" ? "bg-destructive/15 text-destructive"
              : it.tone === "warning" ? "bg-warning/15 text-warning"
              : "bg-primary/15 text-primary"
            }`}>
              <it.icon className="w-4 h-4" />
            </div>
            <div>
              <div className="text-sm md:text-base font-semibold text-foreground">
                {it.title}
              </div>
              <div className="text-[11px] md:text-xs text-muted-foreground mt-0.5">{it.sub}</div>
            </div>
          </div>
        ))}
      </div>

      <div className={`mt-3 md:mt-4 rounded-xl px-4 py-3 text-xs md:text-sm flex items-center justify-between border ${
        isBefore ? "bg-destructive/10 border-destructive/30 text-destructive" : "bg-primary/10 border-primary/30 text-primary"
      }`}>
        <span className="font-semibold">
          {isBefore
            ? t("beforeAfter.before.footer", { amount: formatEUR(lost) })
            : t("beforeAfter.after.footer", { amount: formatEUR(lost) })}
        </span>
        <span className="hidden md:inline opacity-80 text-[11px] md:text-xs">
          {t("beforeAfter.basedOn", { label: sizeInfo.label.toLowerCase(), sub: sizeInfo.sub })}
        </span>
      </div>
    </div>
  );
};

export default BeforeAfter;

import { Check, X } from "lucide-react";
import { useTranslation } from "react-i18next";

const Compare = () => {
  const { t } = useTranslation();
  const rows = Array.from({ length: 6 }).map((_, i) => ({
    label: t(`compare.rows.${i}.label`),
    todayNote: t(`compare.rows.${i}.today`),
    lexuNote: t(`compare.rows.${i}.lexu`),
  }));

  return (
    <section id="compare" className="section-padding relative">
      <div className="container-tight">
        <div className="text-center max-w-3xl mx-auto mb-12">
          <span className="text-sm font-semibold text-primary uppercase tracking-wider">{t("compare.kicker")}</span>
          <h2 className="text-3xl md:text-5xl font-bold mt-3 mb-4">
            {t("compare.titleA")} <span className="text-gradient-animated">{t("compare.titleHighlight")}</span>
          </h2>
        </div>

        <div className="card-elevated overflow-hidden">
          <div className="grid grid-cols-3 text-sm font-semibold border-b border-border">
            <div className="p-4 md:p-5">{t("compare.headerCapability")}</div>
            <div className="p-4 md:p-5 text-muted-foreground border-l border-border">{t("compare.headerToday")}</div>
            <div className="p-4 md:p-5 text-primary border-l border-border">{t("compare.headerLexu")}</div>
          </div>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-3 text-sm border-b border-border/60 last:border-b-0">
              <div className="p-4 md:p-5 font-medium">{r.label}</div>
              <div className="p-4 md:p-5 border-l border-border flex items-start gap-2 text-muted-foreground">
                <X className="w-4 h-4 text-destructive shrink-0 mt-0.5" /> <span>{r.todayNote}</span>
              </div>
              <div className="p-4 md:p-5 border-l border-border flex items-start gap-2">
                <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" /> <span>{r.lexuNote}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Compare;

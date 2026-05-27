import { Mail } from "lucide-react";
import CalEmbed from "@/components/CalEmbed";
import { useTranslation } from "react-i18next";

const CTA = () => {
  const { t } = useTranslation();
  return (
    <section id="cta" className="section-padding relative">
      <div className="container-tight">
        <div className="card-elevated p-10 md:p-16 text-center bg-gradient-to-br from-primary/15 via-primary/5 to-transparent border-primary/30 shadow-glow relative overflow-hidden">
          <div className="aurora-blob animate-aurora" style={{ top: "-30%", right: "-10%", width: "400px", height: "400px", background: "hsl(188 100% 55% / 0.3)" }} />
          <div className="relative">
            <h2 className="text-3xl md:text-5xl font-bold mb-4">
              {t("cta.titleA")} <span className="text-gradient-animated">{t("cta.titleHighlight")}</span>.
            </h2>
            <p className="text-lg text-muted-foreground mb-8 max-w-2xl mx-auto">
              {t("cta.subtitle")}
            </p>
            <div className="rounded-2xl overflow-hidden bg-background border border-border/50 shadow-elegant" style={{ height: "720px" }}>
              <CalEmbed />
            </div>
            <p className="text-sm text-muted-foreground mt-6 inline-flex items-center gap-2">
              <Mail className="w-4 h-4" /> {t("cta.orEmail")} <a className="text-primary hover:underline" href="mailto:info@lexucare.com">info@lexucare.com</a>
            </p>
          </div>
        </div>
      </div>
    </section>
  );
};

export default CTA;

import { MessageSquare, Stethoscope, GitBranch, CalendarCheck, FileText, Bell, ShieldCheck, Globe } from "lucide-react";
import { TiltCard } from "@/components/motion/TiltCard";
import { RevealGroup, RevealItem } from "@/components/motion/Reveal";
import { useTranslation } from "react-i18next";

const Services = () => {
  const { t } = useTranslation();
  const icons = [MessageSquare, Stethoscope, GitBranch, CalendarCheck, FileText, Bell, ShieldCheck, Globe];
  const capabilities = icons.map((Icon, i) => ({
    icon: Icon,
    title: t(`services.items.${i}.title`),
    desc: t(`services.items.${i}.desc`),
  }));

  return (
    <section id="services" className="section-padding relative">
      <div className="container-tight">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <span className="text-sm font-semibold text-primary uppercase tracking-wider">{t("services.kicker")}</span>
          <h2 className="text-3xl md:text-5xl font-bold mt-3 mb-4">
            {t("services.titleA")}{" "}
            <span className="text-gradient-animated">{t("services.titleHighlight")}</span>{t("services.titleB")}
          </h2>
          <p className="text-lg text-muted-foreground">
            {t("services.subtitle")}
          </p>
        </div>

        <RevealGroup className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6" stagger={0.07}>
          {capabilities.map((c, i) => (
            <RevealItem key={i}>
              <TiltCard className="card-elevated p-6 rounded-2xl h-full">
                <div className="w-12 h-12 rounded-xl glass flex items-center justify-center mb-4">
                  <c.icon className="w-6 h-6 text-primary" />
                </div>
                <h3 className="font-semibold text-lg mb-2">{c.title}</h3>
                <p className="text-sm text-muted-foreground leading-relaxed">{c.desc}</p>
              </TiltCard>
            </RevealItem>
          ))}
        </RevealGroup>
      </div>
    </section>
  );
};

export default Services;

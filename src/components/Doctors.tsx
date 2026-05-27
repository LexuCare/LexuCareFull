import { Sparkles, ShieldCheck, Building2, HandHeart } from "lucide-react";
import { useTranslation } from "react-i18next";

const Doctors = () => {
  const { t } = useTranslation();
  const icons = [Sparkles, ShieldCheck, Building2, HandHeart];
  const pillars = icons.map((Icon, i) => ({
    icon: Icon,
    title: t(`doctors.items.${i}.title`),
    desc: t(`doctors.items.${i}.desc`),
  }));

  return (
    <section id="doctors" className="section-padding relative">
      <div className="container-tight">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <span className="text-sm font-semibold text-primary uppercase tracking-wider">{t("doctors.kicker")}</span>
          <h2 className="text-3xl md:text-5xl font-bold mt-3 mb-4">
            {t("doctors.titleA")} <span className="text-gradient-animated">{t("doctors.titleHighlight")}</span>
          </h2>
          <p className="text-lg text-muted-foreground">
            {t("doctors.subtitle")}
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {pillars.map((p, i) => (
            <div key={i} className="card-elevated card-hover p-6">
              <div className="w-12 h-12 rounded-xl glass flex items-center justify-center mb-4">
                <p.icon className="w-6 h-6 text-primary" />
              </div>
              <h3 className="font-semibold text-lg mb-2">{p.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{p.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Doctors;

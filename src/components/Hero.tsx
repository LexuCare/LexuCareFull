import { Button } from "@/components/ui/button";
import { ArrowRight, Calendar, Stethoscope, ExternalLink, Sparkles } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { MagneticButton } from "@/components/motion/MagneticButton";
import { useTranslation } from "react-i18next";

const Hero = () => {
  const { t } = useTranslation();
  const scrollToCta = () => document.getElementById("cta")?.scrollIntoView({ behavior: "smooth" });
  const heroRef = useRef<HTMLElement>(null);
  const [mouse, setMouse] = useState({ x: 0, y: 0 });

  // Parallax mouse-follow (normalized -0.5..0.5)
  useEffect(() => {
    const el = heroRef.current;
    if (!el) return;
    let raf = 0;
    const onMove = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      const x = (e.clientX - rect.left) / rect.width - 0.5;
      const y = (e.clientY - rect.top) / rect.height - 0.5;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => setMouse({ x, y }));
    };
    el.addEventListener("mousemove", onMove);
    return () => {
      el.removeEventListener("mousemove", onMove);
      cancelAnimationFrame(raf);
    };
  }, []);

  const px = (depth: number) => ({
    transform: `translate3d(${mouse.x * depth}px, ${mouse.y * depth}px, 0)`,
    transition: "transform 400ms cubic-bezier(0.22, 1, 0.36, 1)",
  });

  return (
    <section ref={heroRef} className="relative pt-28 md:pt-36 pb-20 md:pb-28 overflow-hidden bg-hero-gradient">
      {/* Subtle grid only — no blurry orbs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute inset-0 bg-grid" style={px(8)} />
      </div>

      <div className="container-tight relative">
        <div className="max-w-4xl mx-auto text-center">
          <div className="animate-fade-up stagger-1 inline-flex items-center gap-2 px-4 py-2 rounded-full glass text-primary text-sm font-medium mb-6">
            <Sparkles className="w-4 h-4" />
            {t("hero.badge")}
            <span className="text-muted-foreground">{t("hero.earlyAccess")}</span>
          </div>

          <h1 className="animate-fade-up stagger-1 font-display text-4xl sm:text-5xl lg:text-7xl font-bold leading-[1.05] mb-6">
            {t("hero.titleA")}{" "}
            <span className="text-gradient-animated">{t("hero.titleB")}</span>
          </h1>

          <p className="animate-fade-up stagger-2 text-lg md:text-xl text-muted-foreground mb-8 max-w-2xl mx-auto">
            {t("hero.subtitle")} <strong className="text-foreground">{t("hero.subtitleStrong")}</strong>
          </p>

          <div className="animate-fade-up stagger-3 flex flex-col sm:flex-row gap-4 justify-center mb-6">
            <MagneticButton>
              <Button variant="hero" size="xl" className="btn-lift" onClick={scrollToCta}>
                <Calendar className="w-5 h-5 mr-2" />
                {t("common.bookDemo")}
                <ArrowRight className="w-5 h-5 ml-2" />
              </Button>
            </MagneticButton>
            <MagneticButton>
              <Button variant="hero-outline" size="xl" className="btn-lift" asChild>
                <a href="https://lexuhealth.com" target="_blank" rel="noopener noreferrer">
                  {t("common.tryLiveDemo")}
                  <ExternalLink className="w-4 h-4 ml-2" />
                </a>
              </Button>
            </MagneticButton>
          </div>

          <div className="animate-fade-up stagger-4 flex flex-wrap gap-x-6 gap-y-2 justify-center text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-2"><Stethoscope className="w-4 h-4 text-primary" /> {t("hero.trust1")}</span>
            <span>· {t("hero.trust2")}</span>
            <span>· {t("hero.trust3")}</span>
            <span>· {t("hero.trust4")}</span>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;

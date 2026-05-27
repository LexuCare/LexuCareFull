import { Link } from "react-router-dom";
import { Mail, MapPin, ShieldCheck } from "lucide-react";
import { useTranslation } from "react-i18next";

const Footer = () => {
  const { t } = useTranslation();
  const cols = {
    [t("footer.product")]: [
      { name: t("footer.links.capabilities"), href: "#services" },
      { name: t("footer.links.howItWorks"), href: "#how-it-works" },
      { name: t("footer.links.roi"), href: "#roi" },
      { name: t("footer.links.faq"), href: "#faq" },
    ],
    [t("footer.company")]: [
      { name: t("footer.links.careers"), href: "/careers" },
      { name: t("footer.links.liveDemo"), href: "https://lexuhealth.com" },
    ],
    [t("footer.legal")]: [
      { name: t("footer.links.privacy"), href: "/privacy-policy" },
      { name: t("footer.links.cookies"), href: "/cookie-policy" },
      { name: t("footer.links.terms"), href: "/terms-of-service" },
    ],
  };

  return (
    <footer className="relative pt-20 pb-10 overflow-hidden border-t border-border/50">
      <div className="absolute inset-0 pointer-events-none">
        <div className="aurora-blob animate-aurora" style={{ top: "10%", left: "20%", width: "600px", height: "400px", background: "hsl(188 100% 55% / 0.10)" }} />
      </div>

      <div className="container-tight relative">
        <div className="grid md:grid-cols-5 gap-10 mb-12">
          <div className="md:col-span-2">
            <span className="font-display font-bold text-3xl tracking-tight text-gradient text-glow">LexuCare</span>
            <p className="text-sm text-muted-foreground mt-3 max-w-xs">
              {t("footer.tagline")}
            </p>
          </div>

          {Object.entries(cols).map(([title, links]) => (
            <div key={title}>
              <h4 className="font-semibold text-sm uppercase tracking-wider mb-4">{title}</h4>
              <ul className="space-y-2">
                {links.map((l) => (
                  <li key={l.name}>
                    {l.href.startsWith("/") ? (
                      <Link to={l.href} className="text-sm text-muted-foreground hover:text-primary transition-colors">{l.name}</Link>
                    ) : (
                      <a href={l.href} className="text-sm text-muted-foreground hover:text-primary transition-colors" target={l.href.startsWith("http") ? "_blank" : undefined} rel="noopener noreferrer">{l.name}</a>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="grid sm:grid-cols-2 gap-4 mb-10">
          <a href="mailto:info@lexucare.com" className="glass rounded-xl p-4 flex items-center gap-3 btn-lift">
            <Mail className="w-5 h-5 text-primary" />
            <div><div className="text-xs text-muted-foreground">{t("footer.email")}</div><div className="text-sm font-medium">info@lexucare.com</div></div>
          </a>
          <a
            href={`https://www.google.com/maps?q=${encodeURIComponent("c/o Stiftung Innovationspark Zürich, Wangenstrasse 68, 8600 Dübendorf, Switzerland")}`}
            target="_blank"
            rel="noopener noreferrer"
            className="glass rounded-xl p-4 flex items-center gap-3 btn-lift"
          >
            <MapPin className="w-5 h-5 text-primary" />
            <div><div className="text-xs text-muted-foreground">{t("footer.hq")}</div><div className="text-sm font-medium">Zurich, Switzerland</div></div>
          </a>
        </div>

        <div className="flex flex-col md:flex-row items-center justify-between gap-4 pt-8 border-t border-border/50">
          <p className="text-xs text-muted-foreground">
            © {new Date().getFullYear()} Continental Structures LLC · {t("footer.rights")}
          </p>
          <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            <ShieldCheck className="w-4 h-4 text-primary" /> {t("footer.compliance")}
          </span>
        </div>

        {/* Big watermark */}
        <div className="mt-10 overflow-hidden -mx-4 sm:-mx-6 lg:-mx-8 pointer-events-none select-none">
          <div className="font-display font-bold text-transparent bg-clip-text bg-gradient-to-b from-primary/25 via-primary/10 to-transparent whitespace-nowrap leading-[0.85] w-full text-center" style={{ fontSize: "min(24vw, 32vh)", paddingBottom: "0.08em" }}>
            LexuCare
          </div>
        </div>
      </div>
    </footer>
  );
};

export default Footer;

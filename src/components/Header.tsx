import { useState } from "react";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Menu, X, Calendar } from "lucide-react";
import ThemeToggle from "./ThemeToggle";
import LanguageSwitcher from "./LanguageSwitcher";

const Header = () => {
  const { t } = useTranslation();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const navLinks = [
    { name: t("nav.capabilities"), href: "#services" },
    { name: t("nav.compare"), href: "#before-after" },
    { name: t("nav.roi"), href: "#roi" },
    { name: t("nav.engagement"), href: "#doctors" },
    { name: t("nav.faq"), href: "#faq" },
  ];

  const scrollToCta = () => {
    setIsMenuOpen(false);
    document.getElementById("cta")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <header className="fixed top-0 left-0 right-0 z-50 glass border-b border-border/50">
      <div className="container-tight">
        <div className="flex items-center justify-between h-16 md:h-20">
          <Link to="/" className="flex items-center group">
            <span className="font-display font-bold text-2xl md:text-3xl tracking-tight text-gradient text-glow">
              LexuCare
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-7">
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors"
              >
                {link.name}
              </a>
            ))}
          </nav>

          <div className="hidden md:flex items-center gap-3">
            <LanguageSwitcher />
            <ThemeToggle />
            <Link to="/clinic/auth" className="text-sm font-medium text-muted-foreground hover:text-primary transition-colors">
              {t("common.clinicLogin")}
            </Link>
            <Button variant="hero" size="default" className="btn-lift" onClick={scrollToCta}>
              <Calendar className="w-4 h-4 mr-2" />
              {t("common.bookDemo")}
            </Button>
          </div>

          <div className="md:hidden flex items-center gap-2">
            <LanguageSwitcher />
            <ThemeToggle />
            <button
              className="p-2 text-foreground"
              onClick={() => setIsMenuOpen(!isMenuOpen)}
              aria-label="Toggle menu"
            >
              {isMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
            </button>
          </div>
        </div>
      </div>

      {/* Editorial crimson stripe — light theme only */}
      <div className="crimson-stripe" aria-hidden="true" />

      {isMenuOpen && (
        <div className="md:hidden absolute top-full left-0 right-0 glass border-b border-border shadow-lg animate-fade-in">
          <nav className="container-tight py-4 flex flex-col gap-2">
            {navLinks.map((link) => (
              <a
                key={link.name}
                href={link.href}
                className="py-3 px-4 hover:bg-muted rounded-lg transition-colors"
                onClick={() => setIsMenuOpen(false)}
              >
                {link.name}
              </a>
            ))}
            <Link to="/clinic/auth" className="py-3 px-4 hover:bg-muted rounded-lg transition-colors" onClick={() => setIsMenuOpen(false)}>
              {t("common.clinicLogin")}
            </Link>
            <Button variant="hero" className="w-full mt-2" onClick={scrollToCta}>
              <Calendar className="w-4 h-4 mr-2" />
              {t("common.bookDemo")}
            </Button>
          </nav>
        </div>
      )}
    </header>
  );
};

export default Header;

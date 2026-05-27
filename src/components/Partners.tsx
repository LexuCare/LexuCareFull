import federsLogo from "@/assets/partners/feders-center.png";
import swedbankLogo from "@/assets/partners/swedbank.svg";
import ethLogo from "@/assets/partners/eth-zurich.png";
import luLogo from "@/assets/partners/university-of-latvia.png";
import liaaLogo from "@/assets/partners/liaa.png";
import altumLogo from "@/assets/partners/altum.png";
import sipZurichLogo from "@/assets/partners/switzerland-innovation-park-zurich.png";
import { useTranslation } from "react-i18next";

type Partner = { name: string; logo: string; url: string };

const partners: Partner[] = [
  { name: "Federa Center", logo: federsLogo, url: "https://feders.lv/en/home/" },
  { name: "ETH Zurich", logo: ethLogo, url: "https://ethz.ch/en.html" },
  { name: "Switzerland Innovation Park Zurich", logo: sipZurichLogo, url: "https://www.switzerland-innovation.com/zurich/" },
  { name: "University of Latvia", logo: luLogo, url: "https://www.lu.lv/en/" },
  { name: "Altum", logo: altumLogo, url: "https://www.altum.lv/en/" },
  { name: "LIAA", logo: liaaLogo, url: "https://www.liaa.gov.lv/en" },
  { name: "Swedbank", logo: swedbankLogo, url: "https://www.swedbank.lv/" },
];

const Partners = () => {
  const { t } = useTranslation();
  return (
    <section id="partners" className="py-20 md:py-24">
      <div className="container-tight">
        <div className="text-center mb-12">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-primary/15 text-primary border border-primary/30 mb-3">
            {t("partners.kicker")}
          </span>
          <h2 className="text-3xl md:text-5xl font-bold tracking-tight">
            {t("partners.title")}
          </h2>
          <p className="text-muted-foreground mt-3 max-w-xl mx-auto">
            {t("partners.subtitle")}
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {partners.map((p) => (
            <a
              key={p.name}
              href={p.url}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Visit ${p.name} website`}
              className="card-elevated card-hover p-6 flex flex-col items-center justify-center text-center gap-3 min-h-[160px] focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              <div className="bg-white rounded-lg w-full flex items-center justify-center p-3 h-20">
                <img
                  src={p.logo}
                  alt={`${p.name} logo`}
                  loading="lazy"
                  className="max-h-full max-w-full object-contain"
                />
              </div>
              <span className="font-semibold text-sm leading-tight">{p.name}</span>
            </a>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Partners;
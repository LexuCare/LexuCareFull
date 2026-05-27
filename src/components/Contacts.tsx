import { MapPin, Mail } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";

const OFFICES = {
  zurich: {
    label: "Zurich",
    address: "c/o Stiftung Innovationspark Zürich, Wangenstrasse 68, 8600 Dübendorf, Switzerland",
  },
  riga: {
    label: "Riga",
    address: "Lastādijas iela 12-k3, Riga, Latvia",
  },
} as const;

type OfficeKey = keyof typeof OFFICES;

const Contacts = () => {
  const { t } = useTranslation();
  const [office, setOffice] = useState<OfficeKey>("zurich");
  const current = OFFICES[office];
  const mapQuery = encodeURIComponent(current.address);
  return (
    <section id="contacts" className="py-20 md:py-28">
      <div className="container-tight">
        <div className="text-center mb-12">
          <span className="inline-block px-3 py-1 rounded-full text-xs font-semibold bg-primary/15 text-primary border border-primary/30 mb-3">
            {t("contacts.kicker")}
          </span>
          <h2 className="text-3xl md:text-5xl font-bold tracking-tight">{t("contacts.title")}</h2>
          <p className="text-muted-foreground mt-3 max-w-xl mx-auto">
            {t("contacts.subtitle")}
          </p>
        </div>

        <div className="grid md:grid-cols-2 gap-6 items-stretch">
          <div className="card-elevated p-6 md:p-8 flex flex-col gap-5">
            <div className="inline-flex p-1 rounded-full bg-muted/50 border border-border/50 self-start">
              {(Object.keys(OFFICES) as OfficeKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setOffice(key)}
                  className={`px-4 py-1.5 text-xs font-semibold rounded-full transition-colors ${
                    office === key
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {OFFICES[key].label}
                </button>
              ))}
            </div>
            <div className="flex items-start gap-3">
              <MapPin className="w-5 h-5 text-primary mt-1 shrink-0" />
              <div>
                <div className="text-xs uppercase tracking-wider text-muted-foreground">
                  {office === "zurich" ? t("contacts.headquarters") : "Riga Office"}
                </div>
                <a
                  href={`https://www.google.com/maps?q=${mapQuery}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium hover:text-primary transition-colors"
                >
                  {current.address}
                </a>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Mail className="w-5 h-5 text-primary mt-1 shrink-0" />
              <div>
                <div className="text-xs uppercase tracking-wider text-muted-foreground">{t("contacts.email")}</div>
                <a href="mailto:info@lexucare.com" className="font-medium hover:text-primary transition-colors">
                  info@lexucare.com
                </a>
              </div>
            </div>
            <div className="text-xs text-muted-foreground mt-auto pt-2 border-t border-border/50">
              Continental Structures LLC
            </div>
          </div>

          <div className="card-elevated overflow-hidden p-0 min-h-[320px]">
            <iframe
              title={`LexuCare ${current.label} office map`}
              src={`https://www.google.com/maps?q=${mapQuery}&output=embed`}
              className="w-full h-full min-h-[320px] border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        </div>
      </div>
    </section>
  );
};

export default Contacts;
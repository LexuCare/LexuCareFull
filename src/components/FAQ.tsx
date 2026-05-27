import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useTranslation } from "react-i18next";

const FAQ = () => {
  const { t } = useTranslation();
  const items = Array.from({ length: 8 }).map((_, i) => ({
    q: t(`faq.items.${i}.q`),
    a: t(`faq.items.${i}.a`),
  }));
  return (
    <section id="faq" className="section-padding relative">
      <div className="container-tight max-w-3xl">
        <div className="text-center mb-12">
          <span className="text-sm font-semibold text-primary uppercase tracking-wider">{t("faq.kicker")}</span>
          <h2 className="text-3xl md:text-5xl font-bold mt-3 mb-4">
            {t("faq.titleA")} <span className="text-gradient-animated">{t("faq.titleHighlight")}</span> {t("faq.titleB")}
          </h2>
        </div>
        <div className="card-elevated p-2 md:p-4">
          <Accordion type="single" collapsible className="w-full">
            {items.map((it, i) => (
              <AccordionItem key={i} value={`item-${i}`} className="border-border/60">
                <AccordionTrigger className="text-left text-base font-semibold px-4 text-primary hover:text-primary/80 hover:no-underline">{it.q}</AccordionTrigger>
                <AccordionContent className="text-muted-foreground px-4">{it.a}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
        <p className="text-center text-sm text-muted-foreground mt-8">
          {t("faq.more")} <a className="text-primary hover:underline" href="mailto:info@lexucare.com">info@lexucare.com</a>
        </p>
      </div>
    </section>
  );
};

export default FAQ;

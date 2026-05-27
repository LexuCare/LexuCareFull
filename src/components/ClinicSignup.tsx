import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Building2, ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/hooks/use-toast";
import { useTranslation } from "react-i18next";

const ClinicSignup = () => {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    clinicName: "",
    email: "",
    phone: "",
  });

  const update = (k: keyof typeof form, v: string) =>
    setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.clinicName || !form.email || !form.phone) {
      toast({
        title: t("clinicSignup.missingTitle"),
        description: t("clinicSignup.missingDesc"),
        variant: "destructive",
      });
      return;
    }
    setSubmitting(true);
    try {
      sessionStorage.setItem(
        "clinic_signup_prefill",
        JSON.stringify({ clinicName: form.clinicName, email: form.email, phone: form.phone }),
      );
    } catch {
      // ignore storage errors
    }
    navigate("/clinic/auth");
  };

  return (
    <section id="clinic-signup" className="section-padding relative">
      <div className="container-tight">
        <div className="card-elevated p-8 md:p-12 bg-gradient-to-br from-background via-primary/5 to-background border-primary/20 shadow-elegant">
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-primary/10 text-primary text-sm font-semibold mb-4">
              <Building2 className="w-4 h-4" /> {t("clinicSignup.badge")}
            </div>
            <h2 className="text-3xl md:text-4xl font-bold mb-3">
              {t("clinicSignup.titleA")} <span className="text-gradient-animated">{t("clinicSignup.titleHighlight")}</span>
            </h2>
            <p className="text-muted-foreground max-w-2xl mx-auto">
              {t("clinicSignup.subtitle")}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="grid md:grid-cols-2 gap-5 max-w-3xl mx-auto">
            <div className="space-y-2">
              <Label htmlFor="clinicName">{t("clinicSignup.clinicName")}</Label>
              <Input
                id="clinicName"
                value={form.clinicName}
                onChange={(e) => update("clinicName", e.target.value)}
                placeholder={t("clinicSignup.clinicNamePh")}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">{t("clinicSignup.email")}</Label>
              <Input
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => update("email", e.target.value)}
                placeholder={t("clinicSignup.emailPh")}
                required
              />
            </div>
            <div className="space-y-2 md:col-span-2">
              <Label htmlFor="phone">{t("clinicSignup.phone")}</Label>
              <Input
                id="phone"
                value={form.phone}
                onChange={(e) => update("phone", e.target.value)}
                placeholder={t("clinicSignup.phonePh")}
                required
              />
            </div>
            <div className="md:col-span-2 flex flex-col sm:flex-row items-center justify-between gap-4 pt-2">
              <p className="text-xs text-muted-foreground">
                {t("clinicSignup.consent")}
              </p>
              <Button type="submit" size="lg" variant="hero" disabled={submitting}>
                {submitting ? t("common.loading") : t("common.signUp")}
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
};

export default ClinicSignup;
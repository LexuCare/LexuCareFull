import Header from "@/components/Header";
import Hero from "@/components/Hero";
import AIAvatar from "@/components/AIAvatar";
import Services from "@/components/Services";
import Compare from "@/components/Compare";
import BeforeAfter from "@/components/BeforeAfter";
import RoiCalculator from "@/components/RoiCalculator";
import Doctors from "@/components/Doctors";
import FAQ from "@/components/FAQ";
import CTA from "@/components/CTA";
import ClinicSignup from "@/components/ClinicSignup";
import Partners from "@/components/Partners";
import Contacts from "@/components/Contacts";
import Footer from "@/components/Footer";
import { Reveal } from "@/components/motion/Reveal";
import CrimsonDivider from "@/components/CrimsonDivider";
import { usePaymentVerification } from "@/hooks/usePaymentVerification";
import { Loader2, CheckCircle } from "lucide-react";
import { useTranslation } from "react-i18next";

const Index = () => {
  const { t } = useTranslation();
  const { isVerifying, paymentSuccess, bookingDetails } = usePaymentVerification();

  return (
    <div className="min-h-screen bg-background">
      <Header />

      {isVerifying && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="card-elevated p-8 max-w-md mx-4 text-center">
            <Loader2 className="h-12 w-12 animate-spin text-primary mx-auto mb-4" />
            <h2 className="text-xl font-semibold mb-2">{t("payment.verifying")}</h2>
            <p className="text-muted-foreground">{t("payment.verifyingSub")}</p>
          </div>
        </div>
      )}

      {paymentSuccess && bookingDetails && (
        <div className="fixed inset-0 bg-black/60 flex items-center justify-center z-50">
          <div className="card-elevated p-8 max-w-md mx-4 text-center">
            <CheckCircle className="h-16 w-16 text-primary mx-auto mb-4" />
            <h2 className="text-2xl font-bold text-primary mb-2">{t("payment.confirmed")}</h2>
            <div className="text-left bg-muted rounded-lg p-4 mb-4">
              <p className="mb-2"><strong>{t("payment.patient")}</strong> {bookingDetails.patientName}</p>
              <p className="mb-2"><strong>{t("payment.doctor")}</strong> {bookingDetails.doctorName}</p>
              <p className="mb-2"><strong>{t("payment.specialty")}</strong> {bookingDetails.doctorSpecialty}</p>
              <p className="text-sm text-muted-foreground mt-3">
                {t("payment.confirmationSent", { email: bookingDetails.patientEmail })}
              </p>
            </div>
            <button onClick={() => window.location.href = '/'} className="bg-primary text-primary-foreground px-6 py-2 rounded-lg hover:bg-primary/90 transition">
              {t("common.continue")}
            </button>
          </div>
        </div>
      )}

      <main>
        <Hero />
        <CrimsonDivider label={t("dividers.capabilities")} />
        <Reveal><Services /></Reveal>
        <CrimsonDivider label={t("dividers.beforeAfter")} />
        <Reveal><BeforeAfter /></Reveal>
        <CrimsonDivider label={t("dividers.todayVs")} />
        <Reveal><Compare /></Reveal>
        <CrimsonDivider label={t("dividers.roi")} />
        <Reveal><RoiCalculator /></Reveal>
        <CrimsonDivider label={t("dividers.engagement")} />
        <Reveal><Doctors /></Reveal>
        <CrimsonDivider label={t("dividers.getStarted")} />
        <Reveal><CTA /></Reveal>
        <CrimsonDivider label={t("dividers.onboard")} />
        <Reveal><ClinicSignup /></Reveal>
        <CrimsonDivider label={t("dividers.questions")} />
        <Reveal><FAQ /></Reveal>
          <CrimsonDivider label={t("dividers.contacts")} />
          <Reveal><Contacts /></Reveal>
        <CrimsonDivider label={t("dividers.partners")} />
        <Reveal><Partners /></Reveal>
      </main>
      <AIAvatar />
      <Footer />
    </div>
  );
};

export default Index;

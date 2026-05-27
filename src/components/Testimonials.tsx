import { UserCheck, Clock, FileText, Bell, ShieldCheck } from "lucide-react";

const Testimonials = () => {
  const expectations = [
    { icon: UserCheck, title: "Every site visitor served", desc: "Proactive AI greets every visitor, asks about symptoms, and converts silent traffic into bookings." },
    { icon: Clock, title: "Hours of admin reclaimed", desc: "Free your front desk and clinicians from repetitive intake and scheduling work." },
    { icon: FileText, title: "Doctor-ready SOAP notes", desc: "Each visit is transcribed and structured into a report your doctor can sign in seconds." },
    { icon: Bell, title: "Automated follow-ups", desc: "Reminders, recall, and adherence nudges run on autopilot — in multiple languages." },
    { icon: ShieldCheck, title: "EU & US compliant by default", desc: "GDPR + EU AI Act for EU clinics. HIPAA + BAA for US clinics. Data hosted in your region." },
  ];

  return (
    <section id="testimonials" className="section-padding relative bg-secondary/20">
      <div className="container-tight">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <span className="text-sm font-semibold text-primary uppercase tracking-wider">What your clinic can expect</span>
          <h2 className="text-3xl md:text-5xl font-bold mt-3 mb-4">
            Built for clinics that <span className="text-gradient-animated">don't want to scale headcount</span>.
          </h2>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {expectations.map((e, i) => (
            <div key={i} className="card-elevated card-hover p-6">
              <div className="w-12 h-12 rounded-xl glass flex items-center justify-center mb-4">
                <e.icon className="w-6 h-6 text-primary" />
              </div>
              <h3 className="font-semibold text-lg mb-2">{e.title}</h3>
              <p className="text-sm text-muted-foreground leading-relaxed">{e.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Testimonials;

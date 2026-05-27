import { MousePointer2, Mic, FileSignature } from "lucide-react";

const HowItWorks = () => {
  const steps = [
    { n: "01", icon: MousePointer2, title: "Visitor Lands", desc: "A patient lands on your clinic site. The AI avatar proactively greets them in their language." },
    { n: "02", icon: Mic, title: "AI Intake", desc: "It asks doctor-grade questions, triages urgency, routes to the right specialist, and books the slot." },
    { n: "03", icon: FileSignature, title: "Doctor Signs", desc: "Your doctor opens a ready pre-visit report, sees the patient, signs the consult, and finalises care — done." },
  ];

  return (
    <section id="how-it-works" className="section-padding relative bg-secondary/20">
      <div className="container-tight">
        <div className="text-center max-w-3xl mx-auto mb-16">
          <span className="text-sm font-semibold text-primary uppercase tracking-wider">How It Works</span>
          <h2 className="text-3xl md:text-5xl font-bold mt-3 mb-4">
            <span className="text-gradient-animated">Three steps</span> from website visit to signed report.
          </h2>
        </div>

        <div className="grid md:grid-cols-3 gap-8">
          {steps.map((s, i) => (
            <div key={i} className="card-elevated card-hover p-8 relative">
              <span className="absolute top-4 right-6 text-5xl font-bold text-primary/20">{s.n}</span>
              <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/30 flex items-center justify-center mb-5">
                <s.icon className="w-7 h-7 text-primary" />
              </div>
              <h3 className="font-semibold text-xl mb-3">{s.title}</h3>
              <p className="text-muted-foreground leading-relaxed">{s.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default HowItWorks;

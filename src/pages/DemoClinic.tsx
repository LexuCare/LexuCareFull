import React, { useEffect } from "react";
import { motion } from "framer-motion";
import {
  Stethoscope,
  HeartPulse,
  Activity,
  CalendarCheck,
  Star,
  ArrowRight,
  ShieldCheck,
  Clock,
  Phone,
} from "lucide-react";
import { Button } from "@/components/ui/button";

const CLINIC_ID = "11111111-1111-4111-8111-111111111111";

export default function DemoClinic() {
  // Inject the actual embed script to simulate exactly how a 3rd party site would use it.
  useEffect(() => {
    // @ts-ignore
    window.LexuCare = {
      clinicId: CLINIC_ID,
      appOrigin: window.location.origin,
    };

    const script = document.createElement("script");
    script.src = "/embed.js?v=" + Date.now();
    script.async = true;
    document.head.appendChild(script);

    return () => {
      // Cleanup for hot reloads / navigation
      const el = document.getElementById("lexucare-embed-root");
      if (el) el.remove();
      // @ts-ignore
      delete window.__LexuCareLoaded;
    };
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans selection:bg-blue-200">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur-md border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-2 text-2xl font-bold tracking-tight text-slate-900">
            <HeartPulse className="w-8 h-8 text-blue-600" />
            <span>MediCore <span className="font-light">Health</span></span>
          </div>
          <nav className="hidden md:flex gap-8 text-sm font-medium text-slate-600">
            <a href="#" className="hover:text-blue-600 transition-colors">Specialties</a>
            <a href="#" className="hover:text-blue-600 transition-colors">Our Doctors</a>
            <a href="#" className="hover:text-blue-600 transition-colors">Patient Portal</a>
            <a href="#" className="hover:text-blue-600 transition-colors">Contact</a>
          </nav>
          <div className="flex items-center gap-4">
            <div className="hidden lg:flex items-center gap-2 text-sm font-medium text-slate-600">
              <Phone className="w-4 h-4" />
              <span>+49 30 1234 5678</span>
            </div>
            <Button className="rounded-full px-6 bg-blue-600 hover:bg-blue-700 text-white shadow-lg shadow-blue-200">
              Book Appointment
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero Section */}
        <section className="relative pt-24 pb-32 overflow-hidden">
          <div className="absolute inset-0 bg-gradient-to-b from-blue-50/50 to-white -z-10" />
          
          {/* Decorative blur blobs */}
          <div className="absolute top-0 right-0 -translate-y-12 translate-x-1/3 w-96 h-96 bg-blue-400/20 rounded-full blur-3xl -z-10" />
          <div className="absolute bottom-0 left-0 translate-y-1/3 -translate-x-1/3 w-96 h-96 bg-cyan-400/20 rounded-full blur-3xl -z-10" />

          <div className="max-w-7xl mx-auto px-6 grid lg:grid-cols-2 gap-16 items-center">
            <motion.div 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6 }}
              className="max-w-2xl"
            >
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-100 text-blue-700 text-sm font-medium mb-8">
                <Star className="w-4 h-4 fill-blue-700" />
                Rated #1 Clinic in Berlin
              </div>
              <h1 className="text-5xl lg:text-7xl font-extrabold tracking-tight leading-[1.1] mb-6 text-slate-900">
                Next-generation <br/>
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-cyan-500">
                  healthcare
                </span> for you.
              </h1>
              <p className="text-lg lg:text-xl text-slate-600 mb-10 leading-relaxed">
                Experience world-class medical care with our team of renowned specialists. 
                We combine advanced technology with compassionate care to ensure your well-being.
              </p>
              
              <div className="flex flex-col sm:flex-row gap-4">
                <Button size="lg" className="rounded-full h-14 px-8 text-base bg-slate-900 hover:bg-slate-800 text-white shadow-xl shadow-slate-200">
                  Find a Doctor <ArrowRight className="ml-2 w-5 h-5" />
                </Button>
                <Button size="lg" variant="outline" className="rounded-full h-14 px-8 text-base border-slate-300 text-slate-700 hover:bg-slate-100">
                  View Specialties
                </Button>
              </div>

              <div className="mt-12 flex items-center gap-8">
                <div className="flex items-center -space-x-4">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="w-12 h-12 rounded-full border-2 border-white bg-slate-200 overflow-hidden">
                      <img src={`https://i.pravatar.cc/100?img=${i + 10}`} alt="Patient" className="w-full h-full object-cover" />
                    </div>
                  ))}
                </div>
                <div className="text-sm">
                  <div className="flex text-yellow-400">
                    {[...Array(5)].map((_, i) => <Star key={i} className="w-4 h-4 fill-current" />)}
                  </div>
                  <span className="font-medium text-slate-900">4.9/5</span> from over 2,000 patients
                </div>
              </div>
            </motion.div>

            <motion.div 
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.8, delay: 0.2 }}
              className="relative hidden lg:block"
            >
              <div className="absolute inset-0 bg-gradient-to-tr from-blue-600 to-cyan-400 rounded-[3rem] rotate-3 opacity-10" />
              <img 
                src="https://images.unsplash.com/photo-1638202993928-7267aad84c31?q=80&w=1200&auto=format&fit=crop" 
                alt="Modern Clinic" 
                className="relative z-10 rounded-[3rem] shadow-2xl object-cover h-[600px] w-full border-8 border-white"
              />
              
              {/* Floating Badge */}
              <div className="absolute bottom-10 -left-10 z-20 bg-white rounded-2xl p-6 shadow-2xl border border-slate-100 animate-bounce" style={{ animationDuration: '3s' }}>
                <div className="flex items-center gap-4">
                  <div className="bg-blue-100 p-3 rounded-full text-blue-600">
                    <Activity className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="text-sm text-slate-500 font-medium">Available Now</div>
                    <div className="font-bold text-slate-900">24/7 Telehealth</div>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Features Section */}
        <section className="py-24 bg-white">
          <div className="max-w-7xl mx-auto px-6">
            <div className="text-center max-w-2xl mx-auto mb-16">
              <h2 className="text-3xl font-bold text-slate-900 mb-4">Why Choose MediCore?</h2>
              <p className="text-slate-600">We prioritize your health above all else, providing comprehensive care tailored to your specific needs.</p>
            </div>
            
            <div className="grid md:grid-cols-3 gap-8">
              {[
                { icon: Stethoscope, title: "Expert Specialists", desc: "Our doctors are board-certified leaders in their respective fields with decades of experience." },
                { icon: Clock, title: "Zero Wait Time", desc: "Through our AI-powered booking system, you get seen exactly when you need to be." },
                { icon: ShieldCheck, title: "Secure Records", desc: "Your medical history is encrypted and safely stored, accessible only to you and your doctor." }
              ].map((feature, i) => (
                <div key={i} className="p-8 rounded-3xl bg-slate-50 hover:bg-slate-100 transition-colors border border-slate-100">
                  <div className="w-14 h-14 rounded-2xl bg-white shadow-sm flex items-center justify-center text-blue-600 mb-6">
                    <feature.icon className="w-7 h-7" />
                  </div>
                  <h3 className="text-xl font-bold text-slate-900 mb-3">{feature.title}</h3>
                  <p className="text-slate-600 leading-relaxed">{feature.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

      </main>

      {/* Footer */}
      <footer className="bg-slate-900 py-12 border-t border-slate-800">
        <div className="max-w-7xl mx-auto px-6 text-center text-slate-400 text-sm">
          <p>© 2026 MediCore Health. All rights reserved. Demo Clinic for LexuCare.</p>
        </div>
      </footer>
    </div>
  );
}

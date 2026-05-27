import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Building2, Loader2 } from "lucide-react";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/hooks/use-toast";

const signUpSchema = z.object({
  clinicName: z.string().trim().min(2, "Clinic name is required").max(120),
  contactName: z.string().trim().min(2, "Your name is required").max(120),
  email: z.string().trim().email("Invalid email").max(255),
  password: z.string().min(8, "Min 8 characters").max(72),
});

const ClinicAuth = () => {
  const navigate = useNavigate();
  const { user, loading } = useAuth();
  const [submitting, setSubmitting] = useState(false);

  // Sign-in
  const [signInEmail, setSignInEmail] = useState("");
  const [signInPassword, setSignInPassword] = useState("");

  // Sign-up
  const [clinicName, setClinicName] = useState("");
  const [contactName, setContactName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  useEffect(() => {
    if (!loading && user) navigate("/clinic/dashboard");
  }, [user, loading, navigate]);

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem("clinic_signup_prefill");
      if (raw) {
        const p = JSON.parse(raw);
        if (p.clinicName) setClinicName(p.clinicName);
        if (p.contactName) setContactName(p.contactName);
        if (p.email) setEmail(p.email);
        sessionStorage.removeItem("clinic_signup_prefill");
      }
    } catch {
      // ignore
    }
  }, []);

  const handleSignIn = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: signInEmail,
      password: signInPassword,
    });
    setSubmitting(false);
    if (error) {
      toast({ title: "Sign-in failed", description: error.message, variant: "destructive" });
      return;
    }
    navigate("/clinic/dashboard");
  };

  const handleSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = signUpSchema.safeParse({ clinicName, contactName, email, password });
    if (!parsed.success) {
      toast({
        title: "Check your details",
        description: parsed.error.issues[0]?.message ?? "Invalid input",
        variant: "destructive",
      });
      return;
    }
    setSubmitting(true);
    const redirectUrl = `${window.location.origin}/clinic/dashboard`;
    const { data, error } = await supabase.auth.signUp({
      email: parsed.data.email,
      password: parsed.data.password,
      options: {
        emailRedirectTo: redirectUrl,
        data: {
          full_name: parsed.data.contactName,
          clinic_name: parsed.data.clinicName,
        },
      },
    });
    if (error) {
      setSubmitting(false);
      toast({ title: "Sign-up failed", description: error.message, variant: "destructive" });
      return;
    }

    // Try to create clinic record now (works if session is returned, e.g. auto-confirm)
    if (data.user && data.session) {
      await supabase.from("clinics").insert({
        user_id: data.user.id,
        clinic_name: parsed.data.clinicName,
        contact_name: parsed.data.contactName,
        email: parsed.data.email,
      });
      setSubmitting(false);
      toast({ title: "Welcome to LexuCare", description: "Your clinic workspace is ready." });
      navigate("/clinic/dashboard");
      return;
    }

    setSubmitting(false);
    toast({
      title: "Check your inbox",
      description: "Confirm your email to activate your clinic workspace.",
    });
  };

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="container-tight py-6">
        <Link to="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground">
          ← Back to LexuCare
        </Link>
      </header>
      <main className="flex-1 flex items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10 text-primary mb-4">
              <Building2 className="w-7 h-7" />
            </div>
            <h1 className="text-3xl font-bold mb-2">Clinic Portal</h1>
            <p className="text-muted-foreground">Sign in or onboard your clinic to LexuCare</p>
          </div>

          <div className="card-elevated p-6 md:p-8">
            <Tabs defaultValue="signup" className="w-full">
              <TabsList className="grid w-full grid-cols-2 mb-6">
                <TabsTrigger value="signup">Sign Up</TabsTrigger>
                <TabsTrigger value="signin">Sign In</TabsTrigger>
              </TabsList>

              <TabsContent value="signup">
                <form onSubmit={handleSignUp} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="clinicName">Clinic name</Label>
                    <Input id="clinicName" value={clinicName} onChange={(e) => setClinicName(e.target.value)} placeholder="Riga Family Clinic" required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="contactName">Your name</Label>
                    <Input id="contactName" value={contactName} onChange={(e) => setContactName(e.target.value)} placeholder="Dr. Anna Berzina" required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signupEmail">Work email</Label>
                    <Input id="signupEmail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="anna@clinic.com" required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signupPassword">Password</Label>
                    <Input id="signupPassword" type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" required />
                  </div>
                  <Button type="submit" variant="hero" size="lg" className="w-full" disabled={submitting}>
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create clinic workspace"}
                  </Button>
                  <p className="text-xs text-muted-foreground text-center">
                    14-day free trial. No credit card required.
                  </p>
                </form>
              </TabsContent>

              <TabsContent value="signin">
                <form onSubmit={handleSignIn} className="space-y-4">
                  <div className="space-y-2">
                    <Label htmlFor="signInEmail">Email</Label>
                    <Input id="signInEmail" type="email" value={signInEmail} onChange={(e) => setSignInEmail(e.target.value)} required />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="signInPassword">Password</Label>
                    <Input id="signInPassword" type="password" value={signInPassword} onChange={(e) => setSignInPassword(e.target.value)} required />
                  </div>
                  <Button type="submit" variant="hero" size="lg" className="w-full" disabled={submitting}>
                    {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : "Sign in"}
                  </Button>
                </form>
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </main>
    </div>
  );
};

export default ClinicAuth;
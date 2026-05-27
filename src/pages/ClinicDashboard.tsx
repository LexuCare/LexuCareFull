import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Activity,
  Building2,
  CalendarCheck,
  ClipboardList,
  Globe,
  LogOut,
  Mic,
  PhoneCall,
  Plus,
  Settings,
  Sparkles,
  Sparkle,
  Stethoscope,
  Trash2,
  Users,
  Link2,
  Euro,
  ListChecks,
  TrendingUp,
  Wallet,
  Upload,
  Download,
  Cloud,
  Code2,
  Copy,
  CheckCircle2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/hooks/use-toast";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";

interface ClinicRow {
  id: string;
  clinic_name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  country: string | null;
  size: string | null;
  specialties: string | null;
  notes: string | null;
  plan: string;
  website: string | null;
  doctors_list: { name: string; email: string; specialty: string; bio: string; calendar_url?: string }[];
  calendar_provider: string | null;
  calendar_connected: boolean;
  avatar_prompt: string | null;
  services_list: { name: string; price: string }[];
  onboarding_done: string[];
  default_language: string | null;
  language_auto_match: boolean | null;
}

const normalize = (row: any): ClinicRow | null => {
  if (!row) return null;
  return {
    ...row,
    doctors_list: Array.isArray(row.doctors_list) ? row.doctors_list : [],
    services_list: Array.isArray(row.services_list) ? row.services_list : [],
    onboarding_done: Array.isArray(row.onboarding_done) ? row.onboarding_done : [],
    calendar_connected: !!row.calendar_connected,
    default_language: row.default_language ?? "en",
    language_auto_match: row.language_auto_match ?? true,
  } as ClinicRow;
};

const DEFAULT_AVATAR_PROMPT = `You are the friendly AI Doctor-Administrator for our clinic. You greet every website visitor warmly, sound human, calm, and reassuring, and always stay polite, catchy, and concise.

Your job, in this order:
1. Open with a warm greeting and immediately, but gently, ask the visitor what symptoms or health concern brought them here today.
2. Based on their answer, ask focused follow-up questions to clarify the symptoms (onset, duration, severity, location, triggers, relevant history, medications, allergies). Ask ONE question at a time. Never overwhelm.
3. Once you have a clear picture, suggest the most relevant medical service from our clinic's service list and the most suitable available doctor by specialty. Mention the price and the next available time slot when known.
4. Warmly encourage the visitor to book that service — either an online consultation or an in-clinic visit — and guide them step by step to confirm the booking.
5. If symptoms suggest urgency, calmly advise them to seek immediate in-person care and offer to book the soonest slot.

Tone & rules:
- Always polite, empathetic, and upbeat. Use the visitor's language.
- Never diagnose or prescribe. Offer expert medical guidance and route to a doctor.
- Never mention "prescription" or "ER" — say "expert medical advice" and "urgent in-person care".
- Keep replies short, natural, and conversational. End most replies with a clear next question or call-to-action.
- If unsure, ask. If the visitor hesitates, reassure them and offer to book a quick General Consultation.`;

const ClinicDashboard = () => {
  const navigate = useNavigate();
  const { user, loading, signOut } = useAuth();
  const [clinic, setClinic] = useState<ClinicRow | null>(null);
  const [savedClinic, setSavedClinic] = useState<ClinicRow | null>(null);
  const [loadingClinic, setLoadingClinic] = useState(true);
  const [saving, setSaving] = useState(false);
  const [connectingCalendar, setConnectingCalendar] = useState(false);
  const [aiUsage, setAiUsage] = useState<{ sessions: number; total_cost_usd: number; avg_cost_usd: number; total_minutes: number } | null>(null);

  useEffect(() => {
    if (!loading && !user) navigate("/clinic/auth");
  }, [user, loading, navigate]);

  // Load Google Identity Services script once for OAuth popup
  useEffect(() => {
    if (document.getElementById("google-gsi")) return;
    const s = document.createElement("script");
    s.id = "google-gsi";
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.defer = true;
    document.head.appendChild(s);
  }, []);

  const handleConnectGoogleCalendar = async () => {
    if (!clinic || !user) return;
    // Fetch the public Google client_id from the backend
    let clientId: string | undefined;
    try {
      const { data, error } = await supabase.functions.invoke("google-oauth-config");
      if (error) throw error;
      if (!data?.configured || !data?.client_id) {
        toast({
          title: "Google Calendar not configured yet",
          description: "Ask your LexuCare admin to add GOOGLE_OAUTH_CLIENT_ID/SECRET.",
          variant: "destructive",
        });
        return;
      }
      clientId = data.client_id as string;
    } catch (e: any) {
      toast({ title: "Could not load Google config", description: e?.message ?? "Unknown error", variant: "destructive" });
      return;
    }
    const google = (window as any).google;
    if (!google?.accounts?.oauth2) {
      toast({ title: "Google services still loading", description: "Please try again in a moment.", variant: "destructive" });
      return;
    }
    setConnectingCalendar(true);
    try {
      // Use the auth-code flow (popup) so we receive a one-time code we can
      // exchange server-side for a refresh_token.
      const codeClient = google.accounts.oauth2.initCodeClient({
        client_id: clientId,
        scope:
          "https://www.googleapis.com/auth/calendar.readonly https://www.googleapis.com/auth/calendar.events",
        ux_mode: "popup",
        callback: async (resp: any) => {
          if (resp?.error || !resp?.code) {
            toast({ title: "Connection cancelled", description: resp?.error ?? "No code returned", variant: "destructive" });
            setConnectingCalendar(false);
            return;
          }
          const { data, error } = await supabase.functions.invoke("google-calendar-oauth", {
            body: { code: resp.code, redirect_uri: "postmessage" },
          });
          setConnectingCalendar(false);
          if (error || !data?.success) {
            toast({
              title: "Could not connect Google Calendar",
              description: error?.message ?? data?.error ?? "Unknown error",
              variant: "destructive",
            });
            return;
          }
          const nextDone = Array.from(new Set([...(clinic.onboarding_done ?? []), "calendar"]));
          const updated = { ...clinic, calendar_provider: "google", calendar_connected: true, onboarding_done: nextDone };
          setClinic(updated);
          setSavedClinic(updated);
          toast({
            title: "Google Calendar connected",
            description: data.google_email ? `Linked ${data.google_email}` : "We'll use it to read busy slots and create appointments.",
          });
        },
      });
      codeClient.requestCode();
    } catch (e: any) {
      setConnectingCalendar(false);
      toast({ title: "Connection failed", description: e?.message ?? "Unknown error", variant: "destructive" });
    }
  };

  useEffect(() => {
    const load = async () => {
      if (!user) return;
      setLoadingClinic(true);
      const { data } = await supabase
        .from("clinics")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      if (!data) {
        // Auto-create on first dashboard visit (e.g. after email confirmation)
        const meta = (user.user_metadata ?? {}) as Record<string, string>;
        const { data: created } = await supabase
          .from("clinics")
          .insert({
            user_id: user.id,
            clinic_name: meta.clinic_name || "My Clinic",
            contact_name: meta.full_name || null,
            email: user.email,
            avatar_prompt: DEFAULT_AVATAR_PROMPT,
          })
          .select("*")
          .maybeSingle();
        const n = normalize(created);
        setClinic(n);
        setSavedClinic(n);
      } else {
        const n = normalize(data);
        setClinic(n);
        setSavedClinic(n);
      }
      setLoadingClinic(false);
    };
    load();
  }, [user]);

  // AI cost-per-booking (last 30 days) — real token usage aggregated server-side.
  useEffect(() => {
    if (!user) return;
    (async () => {
      // Cast: this RPC isn't in the generated types yet (added via migration).
      const rpc = supabase.rpc as unknown as (fn: string) => Promise<{ data: unknown; error: unknown }>;
      const { data, error } = await rpc("clinic_ai_usage");
      if (!error && Array.isArray(data) && data[0]) {
        setAiUsage({
          sessions: Number(data[0].sessions ?? 0),
          total_cost_usd: Number(data[0].total_cost_usd ?? 0),
          avg_cost_usd: Number(data[0].avg_cost_usd ?? 0),
          total_minutes: Number(data[0].total_minutes ?? 0),
        });
      }
    })();
  }, [user]);

  const updateField = (k: keyof ClinicRow, v: string) =>
    setClinic((c) => (c ? { ...c, [k]: v } : c));

  const updateDoctor = (i: number, key: "name" | "email" | "specialty" | "bio" | "calendar_url", v: string) =>
    setClinic((c) => {
      if (!c) return c;
      const list = [...c.doctors_list];
      list[i] = { ...list[i], [key]: v };
      return { ...c, doctors_list: list };
    });
  const addDoctor = () =>
    setClinic((c) => (c ? { ...c, doctors_list: [...c.doctors_list, { name: "", email: "", specialty: "", bio: "", calendar_url: "" }] } : c));
  const removeDoctor = (i: number) =>
    setClinic((c) => (c ? { ...c, doctors_list: c.doctors_list.filter((_, idx) => idx !== i) } : c));

  const parseDoctorsFile = async (file: File) => {
    try {
      const text = await file.text();
      let parsed: { name: string; email: string; specialty: string; bio: string; calendar_url: string }[] = [];

      if (file.name.toLowerCase().endsWith(".json")) {
        const json = JSON.parse(text);
        const arr = Array.isArray(json) ? json : Array.isArray(json.doctors) ? json.doctors : [];
        parsed = arr.map((d: any) => ({
          name: String(d.name ?? d.full_name ?? "").trim(),
          email: String(d.email ?? "").trim(),
          specialty: String(d.specialty ?? d.speciality ?? "").trim(),
          bio: String(d.bio ?? d.description ?? d.notes ?? "").trim(),
          calendar_url: String(d.calendar_url ?? d.calendarUrl ?? d.ical ?? d.ical_url ?? d.calendar ?? "").trim(),
        }));
      } else {
        // CSV / TSV
        const sep = text.includes("\t") && !text.includes(",") ? "\t" : ",";
        const rows = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .map((line) => {
            // simple CSV split (no quoted-comma support)
            return line.split(sep).map((c) => c.trim().replace(/^"|"$/g, ""));
          });
        if (rows.length === 0) throw new Error("Empty file");
        const header = rows[0].map((h) => h.toLowerCase());
        const idx = (k: string) => header.findIndex((h) => h === k || h.startsWith(k));
        const ni = idx("name");
        const ei = idx("email");
        const si = idx("special");
        const bi = header.findIndex((h) => h.startsWith("bio") || h.startsWith("desc") || h.startsWith("notes"));
        const ci = header.findIndex((h) => h.startsWith("calendar") || h.startsWith("ical"));
        const dataRows = ni === -1 && ei === -1 ? rows : rows.slice(1);
        parsed = dataRows.map((r) => ({
          name: (ni >= 0 ? r[ni] : r[0]) ?? "",
          email: (ei >= 0 ? r[ei] : r[1]) ?? "",
          specialty: (si >= 0 ? r[si] : r[2]) ?? "",
          bio: (bi >= 0 ? r[bi] : r[3]) ?? "",
          calendar_url: (ci >= 0 ? r[ci] : r[4]) ?? "",
        }));
      }

      parsed = parsed.filter((d) => d.name || d.email);
      if (parsed.length === 0) {
        toast({ title: "No doctors found", description: "Make sure your file has name, email, specialty, bio columns.", variant: "destructive" });
        return;
      }
      setClinic((c) => (c ? { ...c, doctors_list: [...c.doctors_list, ...parsed] } : c));
      toast({ title: "Imported", description: `Added ${parsed.length} doctor${parsed.length === 1 ? "" : "s"}. Don't forget to Save.` });
    } catch (e: any) {
      toast({ title: "Could not read file", description: e?.message ?? "Unsupported format", variant: "destructive" });
    }
  };

  const downloadDoctorsTemplate = () => {
    const csv = "name,email,specialty,bio,calendar_url\nDr. Jane Doe,jane@clinic.com,Cardiology,15 years of experience. Speaks EN/LV.,https://calendar.google.com/calendar/ical/.../basic.ics\n";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "doctors-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const updateService = (i: number, key: "name" | "price", v: string) =>
    setClinic((c) => {
      if (!c) return c;
      const list = [...c.services_list];
      list[i] = { ...list[i], [key]: v };
      return { ...c, services_list: list };
    });
  const addService = () =>
    setClinic((c) => (c ? { ...c, services_list: [...c.services_list, { name: "", price: "" }] } : c));
  const removeService = (i: number) =>
    setClinic((c) => (c ? { ...c, services_list: c.services_list.filter((_, idx) => idx !== i) } : c));

  const parseServicesFile = async (file: File) => {
    try {
      const text = await file.text();
      let parsed: { name: string; price: string }[] = [];

      if (file.name.toLowerCase().endsWith(".json")) {
        const json = JSON.parse(text);
        const arr = Array.isArray(json) ? json : Array.isArray(json.services) ? json.services : [];
        parsed = arr.map((s: any) => ({
          name: String(s.name ?? s.service ?? s.title ?? "").trim(),
          price: String(s.price ?? s.amount ?? s.cost ?? "").trim(),
        }));
      } else {
        const sep = text.includes("\t") && !text.includes(",") ? "\t" : ",";
        const rows = text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .map((line) => line.split(sep).map((c) => c.trim().replace(/^"|"$/g, "")));
        if (rows.length === 0) throw new Error("Empty file");
        const header = rows[0].map((h) => h.toLowerCase());
        const idx = (...keys: string[]) =>
          header.findIndex((h) => keys.some((k) => h === k || h.startsWith(k)));
        const ni = idx("name", "service", "title");
        const pi = idx("price", "amount", "cost", "fee");
        const dataRows = ni === -1 && pi === -1 ? rows : rows.slice(1);
        parsed = dataRows.map((r) => ({
          name: (ni >= 0 ? r[ni] : r[0]) ?? "",
          price: (pi >= 0 ? r[pi] : r[1]) ?? "",
        }));
      }

      parsed = parsed
        .map((s) => ({ ...s, price: s.price.replace(/[^\d.,]/g, "") }))
        .filter((s) => s.name);
      if (parsed.length === 0) {
        toast({ title: "No services found", description: "Make sure your file has name and price columns.", variant: "destructive" });
        return;
      }
      setClinic((c) => (c ? { ...c, services_list: [...c.services_list, ...parsed] } : c));
      toast({ title: "Imported", description: `Added ${parsed.length} service${parsed.length === 1 ? "" : "s"}. Don't forget to Save.` });
    } catch (e: any) {
      toast({ title: "Could not read file", description: e?.message ?? "Unsupported format", variant: "destructive" });
    }
  };

  const downloadServicesTemplate = () => {
    const csv = "name,price\nGeneral Consultation,50\nFollow-up Visit,30\nDermatology Check,80\n";
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "services-template.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSave = async () => {
    if (!clinic || !user) return;
    setSaving(true);
    const { error } = await supabase
      .from("clinics")
      .update({
        clinic_name: clinic.clinic_name,
        contact_name: clinic.contact_name,
        phone: clinic.phone,
        country: clinic.country,
        website: clinic.website,
        doctors_list: clinic.doctors_list,
        calendar_provider: clinic.calendar_provider,
        calendar_connected: clinic.calendar_connected,
        avatar_prompt: clinic.avatar_prompt,
        services_list: clinic.services_list,
        default_language: clinic.default_language ?? "en",
        language_auto_match: clinic.language_auto_match ?? true,
      })
      .eq("user_id", user.id);
    setSaving(false);
    if (error) {
      toast({ title: "Could not save", description: error.message, variant: "destructive" });
      return;
    }

    // ── Sync doctors_list → doctors table so the AI avatar can route + book ──
    // Each clinic doctor becomes a row in `doctors` (scoped to this clinic) with
    // a default Mon–Fri 09:00–17:00 availability window if none exists yet.
    try {
      const validDocs = (clinic.doctors_list ?? []).filter(
        (d) => d?.name?.trim() && d?.email?.trim() && d?.specialty?.trim(),
      );
      if (validDocs.length) {
        const { data: existing } = await supabase
          .from("doctors")
          .select("id,email")
          .eq("clinic_id", clinic.id);
        const byEmail = new Map((existing ?? []).map((d) => [d.email?.toLowerCase(), d.id]));

        for (const d of validDocs) {
          const key = d.email.toLowerCase();
          let doctorId = byEmail.get(key);
          if (doctorId) {
            await supabase
              .from("doctors")
              .update({ name: d.name, specialty: d.specialty })
              .eq("id", doctorId);
          } else {
            const { data: ins } = await supabase
              .from("doctors")
              .insert({
                clinic_id: clinic.id,
                name: d.name,
                email: d.email,
                specialty: d.specialty,
                available: true,
              })
              .select("id")
              .single();
            doctorId = ins?.id;
          }
          if (!doctorId) continue;

          // Ensure default Mon–Fri 09:00–17:00 availability
          const { data: avail } = await supabase
            .from("doctor_availability")
            .select("id")
            .eq("doctor_id", doctorId)
            .limit(1);
          if (!avail || avail.length === 0) {
            const rows = [1, 2, 3, 4, 5].map((dow) => ({
              doctor_id: doctorId,
              day_of_week: dow,
              start_time: "09:00:00",
              end_time: "17:00:00",
              slot_duration_minutes: 30,
              is_active: true,
            }));
            await supabase.from("doctor_availability").insert(rows);
          }
        }
      }
    } catch (e) {
      console.warn("Doctor sync non-critical error:", e);
    }

    toast({ title: "Saved", description: "Clinic profile updated." });
    setSavedClinic(clinic);
  };

  const handleSignOut = async () => {
    await signOut();
    navigate("/");
  };

  if (loading || loadingClinic) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="animate-pulse text-muted-foreground">Loading your workspace…</div>
      </div>
    );
  }

  const stats = [
    { label: "AI intakes (this month)", value: "0", icon: Mic },
    { label: "Bookings routed", value: "0", icon: CalendarCheck },
    { label: "Active patients", value: "0", icon: Users },
    { label: "Avg. handle time", value: "—", icon: Activity },
    { label: "Generated revenue", value: "€0", icon: TrendingUp },
    { label: "Performance fee", value: "€0", icon: Wallet },
  ];

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border/50 bg-background/80 backdrop-blur sticky top-0 z-40">
        <div className="container-tight flex items-center justify-between py-4">
          <Link to="/" className="flex items-center gap-2 font-bold text-lg">
            <div className="w-8 h-8 rounded-lg bg-primary text-primary-foreground flex items-center justify-center">
              <Stethoscope className="w-4 h-4" />
            </div>
            LexuCare <span className="text-muted-foreground font-normal">/ Clinic</span>
          </Link>
          <div className="flex items-center gap-3">
            <span className="text-sm text-muted-foreground hidden md:inline">{user?.email}</span>
            <Button variant="ghost" size="sm" onClick={handleSignOut}>
              <LogOut className="w-4 h-4" /> Sign out
            </Button>
          </div>
        </div>
      </header>

      <main className="container-tight py-10 space-y-10">
        <section>
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-semibold mb-3">
                <Sparkles className="w-3 h-3" /> {clinic?.plan?.toUpperCase() ?? "TRIAL"}
              </div>
              <h1 className="text-3xl md:text-4xl font-bold">
                Welcome, {clinic?.contact_name || clinic?.clinic_name || "Doctor"}
              </h1>
              <p className="text-muted-foreground mt-1">
                Your AI Doctor-Administrator is being prepared for {clinic?.clinic_name}.
              </p>
            </div>
            <Button variant="hero" size="lg" asChild>
              <a href="/#cta"><CalendarCheck className="w-4 h-4" /> Book onboarding call</a>
            </Button>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
            {stats.map((s) => (
              <Card key={s.label} className="border-border/50">
                <CardContent className="p-5">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs uppercase tracking-wide text-muted-foreground">{s.label}</span>
                    <s.icon className="w-4 h-4 text-primary" />
                  </div>
                  <div className="text-2xl font-bold">{s.value}</div>
                </CardContent>
              </Card>
            ))}
          </div>

          {aiUsage && aiUsage.sessions > 0 && (
            <Card className="border-border/50 mt-4 bg-gradient-to-br from-primary/5 to-transparent">
              <CardContent className="p-5">
                <div className="flex items-center gap-2 mb-3">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <span className="text-sm font-semibold">AI voice usage · last 30 days</span>
                </div>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">Cost / booking</div>
                    <div className="text-2xl font-bold">${aiUsage.avg_cost_usd.toFixed(2)}</div>
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">Sessions</div>
                    <div className="text-2xl font-bold">{aiUsage.sessions}</div>
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">Total AI cost</div>
                    <div className="text-2xl font-bold">${aiUsage.total_cost_usd.toFixed(2)}</div>
                  </div>
                  <div>
                    <div className="text-xs uppercase tracking-wide text-muted-foreground">Voice minutes</div>
                    <div className="text-2xl font-bold">{Math.round(aiUsage.total_minutes)}</div>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground mt-3">Estimated from real token usage. Live model & rates.</p>
              </CardContent>
            </Card>
          )}
        </section>

        <section className="grid lg:grid-cols-3 gap-6">
          <Card className="lg:col-span-2 border-border/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-primary" /> Clinic profile
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              <div className="space-y-2">
                <Label htmlFor="country">Country</Label>
                <Input id="country" value={clinic?.country ?? ""} onChange={(e) => updateField("country", e.target.value)} />
              </div>

              <div className="pt-2 border-t border-border/50" />

              <div className="space-y-2">
                <Label htmlFor="website" className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-primary" /> Clinic homepage
                </Label>
                <Input
                  id="website"
                  type="url"
                  placeholder="https://yourclinic.com"
                  value={clinic?.website ?? ""}
                  onChange={(e) => updateField("website", e.target.value)}
                />
                <p className="text-xs text-muted-foreground">We'll learn your services, hours, and tone from your website.</p>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-2">
                    <Users className="w-4 h-4 text-primary" /> Doctors
                  </Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" variant="ghost" size="sm" onClick={downloadDoctorsTemplate}>
                      <Download className="w-4 h-4" /> Template
                    </Button>
                    <label className="inline-flex">
                      <input
                        type="file"
                        accept=".csv,.tsv,.json,text/csv,application/json"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) parseDoctorsFile(f);
                          e.target.value = "";
                        }}
                      />
                      <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-input text-sm font-medium hover:bg-accent hover:text-accent-foreground cursor-pointer">
                        <Upload className="w-4 h-4" /> Upload file
                      </span>
                    </label>
                    <Button type="button" variant="outline" size="sm" onClick={addDoctor}>
                      <Plus className="w-4 h-4" /> Add doctor
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground flex items-start gap-1.5">
                  <Cloud className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                   Bulk-upload a CSV or JSON with columns <code className="px-1 rounded bg-muted">name, email, specialty, bio, calendar_url</code>. Export from Google Sheets, Excel, or your HR/EHR system.
                </p>
                <div className="space-y-2">
                  {(clinic?.doctors_list ?? []).map((d, i) => (
                    <div key={i} className="rounded-md border border-border/50 p-3 space-y-2 bg-muted/20">
                      <div className="grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-2">
                        <Input
                          placeholder="Dr. Jane Doe"
                          value={d.name}
                          onChange={(e) => updateDoctor(i, "name", e.target.value)}
                        />
                        <Input
                          type="email"
                          placeholder="jane@clinic.com"
                          value={d.email}
                          onChange={(e) => updateDoctor(i, "email", e.target.value)}
                        />
                        <Button type="button" variant="ghost" size="icon" onClick={() => removeDoctor(i)} aria-label="Remove doctor">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                      <Input
                        placeholder="Specialty (e.g. Cardiology)"
                        value={d.specialty ?? ""}
                        onChange={(e) => updateDoctor(i, "specialty", e.target.value)}
                      />
                       <Textarea
                         rows={2}
                         placeholder="Short description — experience, languages, focus areas…"
                         value={d.bio ?? ""}
                         onChange={(e) => updateDoctor(i, "bio", e.target.value)}
                       />
                       <div className="space-y-1">
                         <Input
                           type="url"
                           placeholder="Google Calendar secret iCal URL (https://calendar.google.com/calendar/ical/.../basic.ics)"
                           value={d.calendar_url ?? ""}
                           onChange={(e) => updateDoctor(i, "calendar_url", e.target.value)}
                         />
                         <p className="text-[11px] text-muted-foreground leading-snug">
                           In Google Calendar → Settings → select this doctor's calendar → "Secret address in iCal format" → copy & paste here. The AI will read busy slots from this feed to avoid double-booking.
                         </p>
                       </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3 rounded-md border border-border/50 p-4 bg-muted/10">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div className="space-y-1">
                    <Label className="flex items-center gap-2">
                      <CalendarCheck className="w-4 h-4 text-primary" /> Connect Google Calendar
                    </Label>
                    <p className="text-xs text-muted-foreground max-w-prose">
                      One-click OAuth — the AI will read your clinic's busy slots and create new appointments directly in Google Calendar. Works alongside per-doctor iCal URLs above.
                    </p>
                  </div>
                  {clinic?.calendar_connected && clinic?.calendar_provider === "google" ? (
                    <div className="inline-flex items-center gap-2 text-sm font-semibold text-primary">
                      <CheckCircle2 className="w-4 h-4" /> Connected
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={async () => {
                          if (!user || !clinic) return;
                          const { error } = await supabase
                            .from("clinics")
                            .update({ calendar_connected: false, calendar_provider: null })
                            .eq("user_id", user.id);
                          if (error) {
                            toast({ title: "Could not disconnect", description: error.message, variant: "destructive" });
                            return;
                          }
                          const updated = { ...clinic, calendar_connected: false, calendar_provider: null };
                          setClinic(updated);
                          setSavedClinic(updated);
                          toast({ title: "Disconnected", description: "Google Calendar unlinked." });
                        }}
                      >
                        Disconnect
                      </Button>
                    </div>
                  ) : (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleConnectGoogleCalendar}
                      disabled={connectingCalendar}
                    >
                      <Link2 className="w-4 h-4" />
                      {connectingCalendar ? "Connecting…" : "Connect Google Calendar"}
                    </Button>
                  )}
                </div>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label className="flex items-center gap-2">
                    <ListChecks className="w-4 h-4 text-primary" /> Services & price list
                  </Label>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button type="button" variant="ghost" size="sm" onClick={downloadServicesTemplate}>
                      <Download className="w-4 h-4" /> Template
                    </Button>
                    <label className="inline-flex">
                      <input
                        type="file"
                        accept=".csv,.tsv,.json,text/csv,application/json"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) parseServicesFile(f);
                          e.target.value = "";
                        }}
                      />
                      <span className="inline-flex items-center gap-1.5 h-9 px-3 rounded-md border border-input text-sm font-medium hover:bg-accent hover:text-accent-foreground cursor-pointer">
                        <Upload className="w-4 h-4" /> Upload file
                      </span>
                    </label>
                    <Button type="button" variant="outline" size="sm" onClick={addService}>
                      <Plus className="w-4 h-4" /> Add service
                    </Button>
                  </div>
                </div>
                <p className="text-xs text-muted-foreground flex items-start gap-1.5">
                  <Cloud className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  Bulk-upload a CSV or JSON with columns <code className="px-1 rounded bg-muted">name, price</code>. Export from Google Sheets, Excel, or your billing system.
                </p>
                {(clinic?.services_list ?? []).length === 0 && (
                  <p className="text-xs text-muted-foreground">List the services you offer and their prices so the AI can quote patients accurately.</p>
                )}
                <div className="space-y-2">
                  {(clinic?.services_list ?? []).map((s, i) => (
                    <div key={i} className="grid grid-cols-1 md:grid-cols-[1fr_180px_auto] gap-2">
                      <Input
                        placeholder="General Consultation"
                        value={s.name}
                        onChange={(e) => updateService(i, "name", e.target.value)}
                      />
                      <div className="relative">
                        <Euro className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                        <Input
                          className="pl-9"
                          placeholder="50"
                          value={s.price}
                          onChange={(e) => updateService(i, "price", e.target.value)}
                        />
                      </div>
                      <Button type="button" variant="ghost" size="icon" onClick={() => removeService(i)} aria-label="Remove service">
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <Label className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-primary" /> Conversation language
                </Label>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <span className="text-xs text-muted-foreground">Default language — the AI greets every patient in this language.</span>
                    <Select
                      value={clinic?.default_language ?? "en"}
                      onValueChange={(v) => updateField("default_language", v)}
                    >
                      <SelectTrigger><SelectValue placeholder="English" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="en">English</SelectItem>
                        <SelectItem value="de">German (Deutsch)</SelectItem>
                        <SelectItem value="fr">French (Français)</SelectItem>
                        <SelectItem value="es">Spanish (Español)</SelectItem>
                        <SelectItem value="it">Italian (Italiano)</SelectItem>
                        <SelectItem value="pt">Portuguese (Português)</SelectItem>
                        <SelectItem value="nl">Dutch (Nederlands)</SelectItem>
                        <SelectItem value="lv">Latvian (Latviešu)</SelectItem>
                        <SelectItem value="lt">Lithuanian (Lietuvių)</SelectItem>
                        <SelectItem value="et">Estonian (Eesti)</SelectItem>
                        <SelectItem value="ru">Russian (Русский)</SelectItem>
                        <SelectItem value="pl">Polish (Polski)</SelectItem>
                        <SelectItem value="sv">Swedish (Svenska)</SelectItem>
                        <SelectItem value="fi">Finnish (Suomi)</SelectItem>
                        <SelectItem value="da">Danish (Dansk)</SelectItem>
                        <SelectItem value="no">Norwegian (Norsk)</SelectItem>
                        <SelectItem value="tr">Turkish (Türkçe)</SelectItem>
                        <SelectItem value="ar">Arabic (العربية)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-start gap-3 rounded-lg border p-3">
                    <Switch
                      id="langAutoMatch"
                      checked={clinic?.language_auto_match ?? true}
                      onCheckedChange={(checked) =>
                        setClinic((c) => (c ? { ...c, language_auto_match: checked } : c))
                      }
                    />
                    <div className="space-y-0.5">
                      <Label htmlFor="langAutoMatch" className="cursor-pointer">Match the patient's language</Label>
                      <p className="text-xs text-muted-foreground">
                        On: greet in the default language, then automatically switch to whatever language the patient speaks. Off: always stay in the default language.
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label htmlFor="avatarPrompt" className="flex items-center gap-2">
                    <Sparkle className="w-4 h-4 text-primary" /> AI avatar prompt
                  </Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => updateField("avatar_prompt", DEFAULT_AVATAR_PROMPT)}
                  >
                    Use default template
                  </Button>
                </div>
                <Textarea
                  id="avatarPrompt"
                  rows={12}
                  placeholder="Describe how your AI Doctor-Administrator should sound, behave, and what it should always (or never) say. Include tone, languages, intake style, and any clinic-specific protocols."
                  value={clinic?.avatar_prompt ?? DEFAULT_AVATAR_PROMPT}
                  onChange={(e) => updateField("avatar_prompt", e.target.value)}
                />
                <p className="text-xs text-muted-foreground">This becomes the personality and rules of your clinic's AI receptionist.</p>
              </div>

              {(() => {
                const s = savedClinic;
                const complete =
                  !!s &&
                  !!s.clinic_name?.trim() &&
                  !!s.avatar_prompt?.trim() &&
                  s.doctors_list.length > 0 &&
                  s.doctors_list.every((d) => d.name?.trim() && d.specialty?.trim()) &&
                  s.services_list.length > 0 &&
                  s.services_list.every((sv) => sv.name?.trim() && sv.price?.toString().trim()) &&
                  JSON.stringify(s) === JSON.stringify(clinic);
                if (!complete) {
                  return (
                    <div className="space-y-2 pt-4 border-t border-border/50">
                      <Label className="flex items-center gap-2">
                        <Code2 className="w-4 h-4 text-muted-foreground" /> Embed on your website
                      </Label>
                      <p className="text-xs text-muted-foreground">
                        Your embed code will appear here once your clinic name, AI personality, at least one doctor (name + specialty), and at least one service (name + price) are filled in and saved.
                      </p>
                    </div>
                  );
                }
                return (
              <div className="space-y-2 pt-4 border-t border-border/50">
                <Label className="flex items-center gap-2">
                  <Code2 className="w-4 h-4 text-primary" /> Embed on your website
                </Label>
                <p className="text-xs text-muted-foreground">
                  Copy this snippet and paste it just before the closing <code className="px-1 rounded bg-muted">&lt;/body&gt;</code> tag on your homepage. The AI Doctor-Administrator will appear as a proactive chat/voice assistant for every site visitor.
                </p>
                {(() => {
                  const snippet = `<!-- LexuCare AI Doctor-Administrator -->
<script>
  (function(){
    window.LexuCare = {
      clinicId: "${clinic?.id ?? "YOUR_CLINIC_ID"}",
      functionsUrl: "${import.meta.env.VITE_SUPABASE_URL}/functions/v1",
      anonKey: "${import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY}",
      language: "en"
    };
    var s = document.createElement("script");
    s.src = "https://lexucare.com/embed.js";
    s.async = true;
    document.head.appendChild(s);
  })();
</script>
<!-- End LexuCare -->`;
                  return (
                    <div className="relative">
                      <pre className="text-xs bg-muted/40 border border-border/50 rounded-md p-3 pr-12 overflow-x-auto whitespace-pre font-mono leading-relaxed">
                        {snippet}
                      </pre>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="absolute top-2 right-2"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(snippet);
                            toast({ title: "Copied", description: "Embed code copied to clipboard." });
                          } catch {
                            toast({ title: "Could not copy", description: "Please select and copy manually.", variant: "destructive" });
                          }
                        }}
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </Button>
                    </div>
                  );
                })()}
                <p className="text-xs text-muted-foreground flex items-start gap-1.5">
                  <Cloud className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                  Need help installing it? Send the snippet to your webmaster, or ping us on WhatsApp and we'll embed it for you.
                </p>
              </div>
                );
              })()}

              <div className="flex justify-end">
                <Button onClick={handleSave} disabled={saving}>
                  {saving ? "Saving…" : "Save changes"}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="border-border/50">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-primary" /> Onboarding checklist
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              {[
                { id: "profile", label: "Complete clinic profile" },
                { id: "call", label: "Schedule onboarding call" },
                { id: "calendar", label: "Connect calendar & EHR" },
                { id: "train", label: "Train AI on your protocols" },
                { id: "embed", label: "Embed the code on your site" },
                { id: "live", label: "Go live with patients" },
              ].map((step) => {
                const done = (clinic?.onboarding_done ?? []).includes(step.id);
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={async () => {
                      if (!clinic || !user) return;
                      const next = done
                        ? clinic.onboarding_done.filter((x) => x !== step.id)
                        : [...clinic.onboarding_done, step.id];
                      setClinic({ ...clinic, onboarding_done: next });
                      const { error } = await supabase
                        .from("clinics")
                        .update({ onboarding_done: next })
                        .eq("user_id", user.id);
                      if (error) {
                        toast({ title: "Could not update", description: error.message, variant: "destructive" });
                      }
                    }}
                    className="flex items-center gap-3 w-full text-left hover:bg-muted/40 rounded-md px-2 py-1.5 transition-colors"
                  >
                    <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 ${done ? "border-primary bg-primary" : "border-muted-foreground/30"}`}>
                      {done && <span className="text-primary-foreground text-xs leading-none">✓</span>}
                    </div>
                    <span className={done ? "text-foreground line-through opacity-70" : "text-muted-foreground"}>{step.label}</span>
                  </button>
                );
              })}
              <div className="pt-3 border-t border-border/50">
                <Button variant="outline" size="sm" className="w-full" asChild>
                  <a
                    href="https://wa.me/37129155821?text=Hi%2C%20I%27d%20like%20to%20talk%20about%20onboarding%20my%20clinic%20to%20LexuCare."
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    <PhoneCall className="w-4 h-4" /> Talk on WhatsApp
                  </a>
                </Button>
                <p className="text-xs text-muted-foreground text-center mt-2">+371 29155821</p>
              </div>
            </CardContent>
          </Card>
        </section>

        <section>
          <h2 className="text-xl font-bold mb-4 flex items-center gap-2">
            <Settings className="w-5 h-5 text-primary" /> What's next
          </h2>
          <div className="grid md:grid-cols-3 gap-4">
            {[
              { title: "AI Intake", body: "Voice + chat patient intake routing to the right specialist." },
              { title: "Smart Booking", body: "Auto-fills your calendar with confirmed, paid appointments." },
              { title: "Follow-ups", body: "Automated transcription, summaries, and post-visit follow-up." },
            ].map((c) => (
              <Card key={c.title} className="border-border/50">
                <CardContent className="p-5">
                  <h3 className="font-semibold mb-1">{c.title}</h3>
                  <p className="text-sm text-muted-foreground">{c.body}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      </main>
    </div>
  );
};

export default ClinicDashboard;
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Loader2, RefreshCw } from "lucide-react";
import { toast } from "sonner";

const AdminTrace = () => {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const [id, setId] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);

  useEffect(() => {
    if (!authLoading && !user) navigate("/auth");
  }, [authLoading, user, navigate]);

  const fetchTrace = async (specificId?: string) => {
    setLoading(true);
    setResult(null);
    try {
      const { data, error } = await supabase.functions.invoke("admin-booking-trace", {
        body: { id: specificId ?? id ?? undefined, limit: 10 },
      });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || "Trace failed");
      setResult(data);
    } catch (e: any) {
      const msg = e?.message ?? String(e);
      toast.error(msg);
      setResult({ error: msg });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-background py-10">
      <div className="container max-w-5xl">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold">Booking Trace</h1>
            <p className="text-sm text-muted-foreground">
              Admin-only. Lookup by <code>confirmation_id</code> or Stripe <code>cs_…</code>.
            </p>
          </div>
          <Link to="/" className="text-sm text-muted-foreground hover:text-foreground">← Home</Link>
        </div>

        <Card className="p-4 mb-6">
          <div className="flex gap-2">
            <Input
              placeholder="confirmation_id or stripe session id (cs_…) — leave empty for latest"
              value={id}
              onChange={(e) => setId(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && fetchTrace()}
            />
            <Button onClick={() => fetchTrace()} disabled={loading}>
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              <span className="ml-2">Fetch</span>
            </Button>
            <Button variant="outline" onClick={() => { setId(""); fetchTrace(""); }} disabled={loading}>
              Latest
            </Button>
          </div>
        </Card>

        {result && (
          <div className="space-y-4">
            {result.error && (
              <Card className="p-4 border-destructive">
                <p className="text-destructive font-medium">Error: {result.error}</p>
              </Card>
            )}

            {result.sessions?.map((s: any) => {
              const stripe = s.stripe_session_id ? result.stripe?.[s.stripe_session_id] : null;
              return (
                <Card key={s.id} className="p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="font-semibold">
                        {s.confirmation_id}{" "}
                        <span className="text-xs font-normal text-muted-foreground">
                          {new Date(s.created_at).toLocaleString()}
                        </span>
                      </h3>
                      <p className="text-sm">
                        {s.patient_name} · {s.patient_email} · {s.doctor_name}
                        {s.doctor_email ? ` (${s.doctor_email})` : ""}
                      </p>
                    </div>
                    <span
                      className={`text-xs px-2 py-1 rounded ${
                        s.paid ? "bg-green-500/15 text-green-700" : "bg-amber-500/15 text-amber-700"
                      }`}
                    >
                      {s.paid ? "PAID" : "PENDING"}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                    <div>
                      <h4 className="font-semibold mb-1">Booking</h4>
                      <ul className="space-y-1 text-muted-foreground">
                        <li>Service: {s.service_name ?? "—"}</li>
                        <li>Specialty: {s.doctor_specialty ?? "—"}</li>
                        <li>Price: €{s.price_eur ?? "—"}</li>
                        <li>Slot: {s.slot ?? "—"}</li>
                        <li>Scheduled: {s.scheduled_at ? new Date(s.scheduled_at).toLocaleString() : "—"}</li>
                        <li>Transcript chars: {s.conversation_transcript_len ?? 0}</li>
                        <li>Visual: {s.has_visual_capture ? `${s.image_count} img` : "no"}</li>
                      </ul>
                    </div>
                    <div>
                      <h4 className="font-semibold mb-1">Stripe</h4>
                      {stripe ? (
                        <ul className="space-y-1 text-muted-foreground break-all">
                          <li>Session: {s.stripe_session_id}</li>
                          <li>Status: {(stripe as any).status} / {(stripe as any).payment_status}</li>
                          <li>
                            Amount: {(stripe as any).amount_total
                              ? `${((stripe as any).amount_total / 100).toFixed(2)} ${(stripe as any).currency?.toUpperCase()}`
                              : "—"}
                          </li>
                          <li>Customer: {(stripe as any).customer_email ?? "—"}</li>
                          <li>Paid at: {s.paid_at ? new Date(s.paid_at).toLocaleString() : "—"}</li>
                        </ul>
                      ) : (
                        <p className="text-muted-foreground">No Stripe session yet.</p>
                      )}
                    </div>
                  </div>

                  <details className="mt-3 text-xs">
                    <summary className="cursor-pointer text-muted-foreground">Raw row</summary>
                    <pre className="mt-2 p-2 bg-muted rounded overflow-auto max-h-80">
                      {JSON.stringify(s, null, 2)}
                    </pre>
                  </details>
                </Card>
              );
            })}

            {result.functionLogsHint && (
              <p className="text-xs text-muted-foreground">{result.functionLogsHint}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminTrace;
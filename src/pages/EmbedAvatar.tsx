import { useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import AIAvatar from "@/components/AIAvatar";

/**
 * Public embed page rendered inside an iframe on a clinic's website.
 * Loads the AI Doctor-Administrator with clinic-specific context.
 * URL: /embed/avatar?clinic=<clinic_id>&sessionId=<optional-prefetch-id>
 */
const EmbedAvatar = () => {
  const [params] = useSearchParams();
  const clinicId = params.get("clinic") ?? params.get("clinicId") ?? undefined;
  const sessionId = params.get("sessionId") ?? undefined;

  useEffect(() => {
    const prevHtml = document.documentElement.style.background;
    const prevBody = document.body.style.background;
    document.documentElement.style.background = "transparent";
    document.body.style.background = "transparent";
    return () => {
      document.documentElement.style.background = prevHtml;
      document.body.style.background = prevBody;
    };
  }, []);

  useEffect(() => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
    const hints: Array<[string, string]> = [
      ["preconnect", "https://api.openai.com"],
      ["dns-prefetch", "https://api.openai.com"],
    ];
    if (supabaseUrl) {
      hints.push(["preconnect", supabaseUrl], ["dns-prefetch", supabaseUrl]);
    }
    const nodes: HTMLLinkElement[] = [];
    for (const [rel, href] of hints) {
      if (document.querySelector(`link[rel="${rel}"][href="${href}"]`)) continue;
      const link = document.createElement("link");
      link.rel = rel;
      link.href = href;
      document.head.appendChild(link);
      nodes.push(link);
    }
    return () => {
      nodes.forEach((n) => n.remove());
    };
  }, []);

  if (!clinicId) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 text-sm text-muted-foreground">
        Missing <code className="mx-1">?clinic=&lt;id&gt;</code> parameter.
      </div>
    );
  }

  return (
    <div className="relative h-full min-h-0 w-full bg-transparent overflow-hidden" style={{ minHeight: "100vh" }}>
      <AIAvatar clinicId={clinicId} embed initialSessionId={sessionId} />
    </div>
  );
};

export default EmbedAvatar;

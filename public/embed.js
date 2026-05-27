/* LexuCare AI Doctor-Administrator — website embed loader.
 * Usage on the clinic's site:
 *   <script>
 *     window.LexuCare = {
 *       clinicId: "<CLINIC_ID>",
 *       functionsUrl: "https://<project>.supabase.co/functions/v1",
 *       anonKey: "<SUPABASE_ANON_KEY>"
 *     };
 *     var s = document.createElement("script");
 *     s.src = "https://lexucare.com/embed.js"; s.async = true;
 *     document.head.appendChild(s);
 *   </script>
 */
(function () {
  try {
    if (window.__LexuCareLoaded) return;
    window.__LexuCareLoaded = true;

    var cfg = window.LexuCare || {};
    var clinicId = cfg.clinicId;
    if (!clinicId) {
      console.warn("[LexuCare] window.LexuCare.clinicId is required.");
      return;
    }

    var ORIGIN = cfg.appOrigin || "https://lexucare.com";
    var FN_BASE = cfg.functionsUrl || "";
    var ANON = cfg.anonKey || "";
    var prefetchSessionId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : "lc-" + Date.now().toString(36);

    var SRC =
      ORIGIN +
      "/embed/avatar?clinic=" +
      encodeURIComponent(clinicId) +
      "&sessionId=" +
      encodeURIComponent(prefetchSessionId);

    // Warm DNS/TLS to OpenAI + Supabase while visitor reads the page.
    ["https://api.openai.com", FN_BASE.replace(/\/functions\/v1\/?$/, "")]
      .filter(Boolean)
      .forEach(function (href) {
        var link = document.createElement("link");
        link.rel = "preconnect";
        link.href = href;
        document.head.appendChild(link);
      });

    // Prefetch Realtime token on the host page (before iframe opens).
    if (FN_BASE && ANON) {
      fetch(FN_BASE.replace(/\/$/, "") + "/get-realtime-token", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + ANON,
          apikey: ANON,
        },
        body: JSON.stringify({
          clinicId: clinicId,
          mode: "embed",
          language: cfg.language || "en",
          sessionId: prefetchSessionId,
        }),
      })
        .then(function (r) {
          return r.json();
        })
        .then(function (data) {
          window.__LexuCarePrefetch = {
            sessionId: prefetchSessionId,
            token: data,
            at: Date.now(),
          };
        })
        .catch(function () {
          /* non-fatal — iframe will fetch on connect */
        });
    }

    // Inject styles for heartbeat animation and responsive positioning
    var style = document.createElement("style");
    style.textContent = [
      "@keyframes lexucare-heartbeat {",
      "  0% { transform: scale(1); }",
      "  14% { transform: scale(1.08); }",
      "  28% { transform: scale(1); }",
      "  42% { transform: scale(1.08); }",
      "  70% { transform: scale(1); }",
      "}",
      ".lexucare-pulse {",
      "  animation: lexucare-heartbeat 2s infinite ease-in-out !important;",
      "}",
      ".lexucare-pulse:hover {",
      "  animation-play-state: paused !important;",
      "}",
      "#lexucare-embed-root {",
      "  position: fixed !important;",
      "  left: 50% !important;",
      "  right: auto !important;",
      "  transform: translateX(-50%) !important;",
      "  bottom: 40px !important;",
      "  z-index: 2147483000 !important;",
      "  font-family: -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif !important;",
      "}",
      "#lexucare-iframe {",
      "  position: fixed !important;",
      "  z-index: 2147483001 !important;",
      "  border: 0 !important;",
      "  box-shadow: 0 25px 60px -15px rgba(0,0,0,0.35) !important;",
      "  background: transparent !important;",
      "  opacity: 0 !important;",
      "  pointer-events: none !important;",
      "  visibility: hidden !important;",
      "  overflow: hidden !important;",
      "  transition: all 0.4s cubic-bezier(0.16, 1, 0.3, 1) !important;",
      "  top: 50% !important;",
      "  left: 50% !important;",
      "  transform: translate(-50%, -46%) scale(0.96) !important;",
      "}",
      "#lexucare-iframe.lexucare-open {",
      "  opacity: 1 !important;",
      "  pointer-events: auto !important;",
      "  visibility: visible !important;",
      "  transform: translate(-50%, -50%) scale(1) !important;",
      "}",
      "@media (min-width: 768px) {",
      "  #lexucare-iframe {",
      "    width: min(600px, 90vw) !important;",
      "    height: min(800px, 85vh) !important;",
      "    border-radius: 24px !important;",
      "  }",
      "  #lexucare-iframe.lexucare-expanded {",
      "    width: min(800px, 95vw) !important;",
      "    height: min(92vh, 900px) !important;",
      "  }",
      "}",
      "@media (max-width: 767px) {",
      "  #lexucare-iframe {",
      "    width: 100vw !important;",
      "    height: 100vh !important;",
      "    max-height: -webkit-fill-available !important;",
      "    border-radius: 0 !important;",
      "    top: auto !important;",
      "    bottom: 0 !important;",
      "    left: 0 !important;",
      "    transform: translateY(100%) !important;",
      "  }",
      "  #lexucare-iframe.lexucare-open {",
      "    transform: translateY(0) !important;",
      "  }",
      "}"
    ].join("\n");
    document.head.appendChild(style);

    var wrap = document.createElement("div");
    wrap.id = "lexucare-embed-root";
    // We rely on the injected style tag for #lexucare-embed-root
    document.body.appendChild(wrap);

    var btn = document.createElement("button");
    btn.className = "lexucare-pulse";
    btn.setAttribute("aria-label", "Talk to our AI Doctor-Administrator");
    btn.style.cssText = [
      "all:unset",
      "cursor:pointer",
      "display:flex",
      "align-items:center",
      "gap:10px",
      "padding:16px 24px",
      "border-radius:9999px",
      "background:linear-gradient(135deg,#0EA5E9,#22D3EE)",
      "color:#fff",
      "font-weight:600",
      "font-size:16px",
      "box-shadow:0 10px 30px -10px rgba(14,165,233,0.6)",
      "transition:transform .2s ease, box-shadow .2s ease",
    ].join(";");
    btn.innerHTML =
      '<span style="display:inline-flex;width:28px;height:28px;border-radius:9999px;background:rgba(255,255,255,0.18);align-items:center;justify-content:center;">' +
      '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>' +
      "</span>" +
      "<span>Talk to our AI Doctor</span>";
    btn.onmouseenter = function () {
      btn.style.transform = "scale(1.04)";
    };
    btn.onmouseleave = function () {
      btn.style.transform = "scale(1)";
    };
    wrap.appendChild(btn);

    var frame = document.createElement("iframe");
    frame.id = "lexucare-iframe";
    frame.title = "AI Doctor-Administrator";
    frame.allow = "microphone; camera; autoplay; clipboard-write";
    frame.src = SRC;
    frame.style.cssText = [
      "border:0",
      "z-index:2147483001",
    ].join(";");
    // We rely on the injected style tag for #lexucare-iframe sizing/positioning
    document.body.appendChild(frame);

    window.addEventListener("message", function (e) {
      if (e.origin !== ORIGIN) return;
      var data = e.data;
      if (!data || typeof data.type !== "string") return;
      if (data.type === "lexucare:close") {
        setOpen(false);
        return;
      }
      if (data.type === "lexucare:resize") {
        if (data.expanded) {
          frame.classList.add("lexucare-expanded");
        } else {
          frame.classList.remove("lexucare-expanded");
        }
      }
    });

    frame.addEventListener("load", function () {
      var prefetch = window.__LexuCarePrefetch;
      if (!prefetch || !frame.contentWindow) return;
      frame.contentWindow.postMessage(
        {
          type: "lexucare:prefetch-token",
          sessionId: prefetch.sessionId,
          token: prefetch.token,
        },
        ORIGIN,
      );
    });

    var open = false;
    function setOpen(next) {
      open = next;
      if (next) {
        frame.classList.add("lexucare-open");
      } else {
        frame.classList.remove("lexucare-open");
      }
      // Simple fade out for the button
      btn.style.opacity = next ? "0" : "1";
      btn.style.pointerEvents = next ? "none" : "auto";
      btn.style.transition = "opacity 0.3s ease";
    }
    btn.addEventListener("click", function () {
      setOpen(true);
    });

    var AUTO_OPEN_DELAY_MS =
      typeof cfg.autoOpenDelay === "number" ? cfg.autoOpenDelay : 2500;
    setTimeout(function () {
      if (!open) setOpen(true);
    }, AUTO_OPEN_DELAY_MS);
  } catch (err) {
    console.error("[LexuCare] embed loader failed:", err);
  }
})();

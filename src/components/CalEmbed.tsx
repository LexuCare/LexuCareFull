import { useEffect, useRef } from "react";

declare global {
  interface Window {
    Cal?: any;
  }
}

const CAL_LINK = "aiinvest/lexu-care-demo";
const NAMESPACE = "lexu-care-demo";

const CalEmbed = () => {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    (function (C: any, A: string, L: string) {
      const p = function (a: any, ar: any) { a.q.push(ar); };
      const d = C.document;
      C.Cal = C.Cal || function () {
        const cal = C.Cal;
        const ar = arguments;
        if (!cal.loaded) {
          cal.ns = {};
          cal.q = cal.q || [];
          d.head.appendChild(d.createElement("script")).src = A;
          cal.loaded = true;
        }
        if (ar[0] === L) {
          const api: any = function () { p(api, arguments); };
          const namespace = ar[1];
          api.q = api.q || [];
          if (typeof namespace === "string") {
            cal.ns[namespace] = cal.ns[namespace] || api;
            p(cal.ns[namespace], ar);
            p(cal, ["initNamespace", namespace]);
          } else p(cal, ar);
          return;
        }
        p(cal, ar);
      };
    })(window, "https://app.cal.com/embed/embed.js", "init");

    window.Cal("init", NAMESPACE, { origin: "https://app.cal.com" });
    window.Cal.ns[NAMESPACE]("inline", {
      elementOrSelector: ref.current,
      config: { layout: "month_view", useSlotsViewOnSmallScreen: "true" },
      calLink: CAL_LINK,
    });
    window.Cal.ns[NAMESPACE]("ui", {
      hideEventTypeDetails: false,
      layout: "month_view",
    });
  }, []);

  return <div ref={ref} style={{ width: "100%", height: "100%", overflow: "scroll" }} />;
};

export default CalEmbed;
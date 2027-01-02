import { useEffect, useRef } from "react";

const SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js";

// Loads the Turnstile script once across the app.
function loadScript() {
  if (typeof window === "undefined") return;
  if (document.querySelector(`script[src="${SCRIPT_SRC}"]`)) return;
  const s = document.createElement("script");
  s.src = SCRIPT_SRC;
  s.async = true;
  s.defer = true;
  document.head.appendChild(s);
}

/**
 * Cloudflare Turnstile bot-challenge widget.
 *
 * Renders nothing unless NEXT_PUBLIC_TURNSTILE_SITE_KEY is set, so local dev
 * and the mock-mode demo are unaffected (the backend captcha middleware is
 * likewise a no-op without TURNSTILE_SECRET). Calls onVerify(token) when the
 * challenge is solved and onVerify(null) when it expires.
 */
export default function Turnstile({ onVerify }) {
  const ref = useRef(null);
  const widgetId = useRef(null);

  useEffect(() => {
    if (!SITE_KEY) return undefined;
    loadScript();

    let cancelled = false;
    const tryRender = () => {
      if (cancelled) return;
      if (!window.turnstile || !ref.current) {
        setTimeout(tryRender, 200);
        return;
      }
      widgetId.current = window.turnstile.render(ref.current, {
        sitekey: SITE_KEY,
        callback: (token) => onVerify?.(token),
        "expired-callback": () => onVerify?.(null),
        "error-callback": () => onVerify?.(null),
      });
    };
    tryRender();

    return () => {
      cancelled = true;
      if (widgetId.current && window.turnstile) {
        try {
          window.turnstile.remove(widgetId.current);
        } catch {
          /* widget already gone */
        }
      }
    };
  }, [onVerify]);

  if (!SITE_KEY) return null;
  return <div ref={ref} style={{ marginTop: 8 }} />;
}

export const TURNSTILE_ENABLED = Boolean(SITE_KEY);

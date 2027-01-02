/** @type {import('next').NextConfig} */

// Content-Security-Policy tuned for this app's real dependencies:
//   - Mapbox GL downloads tiles/styles from api.mapbox.com, reports telemetry
//     to events.mapbox.com, and runs its renderer in a blob: web worker.
//   - MUI/emotion inject inline <style>, so style-src needs 'unsafe-inline'.
//   - Geocoding uses nominatim.openstreetmap.org; QR images come from
//     api.qrserver.com; weather/resort data is proxied same-origin under /api.
// 'unsafe-eval' is kept so Next's dev runtime and source maps work; tighten to
// nonces later if you want a stricter prod policy.
const csp = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://smtracker.shafie.org:444 https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://api.mapbox.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  "child-src 'self' blob:",
  "frame-src 'self' https://challenges.cloudflare.com",
  "connect-src 'self' https://api.mapbox.com https://events.mapbox.com https://nominatim.openstreetmap.org https://api.qrserver.com https://smtracker.shafie.org:444 https://challenges.cloudflare.com",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "geolocation=(self), camera=(), microphone=(), payment=()" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig = {
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

module.exports = nextConfig;

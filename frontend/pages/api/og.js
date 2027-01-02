import { ImageResponse } from "next/og";

// Dynamic Open Graph / Twitter share card, rendered as a real 1200x630 PNG.
// Pass ?title= and optional ?subtitle= to customize per page; the <Seo>
// component does this automatically from each page's title.
export const config = { runtime: "nodejs" };

export default function handler(req) {
  const { searchParams } = new URL(req.url);
  const title = (searchParams.get("title") || "Snow Mountain Tracker").slice(0, 120);
  const subtitle =
    (searchParams.get("subtitle") ||
      "Live snow reports · interactive resort map · road closures · lift tickets").slice(0, 160);

  return new ImageResponse(
    (
      <div
        style={{
          height: "100%",
          width: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "80px",
          background: "linear-gradient(135deg, #0b2b4a 0%, #12557f 55%, #2a7fb8 100%)",
          color: "white",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", fontSize: 40 }}>
          <span style={{ fontSize: 56, marginRight: 20 }}>❄️</span>
          <span style={{ fontWeight: 700, letterSpacing: -1 }}>Snow Mountain Tracker</span>
        </div>

        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 68, fontWeight: 800, lineHeight: 1.05, letterSpacing: -2 }}>
            {title}
          </div>
          <div style={{ fontSize: 34, marginTop: 28, color: "#cfe6f5", lineHeight: 1.25 }}>
            {subtitle}
          </div>
        </div>

        <div style={{ fontSize: 28, color: "#aacbe3" }}>smtracker.shafie.org</div>
      </div>
    ),
    { width: 1200, height: 630 }
  );
}

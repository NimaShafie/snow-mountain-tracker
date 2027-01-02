// Central place for site-wide metadata used by SEO tags, the sitemap, JSON-LD,
// robots.txt and llms.txt. Override the public URL per environment with
// NEXT_PUBLIC_SITE_URL.
export const SITE = {
  name: "Snow Mountain Tracker",
  shortName: "SnowMT",
  url: (process.env.NEXT_PUBLIC_SITE_URL || "https://smtracker.shafie.org").replace(/\/+$/, ""),
  description:
    "Real-time snow conditions, an interactive resort map, live road and chain-control closures, and instant lift-ticket booking — plan your perfect day on the mountain.",
  twitter: "@snowmttracker",
  locale: "en_US",
  ogImage: "/logo/smt-logo.png",
};

export function absoluteUrl(path = "/") {
  if (/^https?:\/\//i.test(path)) return path;
  return `${SITE.url}${path.startsWith("/") ? "" : "/"}${path}`;
}

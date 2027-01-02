import { SITE } from "../lib/site";
import { fetchMountains, slugify } from "../lib/mountains";
import { fetchClosures, groupByRoute } from "../lib/closures";

// Served at /sitemap.xml. Static marketing pages plus one entry per resort so
// the long-tail "<resort> snow report" pages get discovered and crawled.
function buildSitemap(urls) {
  const body = urls
    .map(
      ({ loc, changefreq, priority }) =>
        `  <url><loc>${loc}</loc>` +
        (changefreq ? `<changefreq>${changefreq}</changefreq>` : "") +
        (priority ? `<priority>${priority}</priority>` : "") +
        `</url>`
    )
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>`;
}

export async function getServerSideProps({ res }) {
  const staticUrls = [
    { loc: `${SITE.url}/`, changefreq: "hourly", priority: "1.0" },
    { loc: `${SITE.url}/resorts`, changefreq: "hourly", priority: "0.9" },
    { loc: `${SITE.url}/closures`, changefreq: "hourly", priority: "0.9" },
    { loc: `${SITE.url}/faq`, changefreq: "monthly", priority: "0.5" },
  ];

  const [mountains, closures] = await Promise.all([fetchMountains(), fetchClosures()]);

  const resortUrls = mountains.map((m) => ({
    loc: `${SITE.url}/resort/${slugify(m.name)}`,
    changefreq: "hourly",
    priority: "0.8",
  }));

  const routeUrls = groupByRoute(closures).map((g) => ({
    loc: `${SITE.url}/closures/${g.slug}`,
    changefreq: "hourly",
    priority: "0.7",
  }));

  res.setHeader("Content-Type", "application/xml");
  res.setHeader("Cache-Control", "public, s-maxage=3600, stale-while-revalidate=86400");
  res.write(buildSitemap([...staticUrls, ...resortUrls, ...routeUrls]));
  res.end();

  return { props: {} };
}

export default function SiteMap() {
  return null;
}

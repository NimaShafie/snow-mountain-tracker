import Head from "next/head";
import { SITE, absoluteUrl } from "../lib/site";

/**
 * Per-page SEO tags: title, description, canonical, Open Graph, Twitter Card,
 * and optional JSON-LD structured data. Drop one <Seo /> near the top of each
 * page. `jsonLd` may be a single object or an array of Schema.org objects.
 */
export default function Seo({
  title,
  description = SITE.description,
  path = "/",
  image,
  type = "website",
  noindex = false,
  jsonLd = null,
}) {
  const fullTitle = title ? `${title} — ${SITE.name}` : SITE.name;
  const canonical = absoluteUrl(path);
  // Default to the dynamic OG card keyed to this page's title; an explicit
  // `image` prop (e.g. a static asset) still wins.
  const ogImage = absoluteUrl(
    image || `/api/og?title=${encodeURIComponent(title || SITE.name)}`
  );
  const blocks = jsonLd ? (Array.isArray(jsonLd) ? jsonLd : [jsonLd]) : [];

  return (
    <Head>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <link rel="canonical" href={canonical} />
      {noindex && <meta name="robots" content="noindex,nofollow" />}

      {/* Open Graph */}
      <meta property="og:site_name" content={SITE.name} />
      <meta property="og:type" content={type} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={canonical} />
      <meta property="og:image" content={ogImage} />
      <meta property="og:locale" content={SITE.locale} />

      {/* Twitter */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={ogImage} />
      {SITE.twitter && <meta name="twitter:site" content={SITE.twitter} />}

      {blocks.map((block, i) => (
        <script
          key={i}
          type="application/ld+json"
          // Structured data is trusted, app-generated content.
          dangerouslySetInnerHTML={{ __html: JSON.stringify(block) }}
        />
      ))}
    </Head>
  );
}

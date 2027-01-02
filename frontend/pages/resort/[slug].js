import { Container, Typography, Grid, Paper, Chip, Button, Stack } from "@mui/material";
import NextLink from "next/link";
import Seo from "../../components/Seo";
import { absoluteUrl } from "../../lib/site";
import { fetchMountainBySlug, slugify } from "../../lib/mountains";

function Stat({ label, value }) {
  return (
    <Paper variant="outlined" sx={{ p: 2, textAlign: "center", height: "100%" }}>
      <Typography variant="h4" sx={{ fontWeight: 700 }}>{value}</Typography>
      <Typography variant="body2" color="text.secondary">{label}</Typography>
    </Paper>
  );
}

export default function ResortPage({ mountain }) {
  const updated = mountain.lastUpdated
    ? new Date(mountain.lastUpdated).toLocaleString("en-US", { timeZone: "America/Los_Angeles" })
    : null;

  const description =
    `Live snow report for ${mountain.name}: ${mountain.snowfallCurrent ?? 0}" snow depth, ` +
    `${mountain.temperature ?? "—"}°F, conditions "${mountain.weather || "Unknown"}"` +
    `${mountain.chainsRequired ? ", chain controls in effect" : ""}. ` +
    `Check the forecast and book lift tickets on Snow Mountain Tracker.`;

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "SkiResort",
      name: mountain.name,
      url: absoluteUrl(`/resort/${slugify(mountain.name)}`),
      geo: {
        "@type": "GeoCoordinates",
        latitude: mountain.latitude,
        longitude: mountain.longitude,
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Resorts", item: absoluteUrl("/resorts") },
        { "@type": "ListItem", position: 2, name: mountain.name, item: absoluteUrl(`/resort/${slugify(mountain.name)}`) },
      ],
    },
  ];

  return (
    <>
      <Seo
        title={`${mountain.name} Snow Report & Conditions`}
        description={description}
        path={`/resort/${slugify(mountain.name)}`}
        jsonLd={jsonLd}
      />
      <Container maxWidth="md" sx={{ py: 5 }}>
        <Typography variant="overline" color="text.secondary">
          <NextLink href="/resorts" style={{ color: "inherit" }}>Resorts</NextLink> / Snow report
        </Typography>
        <Typography variant="h3" sx={{ fontWeight: 800, mb: 1 }}>
          {mountain.name} Snow Report
        </Typography>
        <Stack direction="row" spacing={1} sx={{ mb: 3, flexWrap: "wrap", gap: 1 }}>
          <Chip label={mountain.hasSnow ? "Snow on the ground" : "No snow reported"} color={mountain.hasSnow ? "primary" : "default"} />
          {mountain.forecastSnow && <Chip label={`Snow forecast in ~${mountain.forecastDays} day(s)`} color="info" />}
          {mountain.chainsRequired && <Chip label="Chain controls in effect" color="warning" />}
        </Stack>

        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={6} sm={3}><Stat label="Snow depth" value={`${mountain.snowfallCurrent ?? 0}"`} /></Grid>
          <Grid item xs={6} sm={3}><Stat label="Temperature" value={`${mountain.temperature ?? "—"}°F`} /></Grid>
          <Grid item xs={6} sm={3}><Stat label="Visibility" value={`${mountain.visibility ?? "—"} mi`} /></Grid>
          <Grid item xs={6} sm={3}><Stat label="Conditions" value={mountain.weather || "—"} /></Grid>
        </Grid>

        <Typography variant="body1" sx={{ mb: 3 }}>
          {description}
        </Typography>

        {updated && (
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 3 }}>
            Last updated {updated} (PT).
          </Typography>
        )}

        <Stack direction="row" spacing={2}>
          <Button component={NextLink} href="/" variant="contained">View on the map & book</Button>
          <Button component={NextLink} href="/resorts" variant="outlined">All resorts</Button>
        </Stack>
      </Container>
    </>
  );
}

export async function getServerSideProps({ params, res }) {
  const mountain = await fetchMountainBySlug(params.slug);
  if (!mountain) {
    return { notFound: true };
  }
  // Resort conditions change through the day; let a CDN cache briefly.
  res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
  return { props: { mountain } };
}

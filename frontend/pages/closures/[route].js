import { Container, Typography, Paper, Chip, Button, Stack, Box } from "@mui/material";
import NextLink from "next/link";
import Seo from "../../components/Seo";
import { absoluteUrl } from "../../lib/site";
import { fetchRouteClosures, routeSlug } from "../../lib/closures";

export default function RouteClosuresPage({ route, slug, items }) {
  const open = items.length === 0;
  const description = open
    ? `${route} has no reported closures or chain controls right now — the route to the mountains is clear. Live Caltrans data on Snow Mountain Tracker.`
    : `${route} currently has ${items.length} active ${items.length === 1 ? "advisory" : "advisories"}: ` +
      `${[...new Set(items.map((i) => i.status))].join(", ")}. Live Caltrans road and chain-control status on Snow Mountain Tracker.`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Road closures", item: absoluteUrl("/closures") },
      { "@type": "ListItem", position: 2, name: route, item: absoluteUrl(`/closures/${slug}`) },
    ],
  };

  return (
    <>
      <Seo
        title={`${route} — Is It Open? Closures & Chain Controls`}
        description={description}
        path={`/closures/${slug}`}
        jsonLd={jsonLd}
      />
      <Container maxWidth="md" sx={{ py: 5 }}>
        <Typography variant="overline" color="text.secondary">
          <NextLink href="/closures" style={{ color: "inherit" }}>Road closures</NextLink> / {route}
        </Typography>
        <Typography variant="h3" sx={{ fontWeight: 800, mb: 2 }}>
          {route}: Closures & Chain Controls
        </Typography>

        {open ? (
          <Paper variant="outlined" sx={{ p: 3, mb: 3 }}>
            <Typography variant="h6" color="success.main" sx={{ fontWeight: 700 }}>
              ✅ No active closures or chain controls on {route}.
            </Typography>
            <Typography variant="body2" color="text.secondary">
              This reflects the latest Caltrans data. Conditions can change quickly in winter — re-check before you leave.
            </Typography>
          </Paper>
        ) : (
          <Stack spacing={2} sx={{ mb: 3 }}>
            {items.map((c) => (
              <Paper key={c.id} variant="outlined" sx={{ p: 2 }}>
                <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 1, flexWrap: "wrap" }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 700 }}>{c.location}</Typography>
                  <Chip size="small" label={c.status} color="warning" />
                </Box>
                {c.details && (
                  <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{c.details}</Typography>
                )}
                {c.mountain && (
                  <Typography variant="caption" color="text.secondary">Near {c.mountain}</Typography>
                )}
              </Paper>
            ))}
          </Stack>
        )}

        <Stack direction="row" spacing={2}>
          <Button component={NextLink} href="/" variant="contained">View on the map</Button>
          <Button component={NextLink} href="/closures" variant="outlined">All routes</Button>
        </Stack>
      </Container>
    </>
  );
}

export async function getServerSideProps({ params, res }) {
  const slug = routeSlug(params.route);
  const { route, items } = await fetchRouteClosures(slug);
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=1800");
  return { props: { route, slug, items } };
}

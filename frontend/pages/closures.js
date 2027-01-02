import { Container, Typography, Grid, Paper, Chip, Box } from "@mui/material";
import NextLink from "next/link";
import Seo from "../components/Seo";
import { absoluteUrl } from "../lib/site";
import { fetchClosures, groupByRoute } from "../lib/closures";

export default function ClosuresIndex({ groups, total }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Road closures and chain controls by route",
    itemListElement: groups.map((g, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: g.route,
      url: absoluteUrl(`/closures/${g.slug}`),
    })),
  };

  return (
    <>
      <Seo
        title="Live Road Closures & Chain Controls"
        description="Live mountain road closures and chain-control status sourced from Caltrans, updated continuously. Check which highways and passes to ski resorts are open before you drive."
        path="/closures"
        jsonLd={jsonLd}
      />
      <Container maxWidth="lg" sx={{ py: 5 }}>
        <Typography variant="h3" sx={{ fontWeight: 800, mb: 1 }}>
          Road Closures & Chain Controls
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
          Live closures and chain-control status on mountain highways, sourced
          from Caltrans and refreshed continuously. {total} active advisory{total === 1 ? "" : "ies"} right now.
        </Typography>

        {groups.length === 0 ? (
          <Typography color="text.secondary">
            No active closures or chain controls reported right now. Roads to the mountains are clear.
          </Typography>
        ) : (
          <Grid container spacing={2}>
            {groups.map((g) => (
              <Grid item xs={12} sm={6} md={4} key={g.slug}>
                <Paper
                  component={NextLink}
                  href={`/closures/${g.slug}`}
                  variant="outlined"
                  sx={{ p: 2, display: "block", textDecoration: "none", color: "inherit", height: "100%", "&:hover": { boxShadow: 3 } }}
                >
                  <Typography variant="h6" sx={{ fontWeight: 700 }}>{g.route}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {g.items.length} active {g.items.length === 1 ? "advisory" : "advisories"}
                  </Typography>
                  <Box sx={{ mt: 1, display: "flex", gap: 0.5, flexWrap: "wrap" }}>
                    {[...new Set(g.items.map((i) => i.status))].map((s) => (
                      <Chip key={s} size="small" label={s} />
                    ))}
                  </Box>
                </Paper>
              </Grid>
            ))}
          </Grid>
        )}
      </Container>
    </>
  );
}

export async function getServerSideProps({ res }) {
  const closures = await fetchClosures();
  const groups = groupByRoute(closures);
  // Closures change often; keep the CDN copy short-lived.
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=1800");
  return { props: { groups, total: closures.length } };
}

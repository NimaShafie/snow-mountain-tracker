import { Box, Container, Typography, Grid, Paper, Chip } from "@mui/material";
import NextLink from "next/link";
import Seo from "../components/Seo";
import { absoluteUrl } from "../lib/site";
import { fetchMountains, slugify } from "../lib/mountains";

export default function ResortsIndex({ mountains }) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Ski resort snow reports",
    itemListElement: mountains.map((m, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: m.name,
      url: absoluteUrl(`/resort/${slugify(m.name)}`),
    })),
  };

  return (
    <>
      <Seo
        title="Ski Resort Snow Reports & Conditions"
        description="Live snow depth, temperature and conditions for ski resorts across the U.S. Pick a resort for its full snow report, forecast and lift-ticket booking."
        path="/resorts"
        jsonLd={jsonLd}
      />
      <Container maxWidth="lg" sx={{ py: 5 }}>
        <Typography variant="h3" sx={{ fontWeight: 800, mb: 1 }}>
          Ski Resort Snow Reports
        </Typography>
        <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
          Live conditions at major ski resorts. Select one for its full snow
          report, forecast and road/chain-control status.
        </Typography>

        {mountains.length === 0 ? (
          <Typography color="text.secondary">Resort data is temporarily unavailable. Please try again shortly.</Typography>
        ) : (
          <Grid container spacing={2}>
            {mountains.map((m) => (
              <Grid item xs={12} sm={6} md={4} key={m.name}>
                <Paper
                  component={NextLink}
                  href={`/resort/${slugify(m.name)}`}
                  variant="outlined"
                  sx={{ p: 2, display: "block", textDecoration: "none", color: "inherit", height: "100%", "&:hover": { boxShadow: 3 } }}
                >
                  <Typography variant="h6" sx={{ fontWeight: 700 }}>{m.name}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {m.snowfallCurrent ?? 0}&quot; snow · {m.temperature ?? "—"}°F · {m.weather || "—"}
                  </Typography>
                  <Box sx={{ mt: 1, display: "flex", gap: 0.5, flexWrap: "wrap" }}>
                    {m.hasSnow && <Chip size="small" label="Snow" color="primary" />}
                    {m.forecastSnow && <Chip size="small" label="Forecast" color="info" />}
                    {m.chainsRequired && <Chip size="small" label="Chains" color="warning" />}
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
  const mountains = await fetchMountains();
  res.setHeader("Cache-Control", "public, s-maxage=600, stale-while-revalidate=3600");
  return { props: { mountains } };
}

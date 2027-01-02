import { Container, Typography, Box } from "@mui/material";
import Seo from "../components/Seo";

const FAQS = [
  {
    q: "How accurate and fresh are the snow reports?",
    a: "Snow depth, temperature, visibility and forecast come from a live weather service and are refreshed throughout the day. Each resort page shows when its conditions were last updated.",
  },
  {
    q: "Where do the road closures and chain controls come from?",
    a: "Road and chain-control closures are pulled from official Caltrans feeds and refreshed roughly every 15 minutes, so you can see which highways and mountain passes are affected before you leave.",
  },
  {
    q: "Which ski resorts are covered?",
    a: "Snow Mountain Tracker covers major resorts including Mammoth Mountain, Big Bear, Heavenly, Palisades Tahoe, Breckenridge, Vail, Park City, Jackson Hole and more. Browse them all on the resorts page.",
  },
  {
    q: "Do I need chains to drive to the mountain?",
    a: "When a resort shows a chain-control indicator, California requires tire chains or approved traction devices on that route. Always check the live road-closure panel on the map before heading up.",
  },
  {
    q: "How do I book lift tickets?",
    a: "Pick a resort on the interactive map, choose a date and an AM or PM slot, and book in a few taps. You'll get a QR-code confirmation you can show at the lift.",
  },
  {
    q: "Is Snow Mountain Tracker free to use?",
    a: "Yes. Checking snow reports, the resort map and road closures is completely free; you only pay for lift tickets you choose to book.",
  },
];

export default function Faq() {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQS.map(({ q, a }) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    })),
  };

  return (
    <>
      <Seo
        title="FAQ — Snow Reports, Chain Controls & Booking"
        description="Answers to common questions about Snow Mountain Tracker: how fresh the snow reports are, where road closures come from, which resorts are covered, and how to book lift tickets."
        path="/faq"
        jsonLd={jsonLd}
      />
      <Container maxWidth="md" sx={{ py: 5 }}>
        <Typography variant="h3" sx={{ fontWeight: 800, mb: 4 }}>
          Frequently Asked Questions
        </Typography>
        {FAQS.map(({ q, a }) => (
          <Box key={q} sx={{ mb: 3 }}>
            <Typography variant="h6" sx={{ fontWeight: 700, mb: 0.5 }}>{q}</Typography>
            <Typography variant="body1" color="text.secondary">{a}</Typography>
          </Box>
        ))}
      </Container>
    </>
  );
}

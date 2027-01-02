import React, { useEffect, useMemo, useState } from "react";
import {
  Box, Button, IconButton, Paper, Typography, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogActions, Chip, Divider, Link
} from "@mui/material";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CloseIcon from "@mui/icons-material/Close";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import { getTimeAgo } from "../utils/dateHelpers";

const QUICKMAP_URL = "https://quickmap.dot.ca.gov/";

// Great-circle distance in miles between two {lat, lon} points.
const distanceMiles = (a, b) => {
  const toRad = (d) => (d * Math.PI) / 180;
  const R = 3958.8; // Earth radius in miles
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};

// Map a closure status to an MUI Chip color so the dialog reads at a glance.
const statusColor = (status) => {
  switch ((status || "").toLowerCase()) {
    case "closed":
      return "error";
    case "traffic held":
      return "error";
    case "chains required":
      return "warning";
    case "delayed":
      return "warning";
    case "construction":
      return "info";
    default:
      return "default";
  }
};

const SearchBarWithAlerts = ({ focusLocation = null }) => {
  const [roadClosures, setRoadClosures] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedClosure, setSelectedClosure] = useState(null);

  useEffect(() => {
    const fetchClosures = async () => {
      try {
        setLoading(true);
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE}/road-closures`);
        const data = await res.json();
        setRoadClosures(data);
      } catch (err) {
        console.error("❌ Road closures fetch failed", err);
      } finally {
        setLoading(false);
      }
    };

    fetchClosures();
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      fetch(`${process.env.NEXT_PUBLIC_API_BASE}/road-closures`)
        .then((res) => res.ok ? res.json() : [])
        .then(setRoadClosures)
        .catch(() => {});
    }, 6000); // Check every 6 seconds
  
    return () => clearInterval(interval);
  }, []);

  // Newest feed timestamp across all records, for the "Updated …" line.
  const latestUpdate = roadClosures.reduce((max, c) => {
    const t = c.updatedAt ? new Date(c.updatedAt).getTime() : 0;
    return t > max ? t : max;
  }, 0);

  // Closure nearest to where the user is looking / the selected location.
  const nearest = useMemo(() => {
    if (!focusLocation || focusLocation.lat == null || focusLocation.lon == null) {
      return null;
    }
    let best = null;
    for (const c of roadClosures) {
      if (c.lat == null || c.lon == null) continue;
      const d = distanceMiles(focusLocation, { lat: Number(c.lat), lon: Number(c.lon) });
      if (!best || d < best.distance) best = { closure: c, distance: d };
    }
    return best;
  }, [focusLocation, roadClosures]);

  return (
    <Box sx={{ mb: 2 }}>
      {/* Road Closure Alerts Block */}
      <Paper elevation={3} sx={{ width: "100%", p: 2, background: "#fff7f6", position: "relative", minHeight: 112 }}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={0.5}>
          <Typography variant="subtitle1">🚧 Road Closures</Typography>
          <Typography variant="body2" color="text.secondary">
            {loading ? "" : `${roadClosures.length} active`}
          </Typography>
        </Box>

        <Typography variant="caption" color="text.secondary" display="block" mb={1}>
          Full closures, held traffic and chain controls near Mammoth, Big Bear,
          Mt. Baldy and Heavenly (California only). Check QuickMap before you travel.
        </Typography>

        {/* Closest closure to the user's selected / viewed location. */}
        {nearest && (
          <Box
            onClick={() => setSelectedClosure(nearest.closure)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                setSelectedClosure(nearest.closure);
              }
            }}
            sx={{
              display: "flex",
              alignItems: "center",
              mb: 1,
              p: 1,
              borderRadius: 1,
              cursor: "pointer",
              border: "1px solid",
              borderColor: "primary.main",
              backgroundColor: "rgba(21, 101, 192, 0.06)",
              transition: "background-color 0.15s",
              "&:hover": { backgroundColor: "rgba(21, 101, 192, 0.12)" }
            }}
          >
            <MyLocationIcon color="primary" sx={{ mr: 1 }} />
            <Box sx={{ flex: 1, minWidth: 0 }}>
              <Typography variant="caption" color="primary" sx={{ fontWeight: 600, display: "block" }}>
                Closest to your location · {nearest.distance.toFixed(1)} mi away
              </Typography>
              <Typography variant="body2" sx={{ fontWeight: "bold" }} noWrap>
                {nearest.closure.location}
              </Typography>
            </Box>
            <Chip
              label={nearest.closure.status}
              color={statusColor(nearest.closure.status)}
              size="small"
              variant="outlined"
              sx={{ mr: 1 }}
            />
            <ChevronRightIcon fontSize="small" color="action" />
          </Box>
        )}

        {loading ? (
          <Box display="flex" justifyContent="center" alignItems="center" height={60}>
            <CircularProgress size={24} />
          </Box>
        ) : roadClosures.length === 0 ? (
          <Typography variant="body2" color="text.secondary">No alerts found.</Typography>
        ) : (
          // Scrollable list: shows ~4 closures at a time, scroll for the rest.
          // A fixed maxHeight keeps this block from dictating its own height.
          <Box sx={{ maxHeight: 196, overflowY: "auto", pr: 0.5 }}>
            {roadClosures.map((alert, i) => (
              <Box
                key={alert.id || i}
                onClick={() => setSelectedClosure(alert)}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedClosure(alert);
                  }
                }}
                sx={{
                  display: "flex",
                  alignItems: "center",
                  mb: 1,
                  p: 0.5,
                  borderRadius: 1,
                  cursor: "pointer",
                  transition: "background-color 0.15s",
                  "&:hover": { backgroundColor: "rgba(0, 0, 0, 0.04)" }
                }}
              >
                <WarningAmberIcon
                  color={statusColor(alert.status)}
                  sx={{ mr: 1 }}
                />
                <Typography variant="body2" sx={{ fontWeight: "bold", flex: 1 }}>
                  {alert.location}
                </Typography>
                <Chip
                  label={alert.status}
                  color={statusColor(alert.status)}
                  size="small"
                  variant="outlined"
                  sx={{ mr: 1 }}
                />
                <ChevronRightIcon fontSize="small" color="action" />
              </Box>
            ))}
          </Box>
        )}

        <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
          {latestUpdate > 0 ? `Updated ${getTimeAgo(latestUpdate)} · ` : ""}Source:{" "}
          <Link
            href={QUICKMAP_URL}
            target="_blank"
            rel="noopener noreferrer"
            color="inherit"
            underline="always"
          >
            Caltrans QuickMap
          </Link>
        </Typography>
      </Paper>

      {/* Road Closure Details Dialog */}
      <Dialog
        open={Boolean(selectedClosure)}
        onClose={() => setSelectedClosure(null)}
        maxWidth="xs"
        fullWidth
      >
        {selectedClosure && (
          <>
            <DialogTitle sx={{ display: "flex", alignItems: "center", gap: 1, pr: 6 }}>
              <WarningAmberIcon color={statusColor(selectedClosure.status)} />
              <Box component="span" sx={{ flex: 1 }}>{selectedClosure.location}</Box>
              <IconButton
                onClick={() => setSelectedClosure(null)}
                size="small"
                sx={{ position: "absolute", right: 8, top: 8 }}
              >
                <CloseIcon />
              </IconButton>
            </DialogTitle>
            <DialogContent dividers>
              <Box sx={{ mb: 2, display: "flex", gap: 1, flexWrap: "wrap" }}>
                <Chip
                  label={selectedClosure.status}
                  color={statusColor(selectedClosure.status)}
                  size="small"
                />
                {selectedClosure.status === "Chains required" && (
                  <Chip label="Chain control" size="small" variant="outlined" />
                )}
                {selectedClosure.route && (
                  <Chip label={selectedClosure.route} size="small" variant="outlined" />
                )}
              </Box>

              <Typography variant="body2" sx={{ mb: 1 }}>
                {selectedClosure.details || "No additional details available."}
              </Typography>

              {selectedClosure.mountain && (
                <Typography variant="caption" color="text.secondary" display="block">
                  Nearest mountain: {selectedClosure.mountain}
                </Typography>
              )}
              {selectedClosure.updatedAt && (
                <Typography variant="caption" color="text.secondary" display="block">
                  Updated {getTimeAgo(selectedClosure.updatedAt)}
                </Typography>
              )}

              <Typography variant="body2" color="error" sx={{ mt: 1.5, fontWeight: 600 }}>
                Check QuickMap before you travel.
              </Typography>

              {(selectedClosure.lat != null && selectedClosure.lon != null) && (
                <>
                  <Divider sx={{ my: 1.5 }} />
                  <Typography variant="caption" color="text.secondary" display="block">
                    Coordinates
                  </Typography>
                  <Typography variant="body2" sx={{ mb: 1 }}>
                    {Number(selectedClosure.lat).toFixed(4)}, {Number(selectedClosure.lon).toFixed(4)}
                  </Typography>
                  <Link
                    href={`https://www.google.com/maps/search/?api=1&query=${selectedClosure.lat},${selectedClosure.lon}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    variant="body2"
                    sx={{ display: "inline-flex", alignItems: "center", gap: 0.5 }}
                  >
                    View on map <OpenInNewIcon sx={{ fontSize: 14 }} />
                  </Link>
                </>
              )}
            </DialogContent>
            <DialogActions>
              {selectedClosure.source && (
                <Button
                  component="a"
                  href={selectedClosure.source}
                  target="_blank"
                  rel="noopener noreferrer"
                  startIcon={<OpenInNewIcon />}
                >
                  QuickMap
                </Button>
              )}
              <Button onClick={() => setSelectedClosure(null)}>Close</Button>
            </DialogActions>
          </>
        )}
      </Dialog>
    </Box>
  );
};

export default SearchBarWithAlerts;

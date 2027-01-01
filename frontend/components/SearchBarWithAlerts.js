import React, { useEffect, useState, useRef } from "react";
import {
  Box, TextField, Button, IconButton, Paper, Typography, CircularProgress,
  Dialog, DialogTitle, DialogContent, DialogActions, Chip, Divider, Link
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import WarningAmberIcon from "@mui/icons-material/WarningAmber";
import ChevronLeftIcon from "@mui/icons-material/ChevronLeft";
import ChevronRightIcon from "@mui/icons-material/ChevronRight";
import CloseIcon from "@mui/icons-material/Close";
import OpenInNewIcon from "@mui/icons-material/OpenInNew";
import { getTimeAgo } from "../utils/dateHelpers";

const QUICKMAP_URL = "https://quickmap.dot.ca.gov/";

// Map a closure status to an MUI Chip color so the dialog reads at a glance.
const statusColor = (status) => {
  switch ((status || "").toLowerCase()) {
    case "closed":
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

const SearchBarWithAlerts = ({ onSearch, onLocate }) => {
  const [searchQuery, setSearchQuery] = useState("");
  const [roadClosures, setRoadClosures] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [selectedClosure, setSelectedClosure] = useState(null);
  const intervalRef = useRef(null);

  const handleSearch = () => {
    if (searchQuery.trim()) onSearch(searchQuery);
  };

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

  useEffect(() => {
    if (roadClosures.length <= 2) return;

    intervalRef.current = setInterval(() => {
      setCurrentIndex(prev => (prev + 2) % roadClosures.length);
    }, 3000);

    return () => clearInterval(intervalRef.current);
  }, [roadClosures]);

  const handleNext = () => {
    setCurrentIndex((prev) => (prev + 2) % roadClosures.length);
  };

  const handlePrev = () => {
    setCurrentIndex((prev) => (prev - 2 + roadClosures.length) % roadClosures.length);
  };

  const visibleClosures = roadClosures.slice(currentIndex, currentIndex + 2);

  // Newest feed timestamp across all records, for the "Updated …" line.
  const latestUpdate = roadClosures.reduce((max, c) => {
    const t = c.updatedAt ? new Date(c.updatedAt).getTime() : 0;
    return t > max ? t : max;
  }, 0);

  return (
    <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, gap: 2, mb: 2 }}>
      {/* Search Block */}
      <Paper elevation={3} sx={{ flex: 1, p: 2, display: "flex", alignItems: "center", gap: 1 }}>
        <TextField
          label="🔍 Search by city name"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && handleSearch()}
          fullWidth
        />
        <Button onClick={handleSearch} variant="contained" sx={{ height: 56, whiteSpace: "nowrap", minWidth: { xs: "auto", sm: 64 } }}>
          <SearchIcon />
          <Box component="span" sx={{ display: { xs: "none", sm: "inline" }, ml: 0.5 }}>Search</Box>
        </Button>
        <IconButton onClick={onLocate} color="primary" sx={{ height: 56 }}>
          <MyLocationIcon fontSize="large" />
        </IconButton>
      </Paper>

      {/* Road Closure Alerts Block */}
      <Paper elevation={3} sx={{ flex: 1, p: 2, background: "#fff7f6", position: "relative", minHeight: 112 }}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={0.5}>
          <Typography variant="subtitle1">🚧 Road Closures</Typography>
          <Typography variant="body2" color="text.secondary">
            {loading ? "" : `${roadClosures.length} active`}
          </Typography>
        </Box>

        <Typography variant="caption" color="text.secondary" display="block" mb={1}>
          Full closures and chain controls near Mammoth, Big Bear, Mt. Baldy and
          Heavenly (California only). Check QuickMap before you travel.
        </Typography>

        {loading ? (
          <Box display="flex" justifyContent="center" alignItems="center" height={60}>
            <CircularProgress size={24} />
          </Box>
        ) : roadClosures.length === 0 ? (
          <Typography variant="body2" color="text.secondary">No alerts found.</Typography>
        ) : (
          <>
            {visibleClosures.map((alert, i) => (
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
                  color={alert.type === "chain-control" ? "warning" : "error"}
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

            {roadClosures.length > 2 && (
              <Box sx={{ display: "flex", justifyContent: "flex-end", mt: 1 }}>
                <IconButton onClick={handlePrev} size="small"><ChevronLeftIcon /></IconButton>
                <IconButton onClick={handleNext} size="small"><ChevronRightIcon /></IconButton>
              </Box>
            )}
          </>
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
              <WarningAmberIcon color="warning" />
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
                {selectedClosure.type && (
                  <Chip
                    label={selectedClosure.type === "chain-control" ? "Chain control" : "Full closure"}
                    size="small"
                    variant="outlined"
                  />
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

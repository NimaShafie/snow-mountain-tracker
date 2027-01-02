import React, { useEffect, useState } from "react";
import Head from "next/head";
import {
  Box, TextField, Button, Typography, Container, Paper,
  IconButton, Drawer, useMediaQuery, Menu, MenuItem, Avatar, CircularProgress
} from "@mui/material";
import SearchIcon from "@mui/icons-material/Search";
import MyLocationIcon from "@mui/icons-material/MyLocation";
import Sidebar from "../components/Sidebar";
import dynamic from "next/dynamic";
import MountainFilter from "../components/MountainFilter";
import BookingSystem from "../components/BookingSystem";
import Calendar from "../components/Dashboard";
import LoginModal from "../components/Auth/LoginModal";
import RegisterModal from "../components/Auth/RegisterModal";
import { useAuth } from "../context/AuthContext";
import { useTheme } from "@mui/material/styles";
import Snowfall from "../components/Snowfall";
import { useModalStore } from "../store/useModalStore";
import { useRouter } from "next/router";
import SearchBarWithAlerts from "../components/SearchBarWithAlerts";
import Seo from "../components/Seo";
import { SITE, absoluteUrl } from "../lib/site";

const Map = dynamic(() => import("../components/Map"), {
    ssr: false,
    loading: () => <div style={{ height: "500px" }}>Loading map...</div>
});

const Home = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [mountains, setMountains] = useState([]);
  const [mapCenter, setMapCenter] = useState(null);
  const [filters, setFilters] = useState({
    showHasSnow: true,
    showForecastSnow: true,
    showNoSnow: true,
    forecastDays: 7
  });
  const [mapKey, setMapKey] = useState(0);
  const [hoveredMountain, setHoveredMountain] = useState(null);
  const [lockedMountain, setLockedMountain] = useState(null);
  const [selectedMountain, setSelectedMountain] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [selectedDate, setSelectedDate] = useState(null);
  const [refreshing, setRefreshing] = useState(false);
  const { user, logout } = useAuth();
  const { modalType, openModal, closeModal } = useModalStore();
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("md"));
  const router = useRouter();

  const [scrolled, setScrolled] = useState(false);
  const [menuAnchor, setMenuAnchor] = useState(null);

  useEffect(() => {
    const fetchMountains = async () => {
      try {
        const url = `${process.env.NEXT_PUBLIC_API_BASE}/mountains`;
        const response = await fetch(url);
        if (!response.ok) throw new Error("Mountains API not found");
        const data = await response.json();
        setMountains(data);
      } catch (error) {
        console.error("❌ Mountains API error:", error);
      }
    };
    fetchMountains();
  }, []);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 50);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleSearch = async () => {
    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${searchQuery}`);
      const data = await response.json();
      if (data.length > 0) {
        const { lat, lon } = data[0];
        setMapCenter({ lat: parseFloat(lat), lon: parseFloat(lon) });
        // setMapKey((prev) => prev + 1);
      } else {
        alert("Location not found.");
      }
    } catch (error) {
      console.error("Search error:", error);
    }
  };

  const handleMountainHover = (mtn) => {
    if (!lockedMountain || mtn?.name !== lockedMountain?.name) {
      setHoveredMountain(mtn);
    }
  };

  const handleMountainSelect = (mtn) => {
    setLockedMountain(mtn);
    setSelectedMountain(mtn);
    setHoveredMountain(mtn);
  };

  const handleMenuOpen = (e) => setMenuAnchor(e.currentTarget);
  const handleMenuClose = () => setMenuAnchor(null);

  const handleViewProfile = () => {
    router.push("/profile");
    handleMenuClose();
  };

  const handleMyBookings = () => {
    router.push("/my-bookings");
    handleMenuClose();
  };

  const handleLogout = () => {
    logout();
    handleMenuClose();
  };

  const handleRefresh = async () => {
    try {
      setRefreshing(true);
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_BASE}/mountains/refresh`, { method: "POST" });
      if (!res.ok) throw new Error("Refresh failed");

      const updated = await fetch(`${process.env.NEXT_PUBLIC_API_BASE}/mountains`);
      const data = await updated.json();
      setMountains(data);
    } catch (err) {
      console.error("Error refreshing mountain weather:", err.message);
      alert("Failed to refresh weather.");
    } finally {
      setRefreshing(false);
    }
  };

  const getInitials = () => {
    if (user?.name) return user.name[0].toUpperCase();
    return user?.email?.[0].toUpperCase() || "U";
  };

  return (
    <Box sx={{ minHeight: "100dvh", display: "flex", flexDirection: "column", position: "relative", zIndex: 1, overflowX: "hidden", backgroundColor: "transparent", pb: { xs: "calc(56px + env(safe-area-inset-bottom))", md: "40px" } }}>
      <Snowfall />
      <Head>
        <link rel="icon" href="/logo/smt-logo.png" />
      </Head>
      <Seo
        title="Live Snow Reports, Resort Map & Lift Tickets"
        description="Check real-time snowfall, temperature and conditions at ski resorts near you, see live road and chain-control closures, and book lift tickets in minutes."
        path="/"
        jsonLd={[
          {
            "@context": "https://schema.org",
            "@type": "WebApplication",
            name: SITE.name,
            url: SITE.url,
            applicationCategory: "TravelApplication",
            operatingSystem: "Web",
            description: SITE.description,
            offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          },
          {
            "@context": "https://schema.org",
            "@type": "Organization",
            name: SITE.name,
            url: SITE.url,
            logo: absoluteUrl(SITE.ogImage),
          },
        ]}
      />

      {/* HEADER */}
      <Box
        component="header"
        sx={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          pt: "calc(env(safe-area-inset-top) + 12.8px)",
          pb: 1.6,
          pl: "calc(env(safe-area-inset-left) + 16px)",
          pr: "calc(env(safe-area-inset-right) + 16px)",
          backgroundColor: scrolled ? "#104ca1" : "#1565c0",
          color: "white",
          zIndex: 1200,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 1,
          textAlign: "center",
          boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
          transition: "background-color 0.3s"
        }}
      >
        {/* Spacer (desktop only) balances the auth controls so the title stays centered. */}
        <Box sx={{ display: { xs: "none", md: "block" }, width: 160, flexShrink: 0 }} />

        <Typography
          variant="h4"
          sx={{
            animation: "fadeInDown 0.5s ease-in-out",
            flex: 1,
            minWidth: 0,
            fontSize: { xs: "1.15rem", sm: "1.6rem", md: "2.125rem" },
            whiteSpace: "nowrap",
            overflow: "hidden",
            textOverflow: "ellipsis"
          }}
        >
          🏔️ Snow Mountain Tracker 🏔️
        </Typography>

        <Box sx={{ display: "flex", gap: 1, flexShrink: 0 }}>
          {user ? (
            <>
              <IconButton onClick={handleMenuOpen} sx={{ p: 0.5 }}>
                <Avatar>{getInitials()}</Avatar>
              </IconButton>
              <Menu anchorEl={menuAnchor} open={Boolean(menuAnchor)} onClose={handleMenuClose}>
                <MenuItem onClick={handleViewProfile}>👤 View Profile</MenuItem>
                <MenuItem onClick={handleMyBookings}>📅 My Bookings</MenuItem>
                <MenuItem onClick={handleLogout}>🚪 Logout</MenuItem>
              </Menu>
            </>
          ) : (
            <>
              <Button variant="contained" size={isMobile ? "small" : "medium"} onClick={() => openModal("login")}>Login</Button>
              <Button variant="contained" size={isMobile ? "small" : "medium"} onClick={() => openModal("register")}>Register</Button>
            </>
          )}
        </Box>
      </Box>

      {/* MAIN LAYOUT */}
      <Container maxWidth="xl" sx={{ flex: 1, pt: { xs: "calc(env(safe-area-inset-top) + 72px)", md: "85px" }, pb: 4, px: { xs: 1.5, sm: 3 } }}>
        <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, alignItems: { xs: "stretch", md: "flex-start" }, justifyContent: "space-between", gap: 2 }}>
          <Box sx={{
            flexBasis: { md: "22%" },
            width: { xs: "100%", md: "auto" },
            minWidth: { xs: 0, md: 280 },
            maxWidth: { xs: "100%", md: 360 },
            height: {
              xs: "auto",
              md: "60vh",
            },
            minHeight: { md: 360 },
            p: 2,
            borderRadius: 2,
            boxShadow: 3,
            overflow: "hidden",
            position: "relative",
            display: "flex",
            justifyContent: "center",
            alignItems: "center",
            "&::before": {
              content: '""',
              position: "absolute",
              top: "50%",
              left: "50%",
              width: "120%",
              height: "120%",
              transform: "translate(-50%, -50%)",
              backgroundImage: "url('/logo/smt-logo.png')",
              backgroundSize: "contain",
              backgroundRepeat: "no-repeat",
              backgroundPosition: "center",
              opacity: 0.3,
              zIndex: 0
            }
          }}>
            <Box sx={{ zIndex: 1, width: "100%" }}>
              {mountains.length === 0 ? (
                <Box display="flex" justifyContent="center" alignItems="center" height="100%">
                  <CircularProgress />
                </Box>
              ) : (
                <Sidebar
                  key={lockedMountain?.name || "sidebar"}
                  mountains={mountains}
                  setMapCenter={setMapCenter}
                  hoveredMountain={hoveredMountain}
                  lockedMountain={lockedMountain}
                  onMountainHover={handleMountainHover}
                  onMountainSelect={handleMountainSelect}
                  onRefresh={handleRefresh}
                  loading={refreshing}
                />
              )}
            </Box>
          </Box>

          {/* MAP AND FILTER */}
          <Box sx={{ flexGrow: 1, display: "flex", flexDirection: "column", width: { xs: "100%", md: "auto" }, minWidth: { xs: 0, md: 700 } }}>
            <Box sx={{ height: { xs: "65dvh", md: "60vh" }, minHeight: 360, borderRadius: 1, boxShadow: 8, position: "relative", display: "flex", flexDirection: "column" }}>
              <MountainFilter filters={filters} setFilters={setFilters} />
              <Box sx={{ flex: 1, minHeight: 0 }}>
                <Map
                  center={mapCenter}
                  filters={filters}
                  onMountainHover={handleMountainHover}
                  onMountainSelect={handleMountainSelect}
                  lockedMountain={lockedMountain}
                />
              </Box>
            </Box>
          </Box>
        </Box>

        {/* ROAD CLOSURES */}
        <Box sx={{ mt: 2.5 }}>
          <SearchBarWithAlerts
            focusLocation={
              mapCenter
                || (lockedMountain?.latitude != null
                  ? { lat: lockedMountain.latitude, lon: lockedMountain.longitude }
                  : null)
            }
          />
        </Box>

        {/* BOOKING & CALENDAR */}
        <Box sx={{ display: "flex", flexDirection: { xs: "column", md: "row" }, justifyContent: "space-between", alignItems: "stretch", gap: 2, mt: 2.5 }}>
          <Box sx={{ flex: 1, minWidth: 0 }}>
            <BookingSystem mountains={mountains} selectedMountain={selectedMountain} />
          </Box>
          <Paper elevation={3} sx={{
            flex: 1,
            p: 3,
            borderRadius: 2,
            backgroundColor: "rgba(255,255,255,0.8)",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between"
          }}>
            <Calendar selectedDate={selectedDate} onDateChange={setSelectedDate} />
          </Paper>
        </Box>
      </Container>

      {/* FOOTER & WATERMARK */}
      <Box component="footer" sx={{
        position: "fixed",
        bottom: 0,
        left: 0,
        right: 0,
        pt: 1.6,
        pb: "calc(env(safe-area-inset-bottom) + 12.8px)",
        px: "calc(env(safe-area-inset-left) + 16px)",
        textAlign: "center",
        backgroundColor: "#1565c0",
        color: "white",
        zIndex: 1100
      }}>
        <Typography variant="body2">
          © 2026–2027 Snow Mountain Tracker&nbsp;·&nbsp;Made by{" "}
          <Box
            component="a"
            href="https://github.com/NimaShafie"
            target="_blank"
            rel="noopener noreferrer"
            sx={{ color: "inherit", fontWeight: 600, textDecoration: "underline" }}
          >
            Nima Shafie
          </Box>
        </Typography>
      </Box>

      <Box
        component="img"
        src="/logo/smt-logo.png"
        alt="SMT Watermark"
        sx={{
          display: { xs: "none", md: "block" },
          position: "fixed",
          bottom: 53,
          right: 10,
          width: 140,
          opacity: 0.87,
          pointerEvents: "none",
          zIndex: 0,
          animation: "floatLogo 6s ease-in-out infinite"
        }}
      />

      {modalType === "login" && <LoginModal onClose={closeModal} onSwitchToRegister={() => openModal("register")} />}
      {modalType === "register" && <RegisterModal onClose={closeModal} onSwitchToLogin={() => openModal("login")} />}
    </Box>
  );
};

export default Home;

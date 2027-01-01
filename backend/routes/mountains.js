const express = require('express');
const router = express.Router();
const { rateLimit } = require('express-rate-limit');
const db = require('../models/database');
const weatherSync = require('../jobs/weatherSync');
const mountainController = require('../controllers/mountainController');

// These endpoints trigger outbound weather-API calls (capped at 1,000/day), so
// throttle them to stop an unauthenticated caller from exhausting the quota.
const refreshLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many refresh requests, please try again later.' }
});

// Skip the external weather call when a mountain was refreshed this recently.
const REFRESH_ONE_MIN_INTERVAL_MS = 10 * 60 * 1000;

router.get('/', mountainController.getMountains);

router.post('/refresh', refreshLimiter, async (req, res) => {
  try {
    await weatherSync.runOnce();
    res.status(200).json({ message: 'Mountain weather refreshed.' });
  } catch (err) {
    console.error('❌ Manual weather refresh failed:', err.message);
    res.status(500).json({ error: 'Failed to refresh weather' });
  }
});

router.post('/refresh-one', refreshLimiter, async (req, res) => {
  const { name } = req.query;
  if (!name) return res.status(400).json({ message: "Missing name" });

  try {
    const [rows] = await db.query("SELECT * FROM mountains WHERE name = ?", [name]);
    if (!rows.length) return res.status(404).json({ message: "Mountain not found" });

    const mountain = rows[0];

    // If it was refreshed in the last 10 minutes, skip the weather API call but
    // still return 200 — the frontend calls this and expects a success response.
    const lastUpdated = mountain.lastUpdated ? new Date(mountain.lastUpdated).getTime() : 0;
    if (lastUpdated && Date.now() - lastUpdated < REFRESH_ONE_MIN_INTERVAL_MS) {
      return res.status(200).json({ message: "Mountain recently updated", name, skipped: true });
    }

    await weatherSync.refreshSingleMountain(mountain);

    res.json({ message: "Mountain updated", name });
  } catch (err) {
    console.error("❌ Error refreshing single mountain:", err.message);
    res.status(500).json({ error: "Failed to refresh mountain" });
  }
});

module.exports = router;

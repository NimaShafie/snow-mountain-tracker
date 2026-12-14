const express = require('express');
const router = express.Router();
const { getRoadClosures } = require('../api/roadClosures');

// Serve live road-closure data from the cache populated by jobs/weatherSync.js
// (Overpass API in production, or mock closures when USE_MOCK_CLOSURES=true).
router.get('/', getRoadClosures);

module.exports = router;

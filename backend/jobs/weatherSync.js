const db = require('../models/database');
const axios = require('axios');
const haversine = require('haversine-distance');
const roadClosureCache = require("../utils/roadClosureCache");
const roadClosureStore = require("../utils/roadClosureStore");

const STALE_THRESHOLD_MS = 3 * 60 * 60 * 1000;

// Overpass fair-use: identify the app in the User-Agent (never a browser, no
// personal name/email), declare a query [timeout:], and on any failure keep the
// last good data and wait for the next scheduled run — no retry loop, no server
// switching. See https://dev.overpass-api.de/overpass-doc/en/preface/commons.html
// and https://operations.osmfoundation.org/policies/api/.
const OVERPASS_URL = "https://overpass-api.de/api/interpreter";
const OVERPASS_USER_AGENT = "SnowMountainTracker/1.0 (+https://smtracker.shafie.org)";
const OVERPASS_QUERY_TIMEOUT_S = 90;            // [timeout:] inside the query
const OVERPASS_AXIOS_TIMEOUT_MS = 95000;        // slightly longer than the query
const CLOSURES_REFRESH_INTERVAL_MS = 3 * 60 * 60 * 1000; // skip if refreshed this recently
const CLOSURE_SEARCH_RADIUS_M = 16000;

const runOnce = async () => {
  try {
    const [mountains] = await db.query(
      'SELECT id, name, latitude, longitude, lastUpdated FROM mountains'
    );

    const apiKey = process.env.VISUAL_CROSSING_WEATHER_API_KEY;
    if (!apiKey) return console.error('Missing weather API key');

    const now = Date.now();
    const staleMountains = mountains.filter(m =>
      !m.lastUpdated || new Date(m.lastUpdated).getTime() < now - STALE_THRESHOLD_MS
    );

    if (staleMountains.length === 0) {
      console.log('🟢 All mountains are up to date — skipping weather sync.');
    } else {
      for (const mountain of staleMountains) {
        await refreshSingleMountain(mountain);
      }
      console.log(`✅ Updated ${staleMountains.length} mountain(s)`);
    }
  } catch (error) {
    console.error('❌ Global Weather Sync Failure:', error.message);
  }
};

async function refreshSingleMountain(mountain) {
  const url = `https://weather.visualcrossing.com/VisualCrossingWebServices/rest/services/timeline/${mountain.latitude},${mountain.longitude}?unitGroup=us&include=current,days&key=${process.env.VISUAL_CROSSING_WEATHER_API_KEY}&contentType=json`;

  try {
    const { data } = await axios.get(url);
    const day = data.days?.[0];
    const current = data.currentConditions;

    await db.query(`
      UPDATE mountains SET 
        temperature = ?, snowfallCurrent = ?, forecastSnow = ?, forecastDays = ?,
        visibility = ?, rainLast24h = ?, chainsRequired = ?, hasSnow = ?, 
        weather = ?, lastUpdated = NOW()
      WHERE id = ?`, [
      day.temp || 32,
      day.snowdepth || 0,
      day.snow > 0 ? 1 : 0,
      day.snow > 0 ? 1 : 0,
      day.visibility || 10,
      day.precip || 0,
      day.snowdepth > 0 ? 1 : 0,
      day.snowdepth > 0 ? 1 : 0,
      current?.conditions || "Clear",
      mountain.id
    ]);

    console.log(`🔄 Updated weather for ${mountain.name}`);
  } catch (err) {
    console.error(`❌ Error refreshing ${mountain.name}:`, err.response?.status || err.message);
  }
}

async function refreshRoadClosures() {
  try {
    // 🔁 Inject mock closures when the flag is set. Checked before any DB access
    // so local dev / demos work without a database connection.
    if (process.env.USE_MOCK_CLOSURES === "true") {
      console.warn("⚠️ Using mock closures (USE_MOCK_CLOSURES=true)");

      const mockClosures = [
        {
          id: "mock-1",
          location: "Mock Closure near Big Bear",
          lat: 34.27,
          lon: -116.88,
          status: "Closed",
          details: "Mocked for development.",
          source: "https://example.com"
        },
        {
          id: "mock-2",
          location: "Mock Closure near Mammoth",
          lat: 37.63,
          lon: -118.875,
          status: "Delayed",
          details: "Testing display of delayed roads.",
          source: "https://example.com"
        }
      ];

      roadClosureCache.setClosures(mockClosures);
      return;
    }

    // Hydrate the last good result from MySQL. This keeps the in-memory cache
    // warm after a restart and tells us when we last succeeded, so a restart
    // does not trigger a fresh Overpass request.
    let stored = null;
    try {
      stored = await roadClosureStore.load();
    } catch (err) {
      console.error("❌ Could not load stored road closures:", err.message);
    }
    if (stored) {
      roadClosureCache.setClosures(stored.closures);
      if (stored.fetchedAt && Date.now() - stored.fetchedAt < CLOSURES_REFRESH_INTERVAL_MS) {
        console.log("🟢 Road closures refreshed within the last 3h — skipping Overpass fetch.");
        return;
      }
    }

    const [mountains] = await db.query("SELECT name, latitude, longitude FROM mountains");
    if (!mountains.length) return;

    // 🛰️ One combined Overpass query for all mountains (not one request each).
    const query = buildOverpassQuery(mountains);

    let res;
    try {
      res = await axios.post(OVERPASS_URL, `data=${encodeURIComponent(query)}`, {
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "User-Agent": OVERPASS_USER_AGENT
        },
        timeout: OVERPASS_AXIOS_TIMEOUT_MS
      });
    } catch (err) {
      // 406 / 429 / 5xx / network error: keep the previous data and wait for the
      // next 3-hour run. Deliberately no retry loop and no server switching —
      // hammering or hopping servers is what gets a client blocked.
      const status = err.response?.status;
      console.error(`❌ Overpass request failed (${status || err.code || err.message}) — keeping previous closures`);
      return;
    }

    const closures = parseClosures(res.data, mountains);

    roadClosureCache.setClosures(closures);
    try {
      await roadClosureStore.save(closures);
    } catch (err) {
      console.error("❌ Could not persist road closures:", err.message);
    }
    console.log(`🚦 Synced ${closures.length} closures from Overpass`);
  } catch (err) {
    console.error("❌ Road closure sync failed:", err.message);
  }
}

// Build a single Overpass query spanning every mountain. Declaring [timeout:]
// keeps us under the server's default 180s cap for this larger combined query.
function buildOverpassQuery(mountains) {
  const clauses = [];
  for (const mtn of mountains) {
    const lat = parseFloat(mtn.latitude);
    const lon = parseFloat(mtn.longitude);
    if (Number.isNaN(lat) || Number.isNaN(lon)) continue;
    const at = `(around:${CLOSURE_SEARCH_RADIUS_M},${lat},${lon})`;
    clauses.push(`  way["highway"]["access"="no"]${at};`);
    clauses.push(`  way["highway"]["construction"]${at};`);
    clauses.push(`  way["highway"]["disused"]${at};`);
  }
  return `[out:json][timeout:${OVERPASS_QUERY_TIMEOUT_S}];\n(\n${clauses.join("\n")}\n);\nout center;`;
}

// Turn Overpass elements into closure markers: label each with its nearest
// mountain and drop duplicates that the overlapping search radii return twice.
function parseClosures(data, mountains) {
  const byId = new Map();
  for (const el of (data && data.elements) || []) {
    if (!el.center || !el.tags) continue;

    const id = `osm-${el.id}`;
    if (byId.has(id)) continue; // dedupe by OSM id

    const near = nearestMountain(el.center.lat, el.center.lon, mountains);
    byId.set(id, {
      id,
      location: el.tags.name || (near ? `near ${near.name}` : "Unknown location"),
      lat: el.center.lat,
      lon: el.center.lon,
      status: el.tags.construction ? "Construction" : el.tags.disused ? "Disused" : "Closed",
      details: el.tags.highway ? `Tagged as: ${el.tags.highway}` : "Unknown type",
      source: `https://openstreetmap.org/way/${el.id}`
    });
  }
  return Array.from(byId.values());
}

function nearestMountain(lat, lon, mountains) {
  let best = null;
  let bestDist = Infinity;
  for (const mtn of mountains) {
    const mlat = parseFloat(mtn.latitude);
    const mlon = parseFloat(mtn.longitude);
    if (Number.isNaN(mlat) || Number.isNaN(mlon)) continue;
    const d = haversine({ lat, lon }, { lat: mlat, lon: mlon });
    if (d < bestDist) {
      bestDist = d;
      best = mtn;
    }
  }
  return best;
}

const SYNC_INTERVAL_MS = 3 * 60 * 60 * 1000; // 3 hours

// Kick off the initial sync and schedule recurring runs. Call this explicitly
// from the server entrypoint so that merely requiring this module has no side
// effects (makes it safe to import in routes and tests).
function start() {
  runOnce();
  refreshRoadClosures();
  setInterval(() => {
    runOnce();
    refreshRoadClosures();
  }, SYNC_INTERVAL_MS);
}

module.exports = {
  runOnce,
  refreshSingleMountain,
  refreshRoadClosures,
  start,
  // Exposed for unit tests (mocked responses — no network access).
  buildOverpassQuery,
  parseClosures
};

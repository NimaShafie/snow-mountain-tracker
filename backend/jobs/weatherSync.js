const db = require('../models/database');
const axios = require('axios');

const STALE_THRESHOLD_MS = 3 * 60 * 60 * 1000;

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

const SYNC_INTERVAL_MS = 3 * 60 * 60 * 1000; // 3 hours

// Kick off the initial weather sync and schedule recurring runs. Call this
// explicitly from the server entrypoint so that merely requiring this module
// has no side effects (makes it safe to import in routes and tests). Road
// closures run on their own timer — see jobs/roadClosureSync.js.
function start() {
  runOnce();
  setInterval(runOnce, SYNC_INTERVAL_MS);
}

module.exports = {
  runOnce,
  refreshSingleMountain,
  start,
};

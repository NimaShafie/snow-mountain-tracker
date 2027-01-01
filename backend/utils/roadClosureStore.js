const db = require("../models/database");

// Single-row durable cache for road closures. Persisting to MySQL (the only
// writable store in production) means a restart reuses the last good result
// instead of firing a fresh Overpass request. Requires the road_closures_cache
// table — see docs/schema.sql.
const STORE_ID = 1;

// Read the last good closures and when they were fetched. Returns null when
// nothing has been stored yet.
async function load() {
  const [rows] = await db.query(
    "SELECT closures, fetched_at FROM road_closures_cache WHERE id = ? LIMIT 1",
    [STORE_ID]
  );
  if (!rows || rows.length === 0) return null;

  const row = rows[0];
  let closures;
  try {
    closures = typeof row.closures === "string" ? JSON.parse(row.closures) : row.closures;
  } catch {
    closures = [];
  }

  return {
    closures: Array.isArray(closures) ? closures : [],
    fetchedAt: row.fetched_at ? new Date(row.fetched_at).getTime() : 0,
  };
}

// Upsert the last good closures and stamp fetched_at with the server clock.
async function save(closures) {
  await db.query(
    `INSERT INTO road_closures_cache (id, closures, fetched_at)
     VALUES (?, ?, NOW())
     ON DUPLICATE KEY UPDATE closures = VALUES(closures), fetched_at = VALUES(fetched_at)`,
    [STORE_ID, JSON.stringify(closures)]
  );
}

module.exports = { load, save };

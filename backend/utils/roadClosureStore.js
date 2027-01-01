const db = require("../models/database");

// Single-row durable cache for road closures. Persisting to MySQL (the only
// writable store in production) means a restart reuses the last good result
// instead of immediately re-hitting the Caltrans feeds. Requires the
// road_closures_cache table — see docs/schema.sql.
//
// The `closures` column holds the full two-feed sync state as JSON — each
// feed's kept records plus its own fetch time — not a bare array. We cannot
// change the table, so the column name is historical. load() also tolerates an
// empty table and the previous format (a bare array), returning it as-is for
// the sync job to normalize.
const STORE_ID = 1;

// Read the stored state and when the row was last written. Returns null when
// nothing has been stored yet.
async function load() {
  const [rows] = await db.query(
    "SELECT closures, fetched_at FROM road_closures_cache WHERE id = ? LIMIT 1",
    [STORE_ID]
  );
  if (!rows || rows.length === 0) return null;

  const row = rows[0];
  let data;
  try {
    data = typeof row.closures === "string" ? JSON.parse(row.closures) : row.closures;
  } catch {
    data = null;
  }

  return {
    data,
    fetchedAt: row.fetched_at ? new Date(row.fetched_at).getTime() : 0,
  };
}

// Upsert the sync state and stamp fetched_at with the server clock.
async function save(data) {
  await db.query(
    `INSERT INTO road_closures_cache (id, closures, fetched_at)
     VALUES (?, ?, NOW())
     ON DUPLICATE KEY UPDATE closures = VALUES(closures), fetched_at = VALUES(fetched_at)`,
    [STORE_ID, JSON.stringify(data)]
  );
}

module.exports = { load, save };

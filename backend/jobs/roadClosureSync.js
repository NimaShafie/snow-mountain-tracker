const axios = require("axios");
const haversine = require("haversine-distance");
const roadClosureCache = require("../utils/roadClosureCache");
const roadClosureStore = require("../utils/roadClosureStore");

// Live road closures + chain controls from Caltrans' public feeds (no API key).
// Two feeds, each published per Caltrans district:
//   - Lane Closure System (LCS): full road closures, refreshed ~every 5 min.
//   - Chain Control (CC): chain requirements / road-closed, refreshed ~every min.
// We cover only the four mountains Caltrans has data for (California only). For
// anything else the UI says coverage is unavailable — it never implies the
// roads are open. Field descriptions:
//   https://cwwp2.dot.ca.gov/documentation/lcs/lcs-field-description.htm
//   https://cwwp2.dot.ca.gov/documentation/cc/cc-field-description.htm

const QUICKMAP_URL = "https://quickmap.dot.ca.gov/";
const USER_AGENT = "SnowMountainTracker/1.0 (+https://smtracker.shafie.org)";

// Districts whose feeds can contain a covered mountain (Sierra + SoCal ranges).
const DISTRICTS = [3, 7, 8, 9, 10];

// Fetch one file at a time with a short timeout; District 7 is ~9 MB unpacked,
// so we parse/filter each response before loading the next to stay well under
// the 2 GB the host has. No retry loop — a failure waits for the next run.
const FETCH_TIMEOUT_MS = 30000;
const REFRESH_INTERVAL_MS = 15 * 60 * 1000; // own 15-minute timer
const STALE_DROP_MS = 2 * 60 * 60 * 1000;   // drop a feed after 2h of failures
const COVERAGE_RADIUS_M = 40000;            // keep records within 40 km

// The only mountains Caltrans covers. Heavenly straddles the state line; only
// the California side has Caltrans data. Names match the `mountains` table.
const COVERED_MOUNTAINS = [
  { name: "Mammoth Mountain", lat: 37.6308, lon: -119.0326 },
  { name: "Big Bear Mountain", lat: 34.2364, lon: -116.8893 },
  { name: "Mt. Baldy", lat: 34.2701, lon: -117.622 },
  { name: "Heavenly Mountain", lat: 38.9351, lon: -119.9398 },
];

const dd = (d) => String(d).padStart(2, "0");
const lcsUrl = (d) => `https://cwwp2.dot.ca.gov/data/d${d}/lcs/lcsStatusD${dd(d)}.json`;
const ccUrl = (d) => `https://cwwp2.dot.ca.gov/data/d${d}/cc/ccStatusD${dd(d)}.json`;

const asArray = (v) => (Array.isArray(v) ? v : []);
const asStr = (v) => (v == null ? "" : String(v)).trim();
const asNum = (v) => parseFloat(v);

// Tidy a Caltrans location name. District 9 names trail a sign code behind a run
// of underscores, e.g. "S Jct. 158 _ _ _ _ _ _ (20)34" or
// "Lee Vining City Limits_ _ _ (20)23". Cut at the first underscore, collapse
// repeated spaces and trim. Callers fall back to nearbyPlace when nothing is left.
function cleanLocationName(raw) {
  let name = asStr(raw);
  const cut = name.indexOf("_");
  if (cut !== -1) name = name.slice(0, cut);
  return name.replace(/\s+/g, " ").trim();
}

// Skip records without a usable point. The Caltrans feeds occasionally carry
// blanks, zeroes or (in some District 7 rows) garbage in place of a coordinate.
function isValidCoord(lat, lon) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lon) <= 180 &&
    !(lat === 0 && lon === 0)
  );
}

// Nearest covered mountain within the coverage radius, or null if too far.
function nearestCoveredMountain(lat, lon) {
  let best = null;
  let bestDist = Infinity;
  for (const m of COVERED_MOUNTAINS) {
    const d = haversine({ lat, lon }, { lat: m.lat, lon: m.lon });
    if (d < bestDist) {
      bestDist = d;
      best = m;
    }
  }
  return best && bestDist <= COVERAGE_RADIUS_M ? best : null;
}

// Map a chain-control status code to our three user-facing states, or null to
// ignore it. R-0 means no controls; MIN/MAX/TTA/TS/TTSD apply only to trucks.
// Malformed District 7 rows put a longitude in this field — it matches nothing
// here, so it is ignored.
function mapChainStatus(raw) {
  const s = asStr(raw).toUpperCase();
  if (s === "RC" || s === "ROAD CLOSED") return "Closed";
  if (s === "HT") return "Traffic held"; // all traffic held at the checkpoint
  if (/^R-?[123]$/.test(s)) return "Chains required";
  return null;
}

// Human-readable reopening estimate. closureEndEpoch is seconds since epoch;
// guard against a value already in milliseconds.
function reopeningText(closure) {
  if (asStr(closure.isClosureEndIndefinite) === "true") return "no estimated reopening";
  const epoch = asNum(closure.closureEndEpoch);
  if (!Number.isFinite(epoch) || epoch <= 0) return "";
  const ms = epoch > 1e12 ? epoch : epoch * 1000;
  try {
    return `est. reopening ${new Date(ms).toLocaleString("en-US", {
      timeZone: "America/Los_Angeles",
    })} PT`;
  } catch {
    return "";
  }
}

function closureDetails(closure, endName) {
  let details = "Full closure";
  const work = asStr(closure.typeOfWork);
  if (work) details += ` — ${work}`;
  if (endName) details += `; ends near ${endName}`;
  const reopening = reopeningText(closure);
  if (reopening) details += `; ${reopening}`;
  return details;
}

// Numeric part of a route designation, e.g. "SR-89" -> "89", so the same road
// matches whether it carries an SR/US/I prefix or not.
function routeNumber(route) {
  return asStr(route).replace(/[^0-9]/g, "");
}

// Stable merge key for a closure whose two end points are named (point 4): the
// route plus its two end names, order-independent. Both directions of one closure
// share this key; two separate stretches of the same road do not. Null when
// either name is missing — those records merge by proximity instead.
function endNameKey(route, nameA, nameB) {
  const pair = [asStr(nameA).toLowerCase(), asStr(nameB).toLowerCase()].sort();
  if (!pair[0] || pair[0] === pair[1]) return null;
  return `${routeNumber(route)}|${pair[0]}|${pair[1]}`;
}

// Guarantee unique ids without reshuffling between refreshes: on a collision,
// append the record's coordinates (distinct stretches differ there), then a
// stable counter as a last resort. Feed order is stable, so ids are too.
function makeIdsUnique(records) {
  const seen = new Set();
  for (const r of records) {
    let id = r.id;
    if (seen.has(id)) {
      id = `${r.id}-${r.lat.toFixed(4)}-${r.lon.toFixed(4)}`;
      let n = 2;
      while (seen.has(id)) id = `${r.id}-${r.lat.toFixed(4)}-${r.lon.toFixed(4)}-${n++}`;
    }
    seen.add(id);
    r.id = id;
  }
  return records;
}

// LCS feed: keep only started, un-ended, un-cancelled FULL closures on a
// conventional highway or mainline. Drop Interstate ramps ("I-…"), which are
// just city-freeway noise near Mt. Baldy. Records live under data[].lcs.
function parseClosureRecords(json, fetchedAt) {
  const updatedAt = new Date(fetchedAt).toISOString();
  const out = [];
  for (const item of asArray(json && json.data)) {
    const lcs = item && item.lcs;
    if (!lcs) continue;

    const closure = lcs.closure || {};
    const location = lcs.location || {};
    const begin = location.begin || {};
    const end = location.end || {};

    if (closure.typeOfClosure !== "Full") continue;
    if (asStr(closure.code1097 && closure.code1097.isCode1097) !== "true") continue; // not started
    if (asStr(closure.code1098 && closure.code1098.isCode1098) === "true") continue; // ended
    if (asStr(closure.code1022 && closure.code1022.isCode1022) === "true") continue; // cancelled
    if (closure.facility !== "Conventional Hwy" && closure.facility !== "Mainline") continue;

    const route = asStr(begin.beginRoute);
    if (route.startsWith("I-")) continue; // ramp / freeway noise near Mt. Baldy

    const lat = asNum(begin.beginLatitude);
    const lon = asNum(begin.beginLongitude);
    if (!isValidCoord(lat, lon)) continue;

    const near = nearestCoveredMountain(lat, lon);
    if (!near) continue;

    // closureID repeats across records (T18CA, T173CA, T120AA each appear twice);
    // lcs.index is unique per record. Fall back to closureID plus coordinates.
    const closureId =
      asStr(lcs.index) || `${asStr(closure.closureID)}-${lat.toFixed(4)}-${lon.toFixed(4)}`;

    const beginName = cleanLocationName(begin.beginLocationName);
    const endName = cleanLocationName(end.endLocationName);

    out.push({
      id: `caltrans-lcs-${closureId}`,
      location: beginName || `near ${near.name}`,
      lat,
      lon,
      status: "Closed",
      details: closureDetails(closure, endName),
      source: QUICKMAP_URL,
      route,
      type: "closure",
      mountain: near.name,
      updatedAt,
      _endKey: endNameKey(route, beginName, endName),
    });
  }
  return makeIdsUnique(out);
}

// CC feed: keep only in-service road-closed / chains-required controls. Records
// live under data[].cc.
function parseChainControlRecords(json, fetchedAt) {
  const updatedAt = new Date(fetchedAt).toISOString();
  const out = [];
  for (const item of asArray(json && json.data)) {
    const cc = item && item.cc;
    if (!cc) continue;
    if (asStr(cc.inService) !== "true") continue;

    const location = cc.location || {};
    const lat = asNum(location.latitude);
    const lon = asNum(location.longitude);
    if (!isValidCoord(lat, lon)) continue;

    const statusData = cc.statusData || {};
    const status = mapChainStatus(statusData.status);
    if (!status) continue; // R-0, truck-only, or malformed rows

    const near = nearestCoveredMountain(lat, lon);
    if (!near) continue;

    // route and locationName live inside cc.location, not on cc itself.
    const route = asStr(location.route);
    const name = cleanLocationName(location.locationName) || cleanLocationName(location.nearbyPlace);

    // cc.index is unique per record; fall back to route plus coordinates.
    const ccId = asStr(cc.index) || `${route || "rt"}-${lat.toFixed(4)}-${lon.toFixed(4)}`;

    out.push({
      id: `caltrans-cc-${ccId}`,
      location: name || `near ${near.name}`,
      lat,
      lon,
      status,
      details: asStr(statusData.statusDescription) || status,
      source: QUICKMAP_URL,
      route,
      type: "chain-control",
      mountain: near.name,
      updatedAt,
      _endKey: null,
    });
  }
  return makeIdsUnique(out);
}

// Same route at the same spot (~1 km grid). Status is not part of the key.
function spotKey(r) {
  return `${routeNumber(r.route)}|${r.lat.toFixed(2)}|${r.lon.toFixed(2)}`;
}

// The most restrictive status wins at one spot; on a tie the first record wins.
const STATUS_RANK = { Closed: 3, "Traffic held": 2, "Chains required": 1 };
const statusRank = (r) => STATUS_RANK[r.status] || 0;

// Keep one record per key; records without a key are all kept.
function mergeBy(records, keyOf) {
  const byKey = new Map();
  for (const r of records) {
    const key = keyOf(r) || r;
    const existing = byKey.get(key);
    if (!existing || statusRank(r) > statusRank(existing)) byKey.set(key, r);
  }
  return Array.from(byKey.values());
}

// Two steps: first the two directions of one named closure, then everything at
// one spot. Named closures need the second step too, or a closure that is also
// in the chain-control feed is listed twice.
function mergeFeeds(closureRecords, chainRecords) {
  const all = [...asArray(closureRecords), ...asArray(chainRecords)];
  const merged = mergeBy(mergeBy(all, (r) => r._endKey), spotKey);
  // Drop the internal merge key before the records are served.
  return merged.map((r) => {
    const served = { ...r };
    delete served._endKey;
    return served;
  });
}

function emptyFeed() {
  return { records: [], fetchedAt: 0 };
}

function emptyState() {
  return { closures: emptyFeed(), chainControl: emptyFeed() };
}

// Coerce whatever was loaded from storage (empty table, the old Overpass array,
// or a well-formed state object) into the current two-feed shape.
function normalizeState(raw) {
  const state = emptyState();
  if (!raw || Array.isArray(raw)) return state; // empty or legacy format: refetch
  for (const key of ["closures", "chainControl"]) {
    const feed = raw[key];
    if (feed && typeof feed === "object") {
      state[key].records = asArray(feed.records);
      state[key].fetchedAt = Number(feed.fetchedAt) || 0;
    }
  }
  return state;
}

// Empty a feed once it is more than two hours stale — an old closure that may
// since have reopened is worse than showing nothing for that feed.
function applyStaleDrop(state, now) {
  const next = emptyState();
  for (const key of ["closures", "chainControl"]) {
    const feed = state[key] || emptyFeed();
    const fresh = feed.fetchedAt && now - feed.fetchedAt <= STALE_DROP_MS;
    next[key] = {
      records: fresh ? asArray(feed.records) : [],
      fetchedAt: feed.fetchedAt || 0,
    };
  }
  return next;
}

function buildServed(state, now) {
  const active = applyStaleDrop(state, now);
  return mergeFeeds(active.closures.records, active.chainControl.records);
}

// --- mock data for local development (USE_MOCK_CLOSURES=true) ---------------

function mockClosures() {
  const updatedAt = new Date().toISOString();
  return [
    {
      id: "mock-lcs-1",
      location: "SR-203 E of Mammoth Lakes",
      lat: 37.6401,
      lon: -118.9723,
      status: "Closed",
      details: "Full closure — storm; no estimated reopening",
      source: QUICKMAP_URL,
      route: "SR-203",
      type: "closure",
      mountain: "Mammoth Mountain",
      updatedAt,
    },
    {
      id: "mock-cc-1",
      location: "SR-18 W of Big Bear Lake",
      lat: 34.2405,
      lon: -116.9312,
      status: "Chains required",
      details: "R-2: chains required on all vehicles except 4WD with snow tires",
      source: QUICKMAP_URL,
      route: "SR-18",
      type: "chain-control",
      mountain: "Big Bear Mountain",
      updatedAt,
    },
  ];
}

// --- fetching ----------------------------------------------------------------

let state = emptyState();

async function fetchFeedFile(url) {
  const res = await axios.get(url, {
    timeout: FETCH_TIMEOUT_MS,
    responseType: "json",
    decompress: true, // transparently gunzip
    headers: { "User-Agent": USER_AGENT, "Accept-Encoding": "gzip" },
  });
  return res.data;
}

// Refresh one feed across every district, atomically: if any file fails we keep
// the feed's previous records (and its old timestamp) rather than publish a
// partial set missing a district. Returns a fresh feed on full success, or null.
async function refreshFeed(type) {
  const parse = type === "closures" ? parseClosureRecords : parseChainControlRecords;
  const toUrl = type === "closures" ? lcsUrl : ccUrl;
  const fetchedAt = Date.now();
  const records = [];

  // Fetch one district file at a time and filter it down to kept records before
  // the next one loads. `data` is scoped to each iteration, so the ~9 MB
  // District 7 response is collectable before we fetch again — we never hold
  // more than one raw file in memory.
  for (const d of DISTRICTS) {
    let data;
    try {
      data = await fetchFeedFile(toUrl(d));
    } catch (err) {
      const why = err.response ? err.response.status : err.code || err.message;
      console.error(`❌ Caltrans ${type} D${d} fetch failed (${why}) — keeping previous ${type}`);
      return null;
    }
    for (const r of parse(data, fetchedAt)) records.push(r);
  }

  return { records, fetchedAt };
}

function commit() {
  const served = buildServed(state, Date.now());
  roadClosureCache.setClosures(served);
  roadClosureStore.save(state).catch((err) =>
    console.error("❌ Could not persist road closures:", err.message)
  );
  const counts = served.reduce((acc, r) => {
    acc[r.mountain] = (acc[r.mountain] || 0) + 1;
    return acc;
  }, {});
  console.log(`🚦 Caltrans: ${served.length} active closures/controls`, counts);
}

async function refreshRoadClosures() {
  if (process.env.USE_MOCK_CLOSURES === "true") {
    console.warn("⚠️ Using mock closures (USE_MOCK_CLOSURES=true)");
    roadClosureCache.setClosures(mockClosures());
    return;
  }

  try {
    const closures = await refreshFeed("closures");
    if (closures) state.closures = closures;

    const chainControl = await refreshFeed("chainControl");
    if (chainControl) state.chainControl = chainControl;

    commit();
  } catch (err) {
    console.error("❌ Road closure sync failed:", err.message);
  }
}

// Kick off the closure sync on its own 15-minute timer, independent of the
// 3-hour weather sync. Safe to import without side effects — only start()
// touches the network or the clock.
async function start() {
  if (process.env.USE_MOCK_CLOSURES !== "true") {
    try {
      const stored = await roadClosureStore.load();
      if (stored) {
        state = normalizeState(stored.data);
        roadClosureCache.setClosures(buildServed(state, Date.now()));
        if (stored.fetchedAt && Date.now() - stored.fetchedAt < REFRESH_INTERVAL_MS) {
          console.log("🟢 Road closures stored under 15 min ago — skipping initial fetch.");
          setInterval(refreshRoadClosures, REFRESH_INTERVAL_MS);
          return;
        }
      }
    } catch (err) {
      console.error("❌ Could not load stored road closures:", err.message);
    }
  }

  refreshRoadClosures();
  setInterval(refreshRoadClosures, REFRESH_INTERVAL_MS);
}

module.exports = {
  start,
  refreshRoadClosures,
  // Exposed for unit tests (pure helpers — no network access).
  parseClosureRecords,
  parseChainControlRecords,
  mergeFeeds,
  mapChainStatus,
  cleanLocationName,
  makeIdsUnique,
  nearestCoveredMountain,
  applyStaleDrop,
  buildServed,
  COVERED_MOUNTAINS,
  _setState: (s) => {
    state = s;
  },
  _getState: () => state,
};

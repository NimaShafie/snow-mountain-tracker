const test = require("node:test");
const assert = require("node:assert");

const axios = require("axios");
const db = require("../models/database");
const roadClosureCache = require("../utils/roadClosureCache");
const roadClosureStore = require("../utils/roadClosureStore");
const weatherSync = require("../jobs/weatherSync");

const { buildOverpassQuery, parseClosures } = weatherSync;

const MOUNTAINS = [
  { name: "Mammoth Mountain", latitude: 37.6308, longitude: -119.0326 },
  { name: "Big Bear Mountain", latitude: 34.2364, longitude: -116.8893 },
];

// Two distinct ways plus a duplicate of the second (overlapping search radii
// return the same OSM id twice) and one element with no center (skipped).
const SAMPLE_ELEMENTS = [
  { id: 101, center: { lat: 37.64, lon: -119.02 }, tags: { highway: "service", access: "no", name: "Closed Rd A" } },
  { id: 202, center: { lat: 34.25, lon: -116.9 }, tags: { highway: "track", construction: "yes" } },
  { id: 202, center: { lat: 34.25, lon: -116.9 }, tags: { highway: "track", construction: "yes" } },
  { id: 303, tags: { highway: "path", disused: "yes" } },
];

test("buildOverpassQuery: one combined query for all mountains with a declared [timeout:]", () => {
  const query = buildOverpassQuery(MOUNTAINS);

  assert.match(query, /\[out:json\]\[timeout:90\]/);
  // Both mountains appear in the single query body.
  assert.match(query, /around:16000,37\.6308,-119\.0326/);
  assert.match(query, /around:16000,34\.2364,-116\.8893/);
  // Three tag filters per mountain (access=no, construction, disused).
  assert.strictEqual((query.match(/way\["highway"\]/g) || []).length, MOUNTAINS.length * 3);
});

test("parseClosures: dedupes by OSM id and labels each with its nearest mountain", () => {
  const closures = parseClosures({ elements: SAMPLE_ELEMENTS }, MOUNTAINS);

  assert.strictEqual(closures.length, 2); // duplicate 202 dropped, no-center skipped

  const a = closures.find((c) => c.id === "osm-101");
  assert.strictEqual(a.location, "Closed Rd A"); // uses the OSM name when present
  assert.strictEqual(a.status, "Closed");
  assert.strictEqual(a.source, "https://openstreetmap.org/way/101");

  const b = closures.find((c) => c.id === "osm-202");
  assert.strictEqual(b.location, "near Big Bear Mountain"); // nearest-mountain label
  assert.strictEqual(b.status, "Construction");
});

test("refreshRoadClosures: one request with an app User-Agent; persists the deduped result", async (t) => {
  delete process.env.USE_MOCK_CLOSURES;
  roadClosureCache.setClosures([]);

  t.mock.method(roadClosureStore, "load", async () => null);
  const saveMock = t.mock.method(roadClosureStore, "save", async () => {});
  t.mock.method(db, "query", async () => [MOUNTAINS]);
  const postMock = t.mock.method(axios, "post", async () => ({ data: { elements: SAMPLE_ELEMENTS } }));

  await weatherSync.refreshRoadClosures();

  // Exactly one Overpass request (combined), not one per mountain.
  assert.strictEqual(postMock.mock.callCount(), 1);

  const [url, body, cfg] = postMock.mock.calls[0].arguments;
  assert.strictEqual(url, "https://overpass-api.de/api/interpreter");
  const ua = cfg.headers["User-Agent"];
  assert.strictEqual(ua, "SnowMountainTracker/1.0 (+https://smtracker.shafie.org)");
  assert.doesNotMatch(ua, /Mozilla/); // not imitating a browser
  assert.doesNotMatch(ua, /@/); // no email address
  assert.match(decodeURIComponent(body), /\[timeout:90\]/);

  // Cached + persisted result is deduped (2 entries).
  assert.strictEqual(roadClosureCache.getClosures().length, 2);
  assert.strictEqual(saveMock.mock.callCount(), 1);
  assert.strictEqual(saveMock.mock.calls[0].arguments[0].length, 2);
});

test("refreshRoadClosures: skips the request when the last success was under 3 hours ago", async (t) => {
  delete process.env.USE_MOCK_CLOSURES;
  const previous = [{ id: "osm-1", location: "Known Pass", lat: 39.1, lon: -106.2, status: "Closed", details: "x", source: "s" }];
  roadClosureCache.setClosures([]);

  t.mock.method(roadClosureStore, "load", async () => ({
    closures: previous,
    fetchedAt: Date.now() - 60 * 60 * 1000, // 1 hour ago
  }));
  const postMock = t.mock.method(axios, "post", async () => ({ data: { elements: [] } }));
  t.mock.method(db, "query", async () => [MOUNTAINS]);

  await weatherSync.refreshRoadClosures();

  assert.strictEqual(postMock.mock.callCount(), 0); // no Overpass request
  assert.deepStrictEqual(roadClosureCache.getClosures(), previous); // hydrated from store
});

test("refreshRoadClosures: keeps previous data on an Overpass error (406) and does not persist", async (t) => {
  delete process.env.USE_MOCK_CLOSURES;
  const previous = [{ id: "osm-1", location: "Known Pass", lat: 39.1, lon: -106.2, status: "Closed", details: "x", source: "s" }];
  roadClosureCache.setClosures(previous);

  t.mock.method(roadClosureStore, "load", async () => ({
    closures: previous,
    fetchedAt: Date.now() - 4 * 60 * 60 * 1000, // 4 hours ago -> proceed to fetch
  }));
  const saveMock = t.mock.method(roadClosureStore, "save", async () => {});
  t.mock.method(db, "query", async () => [MOUNTAINS]);
  t.mock.method(axios, "post", async () => {
    const err = new Error("Not Acceptable");
    err.response = { status: 406 };
    throw err;
  });

  await weatherSync.refreshRoadClosures(); // must not throw

  assert.deepStrictEqual(roadClosureCache.getClosures(), previous); // unchanged
  assert.strictEqual(saveMock.mock.callCount(), 0); // nothing persisted on error
});

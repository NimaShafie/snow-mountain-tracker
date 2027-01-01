const test = require("node:test");
const assert = require("node:assert");

const axios = require("axios");
const db = require("../models/database");
const roadClosureCache = require("../utils/roadClosureCache");
const weatherSync = require("../jobs/weatherSync");

test("refreshRoadClosures keeps the last good data when every Overpass request fails", async (t) => {
  // Make sure the mock-closures shortcut is off so we exercise the live path.
  delete process.env.USE_MOCK_CLOSURES;

  const previous = [
    {
      id: "osm-1",
      location: "Known Pass",
      lat: 39.1,
      lon: -106.2,
      status: "Closed",
      details: "Previously synced",
      source: "https://openstreetmap.org/way/1",
    },
  ];
  roadClosureCache.setClosures(previous);

  // One mountain in the DB; the Overpass request for it fails (e.g. timeout).
  t.mock.method(db, "query", async () => [
    [{ name: "Test Mountain", latitude: 39.1, longitude: -106.2 }],
  ]);
  t.mock.method(axios, "post", async () => {
    throw new Error("simulated Overpass failure");
  });

  await weatherSync.refreshRoadClosures();

  // Cache must be untouched — a failed refresh must not wipe good data.
  assert.deepStrictEqual(roadClosureCache.getClosures(), previous);
});

const test = require("node:test");
const assert = require("node:assert");
const express = require("express");
const request = require("supertest");

const roadClosureCache = require("../utils/roadClosureCache");
const roadClosuresRoute = require("../routes/roadClosures");

function makeApp() {
  const app = express();
  app.use("/api/road-closures", roadClosuresRoute);
  return app;
}

test("GET /api/road-closures answers at once with [] when the cache is empty", async () => {
  roadClosureCache.setClosures([]);

  const start = Date.now();
  const res = await request(makeApp()).get("/api/road-closures");
  const elapsed = Date.now() - start;

  assert.strictEqual(res.status, 200);
  assert.ok(Array.isArray(res.body));
  assert.strictEqual(res.body.length, 0);
  // Regression guard: the old handler polled the cache for up to 15s. It must
  // now respond immediately instead of blocking on an empty cache.
  assert.ok(elapsed < 1000, `expected an immediate response, took ${elapsed}ms`);
});

test("GET /api/road-closures serves live cached closures with coordinates", async () => {
  roadClosureCache.setClosures([
    {
      id: "t1",
      location: "Test Pass",
      lat: 39.1,
      lon: -106.2,
      status: "Closed",
      details: "Test closure",
      source: "https://example.com",
    },
  ]);

  const res = await request(makeApp()).get("/api/road-closures");

  assert.strictEqual(res.status, 200);
  assert.ok(Array.isArray(res.body));
  assert.strictEqual(res.body.length, 1);
  // Regression guard: the route must return live cache shape (lat/lon/source),
  // not the old hardcoded stub which lacked coordinates.
  assert.strictEqual(res.body[0].lat, 39.1);
  assert.strictEqual(res.body[0].lon, -106.2);
  assert.strictEqual(res.body[0].source, "https://example.com");
});

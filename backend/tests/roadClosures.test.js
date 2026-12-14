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

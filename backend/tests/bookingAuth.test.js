process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";

const test = require("node:test");
const assert = require("node:assert");
const express = require("express");
const cookieParser = require("cookie-parser");
const jwt = require("jsonwebtoken");
const request = require("supertest");

const bookingRoute = require("../routes/booking");

function makeApp() {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use("/api/booking", bookingRoute);
  return app;
}

function tokenFor(user_id) {
  return jwt.sign(
    { user_id, email: "u@example.com", role: "guest" },
    process.env.JWT_SECRET,
    { expiresIn: "15m" }
  );
}

test("GET /api/booking/user/:id without a token returns 401", async () => {
  const res = await request(makeApp()).get("/api/booking/user/5");
  assert.strictEqual(res.status, 401);
});

test("GET /api/booking/user/:id for a different user returns 403 (IDOR blocked)", async () => {
  const res = await request(makeApp())
    .get("/api/booking/user/5")
    .set("Cookie", `token=${tokenFor(9)}`);
  assert.strictEqual(res.status, 403);
});

test("POST /api/booking without a token returns 401", async () => {
  const res = await request(makeApp())
    .post("/api/booking")
    .send({ lift_id: 1, reservation_date: "2026-01-01", slot: "AM" });
  assert.strictEqual(res.status, 401);
});

const test = require("node:test");
const assert = require("node:assert");
const express = require("express");
const request = require("supertest");

const logoutRoute = require("../routes/auth/logout");

function makeApp() {
  const app = express();
  app.use("/api/auth/logout", logoutRoute);
  return app;
}

// Attributes a cookie must carry to actually be cleared by the browser.
function assertClearingAttrs(cookie, domain) {
  assert.match(cookie, /Path=\//);
  assert.match(cookie, /HttpOnly/);
  assert.match(cookie, /Secure/); // SameSite=None is ignored without Secure
  assert.match(cookie, /SameSite=None/);
  assert.match(cookie, /Max-Age=0/);
  if (domain) {
    assert.match(cookie, new RegExp(`Domain=${domain}`));
  } else {
    assert.doesNotMatch(cookie, /Domain=/);
  }
}

test("POST /api/auth/logout clears both cookies with matching attributes (Domain set)", async () => {
  process.env.COOKIE_DOMAIN = "smtracker.shafie.org";

  const res = await request(makeApp()).post("/api/auth/logout");

  assert.strictEqual(res.status, 200);
  const cookies = res.headers["set-cookie"];
  assert.ok(Array.isArray(cookies));

  const token = cookies.find((c) => c.startsWith("token="));
  const refresh = cookies.find((c) => c.startsWith("refreshToken="));
  assert.ok(token, "expected a token cookie to be cleared");
  assert.ok(refresh, "expected a refreshToken cookie to be cleared");

  assertClearingAttrs(token, "smtracker.shafie.org");
  assertClearingAttrs(refresh, "smtracker.shafie.org");
});

test("POST /api/auth/logout omits Domain when COOKIE_DOMAIN is unset", async () => {
  delete process.env.COOKIE_DOMAIN;

  const res = await request(makeApp()).post("/api/auth/logout");

  assert.strictEqual(res.status, 200);
  const cookies = res.headers["set-cookie"];
  const token = cookies.find((c) => c.startsWith("token="));
  const refresh = cookies.find((c) => c.startsWith("refreshToken="));

  assertClearingAttrs(token, null);
  assertClearingAttrs(refresh, null);
});

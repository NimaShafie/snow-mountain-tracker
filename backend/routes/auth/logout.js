const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const db = require("../../models/database");
const logger = require("../../utils/logger");

const DATABASE_ENABLED = process.env.DATABASE_ENABLED === "true";

// Bumping token_version invalidates every outstanding refresh token for the
// user (see refresh-token.js). Best-effort: never let it block the logout
// response, and a no-op when there's no DB (tests / mock-mode demo).
async function revokeRefreshTokens(req) {
  if (!DATABASE_ENABLED) return;
  const cookieToken = req.cookies?.token || req.cookies?.refreshToken;
  if (!cookieToken) return;
  try {
    const secret = req.cookies?.token
      ? process.env.JWT_SECRET
      : (process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET);
    const payload = jwt.verify(cookieToken, secret);
    await db.query(
      "UPDATE users SET token_version = COALESCE(token_version, 0) + 1 WHERE user_id = ?",
      [payload.user_id]
    );
  } catch (err) {
    logger.warn("Logout token revocation skipped:", err.message);
  }
}

router.post("/", async (req, res) => {
  await revokeRefreshTokens(req);

  // Clear both the access and refresh cookies. The attributes must match what
  // login set (Path, HttpOnly, Secure, SameSite, Domain) or the browser keeps
  // the old cookie. SameSite=None requires Secure, otherwise browsers ignore
  // the header entirely. Omit Domain when COOKIE_DOMAIN is unset (local dev).
  const domain = process.env.COOKIE_DOMAIN;
  const domainAttr = domain ? `; Domain=${domain}` : "";
  const attrs = `Path=/; HttpOnly; Secure; SameSite=None; Max-Age=0${domainAttr}`;

  res.setHeader("Set-Cookie", [
    `token=; ${attrs}`,
    `refreshToken=; ${attrs}`
  ]);
  res.status(200).json({ message: "Logged out" });
});

module.exports = router;

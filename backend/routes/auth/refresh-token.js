const express = require("express");
const router = express.Router();
const jwt = require("jsonwebtoken");
const db = require("../../models/database");
const logger = require("../../utils/logger");

const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;
const DATABASE_ENABLED = process.env.DATABASE_ENABLED === "true";

router.post("/", async (req, res) => {
  const refreshToken = req.cookies?.refreshToken;
  if (!refreshToken) return res.status(401).json({ message: "No refresh token" });

  try {
    const payload = jwt.verify(refreshToken, REFRESH_SECRET);

    // Revocation check: if the user's stored token_version has moved past the
    // one embedded in this refresh token (e.g. after logout / password change),
    // the token is dead. Guarded so it's a no-op without a DB or the column.
    if (DATABASE_ENABLED) {
      const [rows] = await db.query(
        "SELECT * FROM users WHERE user_id = ?",
        [payload.user_id]
      );
      const user = rows[0];
      if (!user) return res.status(401).json({ message: "Invalid refresh token" });
      const currentVersion = user.token_version ?? 0;
      if ((payload.token_version ?? 0) !== currentVersion) {
        return res.status(401).json({ message: "Refresh token revoked" });
      }
    }

    const accessToken = jwt.sign({
      user_id: payload.user_id,
      email: payload.email,
      role: payload.role,
      email_verified: payload.email_verified
    }, process.env.JWT_SECRET, { expiresIn: "15m" });

    // Match login's cookie attributes exactly; omit Domain when unset so we
    // don't emit a literal "Domain=undefined" (which browsers reject).
    const domain = process.env.COOKIE_DOMAIN;
    const domainAttr = domain ? `; Domain=${domain}` : "";

    res.setHeader(
      "Set-Cookie",
      `token=${accessToken}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=900${domainAttr}`
    );
    res.status(200).json({ message: "Refreshed" });
  } catch (err) {
    logger.warn("Refresh token rejected:", err.message);
    res.status(401).json({ message: "Invalid refresh token" });
  }
});

module.exports = router;

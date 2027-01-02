const express = require("express");
const router = express.Router();
const db = require("../../models/database");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const logger = require("../../utils/logger");
const { ValidationError, requireEmail, requireString } = require("../../utils/validate");
const { loginLimiter } = require("../../middleware/authLimiters");

// Access tokens are short-lived; refresh tokens are long-lived, so sign them
// with a distinct secret. Fall back to JWT_SECRET so existing deployments keep
// working until JWT_REFRESH_SECRET is configured.
const REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET;

router.post("/", loginLimiter, async (req, res) => {
  let email, password;
  try {
    email = requireEmail(req.body.email);
    password = requireString(req.body.password, "Password", { max: 72 });
  } catch (err) {
    if (err instanceof ValidationError) {
      // Keep the message generic so we don't hint at which field/account exists.
      return res.status(400).json({ message: "Invalid email or password" });
    }
    throw err;
  }

  try {
    const [rows] = await db.query("SELECT * FROM users WHERE email = ?", [email]);
    const user = rows[0];
    if (!user) {
      logger.warn("Login failed (no such user)", { email, ip: req.ip });
      return res.status(401).json({ message: "Invalid email or password" });
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      logger.warn("Login failed (bad password)", { user_id: user.user_id, ip: req.ip });
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (!user.email_verified) {
      return res.status(403).json({ message: "Please verify your email before logging in." });
    }

    // token_version lets us revoke outstanding refresh tokens (see logout /
    // refresh-token). Absent the DB column it's undefined → treated as 0.
    const tokenVersion = user.token_version ?? 0;

    const payload = {
      user_id: user.user_id,
      email: user.email,
      role: user.role,
      email_verified: true
    };

    const accessToken = jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "15m" });
    const refreshToken = jwt.sign(
      { ...payload, token_version: tokenVersion },
      REFRESH_SECRET,
      { expiresIn: "7d" }
    );

    // Omit Domain when COOKIE_DOMAIN is unset (e.g. local dev) — logout relies
    // on the same attributes to clear these cookies.
    const domain = process.env.COOKIE_DOMAIN;
    const domainAttr = domain ? `; Domain=${domain}` : "";

    res.setHeader("Set-Cookie", [
      `token=${accessToken}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=900${domainAttr}`,
      `refreshToken=${refreshToken}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=604800${domainAttr}`
    ]);

    logger.info("Login success", { user_id: user.user_id, ip: req.ip });

    res.status(200).json({
      message: "Login successful",
      user: {
        user_id: user.user_id,
        email: user.email,
        name: user.username,
        role: user.role
      }
    });

  } catch (err) {
    logger.error("Login error:", err.message);
    res.status(500).json({ message: "Login error" });
  }
});

module.exports = router;

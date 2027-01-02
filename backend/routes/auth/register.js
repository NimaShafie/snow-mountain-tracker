const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const express = require("express");
const router = express.Router();
const db = require("../../models/database");
const bcrypt = require("bcrypt");
const crypto = require("crypto");
const transporter = require("../../utils/mailer");
const logger = require("../../utils/logger");
const { ValidationError, requireString, requireEmail, requirePassword } = require("../../utils/validate");
const { registerLimiter } = require("../../middleware/authLimiters");
const verifyCaptcha = require("../../middleware/captcha");

logger.info("register.js loaded — BACKEND_BASE_URL =", process.env.BACKEND_BASE_URL);

const FROM_ADDRESS = `"SnowMT Team" <no.reply.at.snow.mountain.tracker@gmail.com>`;

router.post("/", registerLimiter, verifyCaptcha, async (req, res) => {
  let email, password;
  try {
    requireString(req.body.name, "Name", { max: 100 });
    email = requireEmail(req.body.email);
    password = requirePassword(req.body.password);
    if (req.body.password !== req.body.confirmPassword) {
      return res.status(400).json({ message: "Passwords do not match" });
    }
  } catch (err) {
    if (err instanceof ValidationError) return res.status(400).json({ message: err.message });
    throw err;
  }

  try {
    const [existingUser] = await db.query("SELECT * FROM users WHERE email = ?", [email]);
    if (existingUser.length > 0) {
      return res.status(409).json({ message: "Email already registered" });
    }

    const username = email.split("@")[0];
    const password_hash = await bcrypt.hash(password, 10);
    const role = "guest";
    const token = crypto.randomBytes(32).toString("hex");

    await db.query(
      `INSERT INTO users (username, password_hash, email, role, email_verified, email_verification_token)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [username, password_hash, email, role, false, token]
    );

    // send them directly to backend for cookie setting
    const backendBase = (process.env.BACKEND_BASE_URL || "http://localhost:3001").replace(/\/+$/, "");
    const verificationLink = `${backendBase}/auth/verify-token?token=${token}`;

    await transporter.sendMail({
      from: FROM_ADDRESS,
      to: email,
      subject: "✅ Verify your Snow Mountain Tracker account",
      html: `
        <p>Hello <strong>${username}</strong>,</p>
        <p>Thanks for registering! Please verify your account:</p>
        <a href="${verificationLink}" target="_blank">Click to verify</a>
        <p><small>This link expires after use. If you didn’t register, ignore this email.</small></p>
      `
    });

    logger.info("Registration success", { email, ip: req.ip });
    res.status(201).json({ message: "Registration successful. Please check your email to verify." });
  } catch (err) {
    logger.error("Registration error:", err.message);
    res.status(500).json({ message: "Internal error" });
  }
});

module.exports = router;

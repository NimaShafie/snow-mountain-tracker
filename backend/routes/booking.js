// backend/routes/booking.js
const express = require("express");
const router = express.Router();
const db = require("../models/database");
const requireAuth = require("../middleware/auth");
const { ValidationError, requireId, requireIsoDate, requireEnum } = require("../utils/validate");

const DATABASE_ENABLED = process.env.DATABASE_ENABLED === "true";
const MAX = 100;
const SLOTS = ["AM", "PM"];

// POST /booking — create booking and prevent duplicates
router.post("/", requireAuth, async (req, res) => {
  const user_id = req.user.user_id; // derived from the verified token, never the client body

  let lift_id, reservation_date, slot;
  try {
    lift_id = requireId(req.body.lift_id, "lift_id");
    reservation_date = requireIsoDate(req.body.reservation_date, "reservation_date");
    slot = requireEnum(req.body.slot, "slot", SLOTS);
  } catch (err) {
    if (err instanceof ValidationError) return res.status(400).json({ message: err.message });
    throw err;
  }

  // Mock mode (no MySQL): return the QR stub without persisting, so the
  // booking flow stays demoable — mirrors USE_MOCK_MOUNTAINS for mountains.
  if (!DATABASE_ENABLED) {
    const qr_code = `QR-${user_id}-${lift_id}-${slot}-${reservation_date.replace(/-/g, "")}`;
    return res
      .status(201)
      .json({ qr_code_url: `https://api.qrserver.com/v1/create-qr-code/?data=${qr_code}` });
  }

  try {
    // Check for duplicate
    const [existing] = await db.query(
      `SELECT * FROM bookings 
       WHERE user_id = ? AND lift_id = ? AND reservation_date = ? AND slot = ? AND canceled_at IS NULL`,
      [user_id, lift_id, reservation_date, slot]
    );

    if (existing.length > 0) {
      return res.status(409).json({ message: "You’ve already booked this slot." });
    }

    // Insert booking
    await db.query(
      `INSERT INTO bookings (user_id, lift_id, reservation_date, slot, created_at)
       VALUES (?, ?, ?, ?, NOW())`,
      [user_id, lift_id, reservation_date, slot]
    );

    // Generate QR stub
    const qr_code = `QR-${user_id}-${lift_id}-${slot}-${reservation_date.replace(/-/g, "")}`;

    res.status(201).json({ qr_code_url: `https://api.qrserver.com/v1/create-qr-code/?data=${qr_code}` });
  } catch (err) {
    console.error("Booking insert error:", err.message);
    res.status(500).json({ message: "Booking failed." });
  }
});

// GET /booking/availability
router.get("/availability", async (req, res) => {
  let lift_id, reservation_date;
  try {
    lift_id = requireId(req.query.lift_id, "lift_id");
    reservation_date = requireIsoDate(req.query.reservation_date, "reservation_date");
  } catch (err) {
    if (err instanceof ValidationError) return res.status(400).json({ message: err.message });
    throw err;
  }

  // Mock mode (no MySQL): every slot is wide open so the booking UI is usable.
  if (!DATABASE_ENABLED) {
    return res.json({ AM: MAX, PM: MAX });
  }

  try {
    const [rows] = await db.query(
      `SELECT slot, COUNT(*) as total
       FROM bookings
       WHERE lift_id = ? AND reservation_date = ? AND canceled_at IS NULL
       GROUP BY slot`,
      [lift_id, reservation_date]
    );

    const slotCounts = { AM: 0, PM: 0 };
    rows.forEach(r => slotCounts[r.slot] = r.total);

    const availability = {
      AM: Math.max(0, MAX - (slotCounts["AM"] || 0)),
      PM: Math.max(0, MAX - (slotCounts["PM"] || 0))
    };

    res.json(availability);
  } catch (err) {
    console.error("Availability check error:", err.message);
    res.status(500).json({ message: "Internal server error" });
  }
});

// GET /booking/user/:user_id
router.get("/user/:user_id", requireAuth, async (req, res) => {
  const { user_id } = req.params;
  if (String(user_id) !== String(req.user.user_id)) {
    return res.status(403).json({ message: "Forbidden" });
  }
  // Mock mode (no MySQL): no bookings are persisted, so report none.
  if (!DATABASE_ENABLED) {
    return res.json([]);
  }
  try {
    const [rows] = await db.query(
      `SELECT booking_id, reservation_date, slot, qr_code, lift_id
       FROM bookings 
       WHERE user_id = ? AND canceled_at IS NULL
       ORDER BY reservation_date ASC`,
      [user_id]
    );
    res.json(rows);
  } catch (err) {
    console.error("User bookings fetch failed:", err.message);
    res.status(500).json({ message: "Could not fetch bookings" });
  }
});

// POST /booking/cancel/:booking_id
router.post("/cancel/:booking_id", requireAuth, async (req, res) => {
  const { booking_id } = req.params;
  if (!DATABASE_ENABLED) {
    return res.status(503).json({ message: "Database is currently disabled" });
  }
  try {
    // Scope the cancel to the authenticated owner so users can't cancel others' bookings.
    const [result] = await db.query(
      `UPDATE bookings SET canceled_at = NOW() WHERE booking_id = ? AND user_id = ?`,
      [booking_id, req.user.user_id]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ message: "Booking not found." });
    }
    res.json({ message: "Booking cancelled." });
  } catch (err) {
    console.error("Cancel failed:", err.message);
    res.status(500).json({ message: "Failed to cancel." });
  }
});

module.exports = router;

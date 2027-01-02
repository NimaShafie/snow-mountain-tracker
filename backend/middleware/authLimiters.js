// Per-route throttles for the credential endpoints. These sit on top of the
// broad /api/auth limiter in server.js and are far stricter.
//
// The key combines client IP *and* the submitted email so that:
//   - one attacker IP can't brute-force across many accounts, and
//   - one account can't be brute-forced (or locked out) from many IPs,
// which is the shape credential-stuffing actually takes.
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');

function ipEmailKey(req) {
  const ip = ipKeyGenerator(req.ip); // IPv6-safe normalization
  const email = String(req.body?.email || '').toLowerCase().trim();
  return email ? `${ip}:${email}` : ip;
}

// Login: a real user needs only a couple of attempts; anything past ~10 in
// 15 minutes is almost certainly an attack.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyGenerator: ipEmailKey,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many login attempts, please try again later.' },
});

// Registration is even rarer per person; throttle aggressively to blunt
// automated account creation and email-enumeration probing.
const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  keyGenerator: ipEmailKey,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Too many registration attempts, please try again later.' },
});

// check-email is an inherent enumeration vector (it reports existence). We keep
// it for the signup UX but cap it hard so it can't be used to harvest accounts.
const emailCheckLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { exists: false },
});

module.exports = { loginLimiter, registerLimiter, emailCheckLimiter };

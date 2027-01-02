// Optional Cloudflare Turnstile verification.
//
// This is a no-op unless TURNSTILE_SECRET is set, so local dev and the
// mock-mode demo keep working with zero configuration. In production, set
// TURNSTILE_SECRET (and render the Turnstile widget on the frontend, passing
// its token as `captchaToken` in the request body) to gate an endpoint behind
// a bot challenge.
const axios = require('axios');
const logger = require('../utils/logger');

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify';

module.exports = async function verifyCaptcha(req, res, next) {
  const secret = process.env.TURNSTILE_SECRET;
  if (!secret) return next(); // Not configured — skip.

  const token = req.body?.captchaToken;
  if (!token) {
    return res.status(400).json({ message: 'Captcha verification required.' });
  }

  try {
    const params = new URLSearchParams({
      secret,
      response: token,
      remoteip: req.ip,
    });
    const { data } = await axios.post(VERIFY_URL, params, { timeout: 5000 });
    if (!data.success) {
      return res.status(403).json({ message: 'Captcha verification failed.' });
    }
    return next();
  } catch (err) {
    // Fail closed: if we can't reach the verifier we'd rather reject than let
    // a bot through the one endpoint we explicitly chose to protect.
    logger.error('Turnstile verification error:', err.message);
    return res.status(503).json({ message: 'Captcha verification unavailable.' });
  }
};

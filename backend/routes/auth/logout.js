const express = require("express");
const router = express.Router();

router.post("/", (req, res) => {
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

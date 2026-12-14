const jwt = require('jsonwebtoken');

module.exports = (req, res, next) => {
  // Prefer the HttpOnly cookie set at login; fall back to a Bearer header.
  const token = req.cookies?.token || req.headers.authorization?.split(" ")[1];

  if (!token) return res.status(401).json({ message: "Unauthorized" });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = decoded;
    next();
  } catch {
    return res.status(401).json({ message: "Invalid token" });
  }
};

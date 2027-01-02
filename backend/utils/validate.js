// Dependency-free request validators. Kept small and explicit so we don't pull
// in a schema library for a handful of endpoints. Each helper returns a
// normalized value or throws ValidationError; routes map that to a 400.

class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ValidationError';
    this.status = 400;
  }
}

// Intentionally conservative: good enough to reject obvious garbage without
// trying to fully model RFC 5322. Length cap guards against oversized input.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function requireString(value, field, { min = 1, max = 256 } = {}) {
  if (typeof value !== 'string') throw new ValidationError(`${field} is required`);
  const trimmed = value.trim();
  if (trimmed.length < min) throw new ValidationError(`${field} is required`);
  if (trimmed.length > max) throw new ValidationError(`${field} is too long`);
  return trimmed;
}

function requireEmail(value) {
  const email = requireString(value, 'Email', { max: 254 }).toLowerCase();
  if (!EMAIL_RE.test(email)) throw new ValidationError('A valid email is required');
  return email;
}

function requirePassword(value) {
  // bcrypt silently truncates input beyond 72 bytes, so cap there to avoid a
  // false sense of strength; require a reasonable minimum length.
  if (typeof value !== 'string' || value.length < 8) {
    throw new ValidationError('Password must be at least 8 characters');
  }
  if (value.length > 72) {
    throw new ValidationError('Password must be at most 72 characters');
  }
  return value;
}

function requireEnum(value, field, allowed) {
  if (!allowed.includes(value)) {
    throw new ValidationError(`${field} must be one of: ${allowed.join(', ')}`);
  }
  return value;
}

function requireIsoDate(value, field) {
  const str = requireString(value, field, { max: 32 });
  // Accept YYYY-MM-DD (the shape the booking UI sends) and verify it's real.
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str) || Number.isNaN(Date.parse(str))) {
    throw new ValidationError(`${field} must be a valid YYYY-MM-DD date`);
  }
  return str;
}

function requireId(value, field) {
  const n = Number(value);
  if (!Number.isInteger(n) || n <= 0) {
    throw new ValidationError(`${field} must be a positive integer`);
  }
  return n;
}

module.exports = {
  ValidationError,
  requireString,
  requireEmail,
  requirePassword,
  requireEnum,
  requireIsoDate,
  requireId,
};

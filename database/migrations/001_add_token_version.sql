-- Adds token_version to support refresh-token revocation.
--
-- Until this runs, token_version is treated as 0 everywhere (login, refresh,
-- logout all default a missing value to 0), so the auth flow keeps working and
-- revocation is simply a no-op. After it runs, logout / password change can
-- increment token_version to invalidate every outstanding refresh token.
--
-- Apply with:  mysql <db> < database/migrations/001_add_token_version.sql

ALTER TABLE users
  ADD COLUMN token_version INT NOT NULL DEFAULT 0;

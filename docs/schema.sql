-- Snow Mountain Tracker — database schema
--
-- The repository previously shipped no schema. This file documents the tables
-- the backend expects. The `users` and `bookings` definitions mirror what is
-- running in production. The `mountains` columns are reconstructed from the
-- backend code (see backend/controllers/mountainController.js and
-- backend/jobs/weatherSync.js) and MUST be checked against production, since
-- their exact types/defaults are not recorded anywhere in the repo.

CREATE TABLE users (
  user_id                   INT NOT NULL AUTO_INCREMENT,
  email                     VARCHAR(255) NOT NULL UNIQUE,
  role                      VARCHAR(50) NOT NULL DEFAULT 'guest',
  username                  VARCHAR(255),
  password_hash             VARCHAR(255) NOT NULL,
  email_verified            TINYINT(1) DEFAULT 0,
  email_verification_token  VARCHAR(255),
  created_at                TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id)
);

-- Columns below are inferred from the code and need verifying against
-- production (types, sizes, nullability and defaults in particular).
CREATE TABLE mountains (
  id               INT NOT NULL AUTO_INCREMENT,
  name             VARCHAR(255) NOT NULL,
  latitude         DECIMAL(9, 6) NOT NULL,
  longitude        DECIMAL(9, 6) NOT NULL,
  temperature      FLOAT,
  snowfallCurrent  FLOAT,
  forecastSnow     TINYINT(1),
  forecastDays     INT,
  visibility       FLOAT,
  rainLast24h      FLOAT,
  chainsRequired   TINYINT(1),
  hasSnow          TINYINT(1),
  weather          VARCHAR(255),
  lastUpdated      TIMESTAMP NULL,
  PRIMARY KEY (id)
);

-- Durable, single-row cache of the last good road-closure fetch from the
-- Overpass API. Production can only persist to MySQL (not its own folder), so
-- this lets a restart reuse the last result instead of firing a new request.
-- The backend upserts the row with id = 1.
CREATE TABLE road_closures_cache (
  id          TINYINT NOT NULL DEFAULT 1,
  closures    LONGTEXT NOT NULL,          -- JSON array of closure objects
  fetched_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
);

CREATE TABLE bookings (
  booking_id        INT NOT NULL AUTO_INCREMENT,
  user_id           INT NOT NULL,
  lift_id           INT NOT NULL,
  reservation_date  DATE NOT NULL,
  slot              VARCHAR(50),
  qr_code           TEXT,
  created_at        TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  canceled_at       DATETIME,
  PRIMARY KEY (booking_id),
  FOREIGN KEY (user_id) REFERENCES users (user_id),
  FOREIGN KEY (lift_id) REFERENCES mountains (id)
);

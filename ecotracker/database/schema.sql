-- ============================================================
--  EcoTracker – MySQL Database Schema
--  Run: mysql -u root -p < schema.sql
-- ============================================================

CREATE DATABASE IF NOT EXISTS ecotracker CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ecotracker;

-- ── Users ────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS users (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(120)        NOT NULL,
  email        VARCHAR(255)        NOT NULL UNIQUE,
  password     VARCHAR(255)        NOT NULL,          -- bcrypt hash
  created_at   DATETIME            NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME            NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- ── User preferences (dark mode, notifications, location) ────
CREATE TABLE IF NOT EXISTS user_prefs (
  user_id      INT UNSIGNED        PRIMARY KEY,
  dark         TINYINT(1)          NOT NULL DEFAULT 0,
  notif        TINYINT(1)          NOT NULL DEFAULT 0,
  location     VARCHAR(120)        NOT NULL DEFAULT '',
  updated_at   DATETIME            NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ── Daily CO₂ goal per user ──────────────────────────────────
CREATE TABLE IF NOT EXISTS user_goals (
  user_id      INT UNSIGNED        PRIMARY KEY,
  daily_g      DECIMAL(8,2)        NOT NULL DEFAULT 80.00,   -- grams CO₂ / day
  updated_at   DATETIME            NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ── Tracking entries (one per logging session) ───────────────
CREATE TABLE IF NOT EXISTS entries (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id      INT UNSIGNED        NOT NULL,
  date         VARCHAR(20)         NOT NULL,           -- "02 Apr 2025" (en-IN locale)
  raw_date     DATE                NOT NULL,           -- for ordering / filtering
  total_co2g   DECIMAL(10,3)       NOT NULL,
  created_at   DATETIME            NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_user_date (user_id, raw_date),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ── Apps logged within each entry ────────────────────────────
CREATE TABLE IF NOT EXISTS entry_apps (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  entry_id     INT UNSIGNED        NOT NULL,
  app_id       VARCHAR(40)         NOT NULL,
  app_name     VARCHAR(80)         NOT NULL,
  app_icon     VARCHAR(10)         NOT NULL DEFAULT '',
  hours        DECIMAL(5,2)        NOT NULL,
  co2g         DECIMAL(10,3)       NOT NULL,
  FOREIGN KEY (entry_id) REFERENCES entries(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ── Notification log (prevents duplicate push alerts) ────────
CREATE TABLE IF NOT EXISTS nlog (
  user_id      INT UNSIGNED        NOT NULL,
  flag         VARCHAR(80)         NOT NULL,
  created_at   DATETIME            NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (user_id, flag),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- ── Auth sessions (JWT tokens tracked for logout) ────────────
CREATE TABLE IF NOT EXISTS sessions (
  id           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id      INT UNSIGNED        NOT NULL,
  token_hash   VARCHAR(255)        NOT NULL UNIQUE,   -- SHA-256 of JWT
  expires_at   DATETIME            NOT NULL,
  created_at   DATETIME            NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  INDEX idx_token (token_hash),
  INDEX idx_expires (expires_at)
) ENGINE=InnoDB;

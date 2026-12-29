-- DuckChess Extension v2.7.1 Security Hardening (Round 5 — Idempotent SQLite Rebuild):
-- 1. Rebuild ext_daily_games with ip_hash column to enforce 5-free-games/day device/IP cap across multi-account switches
-- 2. Create composite index idx_ext_daily_games_ip_date(ip_hash, date_vn) + preserve user/date & retention indexes

CREATE TABLE IF NOT EXISTS ext_daily_games_v3 (
  user_id TEXT NOT NULL,
  date_vn TEXT NOT NULL,
  game_hash TEXT NOT NULL,
  site TEXT NOT NULL,
  ply_at_consume INTEGER NOT NULL DEFAULT 4,
  last_ply INTEGER NOT NULL DEFAULT 4,
  ip_hash TEXT NOT NULL DEFAULT '',
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, date_vn, game_hash),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

INSERT OR IGNORE INTO ext_daily_games_v3 (
  user_id, date_vn, game_hash, site, ply_at_consume, last_ply, ip_hash, created_at_ms, updated_at_ms
)
SELECT
  user_id, date_vn, game_hash, site, ply_at_consume, last_ply, '', created_at_ms, updated_at_ms
FROM ext_daily_games;

DROP TABLE ext_daily_games;

ALTER TABLE ext_daily_games_v3 RENAME TO ext_daily_games;

CREATE INDEX IF NOT EXISTS idx_ext_daily_games_user_date ON ext_daily_games(user_id, date_vn);
CREATE INDEX IF NOT EXISTS idx_ext_daily_games_ip_date ON ext_daily_games(ip_hash, date_vn);
CREATE INDEX IF NOT EXISTS idx_ext_daily_games_created ON ext_daily_games(created_at_ms);

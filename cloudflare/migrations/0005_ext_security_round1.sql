-- DuckChess Extension v2.6.1 Security Hardening (Round 1 — Idempotent SQLite Rebuild):
-- 1. Rebuild ext_daily_games with monotonic last_ply & updated_at_ms columns (safe even if runtime already upgraded columns)
-- 2. Add ext_daily_previews table to cap pre-ply-4 opening preview hits (max 18/day/user)

CREATE TABLE IF NOT EXISTS ext_daily_games_v2 (
  user_id TEXT NOT NULL,
  date_vn TEXT NOT NULL,
  game_hash TEXT NOT NULL,
  site TEXT NOT NULL,
  ply_at_consume INTEGER NOT NULL DEFAULT 4,
  last_ply INTEGER NOT NULL DEFAULT 4,
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, date_vn, game_hash),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

INSERT OR IGNORE INTO ext_daily_games_v2 (
  user_id, date_vn, game_hash, site, ply_at_consume, last_ply, created_at_ms, updated_at_ms
)
SELECT
  user_id, date_vn, game_hash, site, ply_at_consume, ply_at_consume, created_at_ms, created_at_ms
FROM ext_daily_games;

DROP TABLE ext_daily_games;

ALTER TABLE ext_daily_games_v2 RENAME TO ext_daily_games;

CREATE INDEX IF NOT EXISTS idx_ext_daily_games_user_date ON ext_daily_games(user_id, date_vn);
CREATE INDEX IF NOT EXISTS idx_ext_daily_games_created ON ext_daily_games(created_at_ms);

CREATE TABLE IF NOT EXISTS ext_daily_previews (
  user_id TEXT NOT NULL,
  date_vn TEXT NOT NULL,
  preview_hits INTEGER NOT NULL DEFAULT 0,
  updated_at_ms INTEGER NOT NULL,
  PRIMARY KEY (user_id, date_vn),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ext_daily_previews_updated ON ext_daily_previews(updated_at_ms);

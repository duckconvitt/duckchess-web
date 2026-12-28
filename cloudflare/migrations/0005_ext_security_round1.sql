-- DuckChess Extension v2.6.1 Security Hardening (Round 1):
-- 1. Add monotonic ply tracking & update timestamp to ext_daily_games (45m TTL + anti-regression)
-- 2. Add ext_daily_previews table to cap pre-ply-4 opening preview hits (max 18/day/user)

ALTER TABLE ext_daily_games ADD COLUMN last_ply INTEGER NOT NULL DEFAULT 4;
ALTER TABLE ext_daily_games ADD COLUMN updated_at_ms INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS ext_daily_previews (
  user_id TEXT NOT NULL,
  date_vn TEXT NOT NULL,
  preview_hits INTEGER NOT NULL DEFAULT 0,
  updated_at_ms INTEGER NOT NULL,
  PRIMARY KEY (user_id, date_vn),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ext_daily_previews_updated ON ext_daily_previews(updated_at_ms);

-- DuckChess Extension v2.7.2 Opening Preview Deduplication (Idempotent SQLite Rebuild):
-- Rebuild ext_daily_previews with last_game_hash so adjusting HUD settings or playing plies 1..3
-- within the same gameHash increments preview_hits at most once per distinct preview game.

CREATE TABLE IF NOT EXISTS ext_daily_previews_v2 (
  user_id TEXT NOT NULL,
  date_vn TEXT NOT NULL,
  preview_hits INTEGER NOT NULL DEFAULT 0,
  last_game_hash TEXT NOT NULL DEFAULT '',
  updated_at_ms INTEGER NOT NULL,
  PRIMARY KEY (user_id, date_vn),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

INSERT OR IGNORE INTO ext_daily_previews_v2 (
  user_id, date_vn, preview_hits, last_game_hash, updated_at_ms
)
SELECT
  user_id, date_vn, preview_hits, '', updated_at_ms
FROM ext_daily_previews;

DROP TABLE ext_daily_previews;

ALTER TABLE ext_daily_previews_v2 RENAME TO ext_daily_previews;

CREATE INDEX IF NOT EXISTS idx_ext_daily_previews_updated ON ext_daily_previews(updated_at_ms);

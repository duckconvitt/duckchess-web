-- Migration 0017: January 2027 Security & Anti-Cheat Remediation
-- 1. [CRITICAL-01] Server-authoritative step-by-step competitive puzzle runs (`puzzle_active_runs`)
-- 2. [HIGH-07] & [HIGH-09] Separate record-achieved timestamps (`best_blitz_at`, `best_survival_at`) + covering rank indexes
-- 3. [HIGH-10] Extension daily preview anti-replay (`same_hash_hits`) + IP-level preview ceiling (`ext_daily_ip_previews`)

ALTER TABLE puzzle_leaderboard_stats ADD COLUMN best_blitz_at TEXT;
ALTER TABLE puzzle_leaderboard_stats ADD COLUMN best_survival_at TEXT;

UPDATE puzzle_leaderboard_stats
SET best_blitz_at = updated_at
WHERE best_blitz_at IS NULL;

UPDATE puzzle_leaderboard_stats
SET best_survival_at = updated_at
WHERE best_survival_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_puzzle_lb_blitz_rank_v2
  ON puzzle_leaderboard_stats(period_type, period_key, best_blitz DESC, best_survival DESC, solved_count DESC, best_blitz_at ASC);

CREATE INDEX IF NOT EXISTS idx_puzzle_lb_survival_rank_v2
  ON puzzle_leaderboard_stats(period_type, period_key, best_survival DESC, best_blitz DESC, solved_count DESC, best_survival_at ASC);

CREATE TABLE IF NOT EXISTS puzzle_active_runs (
  run_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  nonce TEXT NOT NULL UNIQUE,
  started_at_ms INTEGER NOT NULL,
  last_action_at_ms INTEGER NOT NULL,
  deck_json TEXT NOT NULL,
  cursor_idx INTEGER NOT NULL DEFAULT 0,
  step_idx INTEGER NOT NULL DEFAULT 1,
  score INTEGER NOT NULL DEFAULT 0,
  lives_left INTEGER NOT NULL DEFAULT 3,
  skip_used INTEGER NOT NULL DEFAULT 0,
  wrong_count INTEGER NOT NULL DEFAULT 0,
  wave_num INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'active'
);

CREATE INDEX IF NOT EXISTS idx_puzzle_active_runs_user
  ON puzzle_active_runs(user_id, status, started_at_ms DESC);

CREATE INDEX IF NOT EXISTS idx_puzzle_active_runs_started
  ON puzzle_active_runs(started_at_ms);

ALTER TABLE ext_daily_previews ADD COLUMN same_hash_hits INTEGER NOT NULL DEFAULT 1;

CREATE TABLE IF NOT EXISTS ext_daily_ip_previews (
  ip_hash TEXT NOT NULL,
  date_vn TEXT NOT NULL,
  preview_hits INTEGER NOT NULL DEFAULT 0,
  last_game_hash TEXT NOT NULL DEFAULT '',
  same_hash_hits INTEGER NOT NULL DEFAULT 1,
  updated_at_ms INTEGER NOT NULL,
  PRIMARY KEY (ip_hash, date_vn)
);

CREATE INDEX IF NOT EXISTS idx_ext_daily_ip_previews_updated
  ON ext_daily_ip_previews(updated_at_ms);

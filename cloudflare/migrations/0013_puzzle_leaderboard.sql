-- Puzzle Leaderboard Summary, Anti-Replay & Daily/Monthly Automated Prize Settlement (Vietnam UTC+7)
CREATE TABLE IF NOT EXISTS puzzle_leaderboard_stats (
  user_id TEXT NOT NULL,
  period_type TEXT NOT NULL,
  period_key TEXT NOT NULL,
  solved_count INTEGER NOT NULL DEFAULT 0,
  best_blitz INTEGER NOT NULL DEFAULT 0,
  best_survival INTEGER NOT NULL DEFAULT 0,
  runs_count INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, period_type, period_key)
);

CREATE INDEX IF NOT EXISTS idx_puzzle_lb_solved
  ON puzzle_leaderboard_stats(period_type, period_key, solved_count DESC, best_blitz DESC, updated_at ASC);

CREATE INDEX IF NOT EXISTS idx_puzzle_lb_blitz
  ON puzzle_leaderboard_stats(period_type, period_key, best_blitz DESC, solved_count DESC, updated_at ASC);

CREATE INDEX IF NOT EXISTS idx_puzzle_lb_survival
  ON puzzle_leaderboard_stats(period_type, period_key, best_survival DESC, solved_count DESC, updated_at ASC);

CREATE TABLE IF NOT EXISTS puzzle_run_nonces (
  nonce TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_puzzle_run_nonces_created
  ON puzzle_run_nonces(created_at_ms);

CREATE TABLE IF NOT EXISTS puzzle_daily_themed_solves (
  user_id TEXT NOT NULL,
  day_key TEXT NOT NULL,
  puzzle_id TEXT NOT NULL,
  PRIMARY KEY (user_id, day_key, puzzle_id)
);

CREATE INDEX IF NOT EXISTS idx_puzzle_daily_themed_day
  ON puzzle_daily_themed_solves(day_key);

CREATE TABLE IF NOT EXISTS puzzle_period_settlements (
  period_type TEXT NOT NULL,
  period_key TEXT NOT NULL,
  settled_at TEXT NOT NULL,
  winners_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (period_type, period_key)
);

CREATE TABLE IF NOT EXISTS puzzle_reward_grants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  period_type TEXT NOT NULL,
  period_key TEXT NOT NULL,
  rank INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  reward_kind TEXT NOT NULL,
  gem_amount INTEGER NOT NULL DEFAULT 0,
  chosen_voice_id TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  claimed_at TEXT,
  UNIQUE(period_type, period_key, user_id)
);

CREATE INDEX IF NOT EXISTS idx_puzzle_reward_grants_user
  ON puzzle_reward_grants(user_id, status, id DESC);

-- One-time idempotent backfill of existing secured players' all-time personal bests onto the Total ('all') board
INSERT OR IGNORE INTO puzzle_leaderboard_stats (
  user_id,
  period_type,
  period_key,
  solved_count,
  best_blitz,
  best_survival,
  runs_count,
  updated_at
)
SELECT
  u.id,
  'total',
  'all',
  MAX(
    MIN(84, MAX(0, COALESCE(CAST(json_extract(u.profile_json, '$.puzzleBestBlitz') AS INTEGER), 0))),
    MIN(84, MAX(0, COALESCE(CAST(json_extract(u.profile_json, '$.puzzleBestSurvival') AS INTEGER), 0)))
  ) AS solved_count,
  MIN(84, MAX(0, COALESCE(CAST(json_extract(u.profile_json, '$.puzzleBestBlitz') AS INTEGER), 0))) AS best_blitz,
  MIN(84, MAX(0, COALESCE(CAST(json_extract(u.profile_json, '$.puzzleBestSurvival') AS INTEGER), 0))) AS best_survival,
  1 AS runs_count,
  u.updated_at
FROM users u
WHERE (u.password_hash IS NOT NULL OR u.provider IN ('password', 'google'))
  AND u.id NOT LIKE 'vanta_%'
  AND u.id NOT LIKE 'qburn_%'
  AND u.id NOT LIKE 'seed_%'
  AND json_valid(u.profile_json) = 1
  AND (
    COALESCE(CAST(json_extract(u.profile_json, '$.puzzleBestBlitz') AS INTEGER), 0) > 0
    OR COALESCE(CAST(json_extract(u.profile_json, '$.puzzleBestSurvival') AS INTEGER), 0) > 0
  );

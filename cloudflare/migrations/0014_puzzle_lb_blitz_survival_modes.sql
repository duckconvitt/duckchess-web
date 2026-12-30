-- Restrict Puzzle Leaderboard strictly to Blitz 3m & Survival 3 lives, and key period settlements per mode
DELETE FROM puzzle_leaderboard_stats
WHERE best_blitz <= 0 AND best_survival <= 0;

DROP TABLE IF EXISTS puzzle_period_settlements;
CREATE TABLE puzzle_period_settlements (
  period_type TEXT NOT NULL,
  period_key TEXT NOT NULL,
  metric TEXT NOT NULL DEFAULT 'blitz_3m',
  settled_at TEXT NOT NULL,
  winners_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (period_type, period_key, metric)
);

DROP TABLE IF EXISTS puzzle_reward_grants;
CREATE TABLE puzzle_reward_grants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  period_type TEXT NOT NULL,
  period_key TEXT NOT NULL,
  metric TEXT NOT NULL DEFAULT 'blitz_3m',
  rank INTEGER NOT NULL,
  user_id TEXT NOT NULL,
  reward_kind TEXT NOT NULL,
  gem_amount INTEGER NOT NULL DEFAULT 0,
  chosen_voice_id TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  claimed_at TEXT,
  UNIQUE(period_type, period_key, metric, user_id)
);

CREATE INDEX IF NOT EXISTS idx_puzzle_reward_grants_user
  ON puzzle_reward_grants(user_id, status, id DESC);

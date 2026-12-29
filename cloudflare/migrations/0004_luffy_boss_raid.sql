-- Boss Raid Progress Table (Server-Authoritative 10m Cooldown, Pity Tier Scaling & Yonko Achievement)
CREATE TABLE IF NOT EXISTS boss_raid_progress (
  user_id TEXT NOT NULL,
  boss_id TEXT NOT NULL DEFAULT 'luffy',
  valid_fail_count INTEGER NOT NULL DEFAULT 0,
  total_attempts INTEGER NOT NULL DEFAULT 0,
  wins_count INTEGER NOT NULL DEFAULT 0,
  full_power_win INTEGER NOT NULL DEFAULT 0,
  best_win_ply INTEGER,
  active_attempt_id TEXT,
  active_tier INTEGER NOT NULL DEFAULT 1,
  active_started_at TEXT,
  cooldown_until TEXT,
  first_won_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, boss_id)
);

CREATE INDEX IF NOT EXISTS idx_boss_raid_cooldown ON boss_raid_progress(boss_id, cooldown_until);

-- 10-Gem Voice Chest History & 1-Time Duplicate Voice Gift Codes
-- Records every chest opening (`unlocked` direct unlock vs `duplicate_code` 1-time redeemable voice code).

CREATE TABLE IF NOT EXISTS voice_chest_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  voice_id TEXT NOT NULL,
  outcome_type TEXT NOT NULL,
  gift_code TEXT,
  code_hash TEXT UNIQUE,
  spent_gems INTEGER NOT NULL DEFAULT 10,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_voice_chest_history_user
  ON voice_chest_history(user_id, id DESC);

CREATE INDEX IF NOT EXISTS idx_voice_chest_history_hash
  ON voice_chest_history(code_hash);

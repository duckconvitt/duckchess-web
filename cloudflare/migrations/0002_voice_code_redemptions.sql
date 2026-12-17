-- One-time 1-Code-Per-Account binding for internal voice pack
CREATE TABLE IF NOT EXISTS voice_code_redemptions (
  code_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  redeemed_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_voice_redemptions_user ON voice_code_redemptions(user_id);

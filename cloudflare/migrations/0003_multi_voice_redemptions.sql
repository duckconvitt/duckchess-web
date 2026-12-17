-- Multi-Voice One-Time 1-Code-Per-Account Redemption Table ('mahiru' & 'dopamine')
CREATE TABLE IF NOT EXISTS voice_pack_redemptions (
  code_hash TEXT PRIMARY KEY,
  voice_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  redeemed_at TEXT NOT NULL,
  UNIQUE(user_id, voice_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_voice_pack_redemptions_user ON voice_pack_redemptions(user_id);

INSERT OR IGNORE INTO voice_pack_redemptions (code_hash, voice_id, user_id, redeemed_at)
SELECT code_hash, 'mahiru', user_id, redeemed_at FROM voice_code_redemptions;

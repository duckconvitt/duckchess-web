-- DuckChess Extension v2.6: Google OAuth Identities, Auth Handoffs, Daily 5-Game Free Quota (UTC+7), and VietQR/SePay VIP Subscriptions

CREATE TABLE IF NOT EXISTS google_identities (
  google_sub TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL COLLATE NOCASE,
  picture_url TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_google_identities_email ON google_identities(email);

CREATE TABLE IF NOT EXISTS ext_auth_handoffs (
  handoff_id TEXT PRIMARY KEY,
  session_token TEXT NOT NULL,
  user_id TEXT NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  created_at_ms INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ext_auth_handoffs_exp ON ext_auth_handoffs(expires_at_ms);

CREATE TABLE IF NOT EXISTS vip_subscriptions (
  user_id TEXT PRIMARY KEY,
  vip_until_ms INTEGER NOT NULL DEFAULT 0,
  plan_code TEXT NOT NULL DEFAULT 'monthly_20k',
  total_paid_vnd INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS ext_daily_games (
  user_id TEXT NOT NULL,
  date_vn TEXT NOT NULL,
  game_hash TEXT NOT NULL,
  site TEXT NOT NULL,
  ply_at_consume INTEGER NOT NULL DEFAULT 4,
  created_at_ms INTEGER NOT NULL,
  PRIMARY KEY (user_id, date_vn, game_hash),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_ext_daily_games_user_date ON ext_daily_games(user_id, date_vn);

CREATE TABLE IF NOT EXISTS sepay_transactions (
  sepay_id TEXT PRIMARY KEY,
  user_id TEXT,
  amount_vnd INTEGER NOT NULL,
  days_granted INTEGER NOT NULL DEFAULT 0,
  transfer_content TEXT NOT NULL,
  reference_code TEXT,
  gateway TEXT,
  status TEXT NOT NULL,
  created_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sepay_tx_user ON sepay_transactions(user_id, created_at_ms DESC);

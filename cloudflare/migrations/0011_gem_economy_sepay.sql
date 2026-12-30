-- Gem Economy & SePay Real-time Donate Ledger (Server-Authoritative & Idempotent)

CREATE TABLE IF NOT EXISTS gem_wallets (
  user_id TEXT PRIMARY KEY,
  balance INTEGER NOT NULL DEFAULT 0 CHECK (balance >= 0),
  total_earned INTEGER NOT NULL DEFAULT 0,
  total_donated_vnd INTEGER NOT NULL DEFAULT 0,
  last_checkin_date_vn TEXT,
  checkin_streak INTEGER NOT NULL DEFAULT 0,
  total_checkins INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS gem_transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id TEXT NOT NULL,
  idempotency_key TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  delta_gems INTEGER NOT NULL,
  balance_after INTEGER NOT NULL,
  note_vi TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_gem_tx_user_created
  ON gem_transactions(user_id, id DESC);

CREATE TABLE IF NOT EXISTS sepay_webhook_logs (
  sepay_tx_id TEXT PRIMARY KEY,
  gateway TEXT,
  transaction_date TEXT,
  account_number TEXT,
  transfer_type TEXT NOT NULL,
  transfer_amount INTEGER NOT NULL,
  reference_code TEXT,
  content TEXT,
  matched_user_id TEXT,
  matched_public_code TEXT,
  gems_awarded INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_sepay_logs_user
  ON sepay_webhook_logs(matched_user_id, created_at DESC);

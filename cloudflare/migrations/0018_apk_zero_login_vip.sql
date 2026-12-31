-- Migration 0018: DuckChess Android APK Zero-Login 10.000đ/month Video VIP
-- Device-bound ECDSA P-256 signed 7-day leases, HMAC-SHA256 recovery codes (`DCV-XXXXXX-YYYY`),
-- SePay automatic `DCV\d{6}` bank transfer crediting, and 2-device/30d transfer + 5-fail/30m brute-force protection.

CREATE TABLE IF NOT EXISTS apk_vip_subscriptions (
  sub_id TEXT PRIMARY KEY,
  pay_code TEXT NOT NULL UNIQUE,
  active_device_hash TEXT NOT NULL UNIQUE,
  device_token_hash TEXT NOT NULL,
  pin_epoch INTEGER NOT NULL DEFAULT 1,
  vip_until_ms INTEGER NOT NULL DEFAULT 0,
  total_paid_vnd INTEGER NOT NULL DEFAULT 0,
  rebind_count_30d INTEGER NOT NULL DEFAULT 0,
  rebind_window_start_ms INTEGER NOT NULL DEFAULT 0,
  created_at_ms INTEGER NOT NULL,
  updated_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS apk_sepay_transactions (
  sepay_id TEXT PRIMARY KEY,
  sub_id TEXT,
  pay_code TEXT,
  amount_vnd INTEGER NOT NULL,
  days_granted INTEGER NOT NULL DEFAULT 0,
  transfer_content TEXT NOT NULL,
  reference_code TEXT,
  gateway TEXT,
  status TEXT NOT NULL,
  created_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_apk_sepay_tx_sub
  ON apk_sepay_transactions(sub_id, created_at_ms);

CREATE INDEX IF NOT EXISTS idx_apk_sepay_tx_pay_code
  ON apk_sepay_transactions(pay_code, created_at_ms);

CREATE TABLE IF NOT EXISTS apk_recover_attempts (
  bucket_key TEXT PRIMARY KEY,
  fail_count INTEGER NOT NULL DEFAULT 0,
  window_start_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_apk_recover_attempts_window
  ON apk_recover_attempts(window_start_ms);

CREATE TABLE IF NOT EXISTS sepay_processed_tx (
  sepay_tx_id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  created_at_ms INTEGER NOT NULL
);

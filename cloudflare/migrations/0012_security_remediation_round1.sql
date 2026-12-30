-- Round-1 Financial & Security Hardening:
-- Unified cross-channel SePay replay lock preventing double-dipping across VIP Extension (`/api/ext/webhook/sepay`)
-- and Gem Donate (`/api/sepay/webhook`) on the same bank transfer ID.

CREATE TABLE IF NOT EXISTS sepay_processed_tx (
  sepay_tx_id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  created_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sepay_processed_created
  ON sepay_processed_tx(created_at_ms DESC);

CREATE INDEX IF NOT EXISTS idx_gem_tx_user_created
  ON gem_transactions(user_id, id DESC);

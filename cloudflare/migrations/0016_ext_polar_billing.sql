-- Migration 0015: DuckChess Universal Extension International Billing (Polar.sh Standard Webhooks & Orders)

CREATE TABLE IF NOT EXISTS sepay_processed_tx (
  sepay_tx_id TEXT PRIMARY KEY,
  channel TEXT NOT NULL,
  created_at_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS polar_transactions (
  polar_order_id TEXT PRIMARY KEY,
  polar_subscription_id TEXT,
  polar_checkout_id TEXT,
  user_id TEXT,
  amount_cents INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'usd',
  days_granted INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL,
  created_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_polar_tx_user ON polar_transactions(user_id, created_at_ms);

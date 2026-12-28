-- DuckChess Extension v2.6.2 Security Hardening (Round 2 — Idempotent SQLite Rebuild):
-- 1. Rebuild ext_auth_handoffs with ip_hash column to bind PKCE handoff initiation & polling by client IP
-- 2. Ensure retention index idx_ext_daily_games_created exists

CREATE TABLE IF NOT EXISTS ext_auth_handoffs_v2 (
  handoff_id TEXT PRIMARY KEY,
  session_token TEXT NOT NULL,
  user_id TEXT NOT NULL,
  ip_hash TEXT NOT NULL DEFAULT '',
  expires_at_ms INTEGER NOT NULL,
  created_at_ms INTEGER NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

INSERT OR IGNORE INTO ext_auth_handoffs_v2 (
  handoff_id, session_token, user_id, ip_hash, expires_at_ms, created_at_ms
)
SELECT
  handoff_id, session_token, user_id, '', expires_at_ms, created_at_ms
FROM ext_auth_handoffs;

DROP TABLE ext_auth_handoffs;

ALTER TABLE ext_auth_handoffs_v2 RENAME TO ext_auth_handoffs;

CREATE INDEX IF NOT EXISTS idx_ext_auth_handoffs_exp ON ext_auth_handoffs(expires_at_ms);
CREATE INDEX IF NOT EXISTS idx_ext_daily_games_created ON ext_daily_games(created_at_ms);

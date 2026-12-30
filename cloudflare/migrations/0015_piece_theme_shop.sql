-- Migration 0015: Cosmetic Chess Piece Theme Shop (`Bánh Ngọt` & `Phù Thuỷ` — 10 Gems each)
CREATE TABLE IF NOT EXISTS user_owned_piece_themes (
  user_id TEXT NOT NULL,
  theme_id TEXT NOT NULL,
  spent_gems INTEGER NOT NULL DEFAULT 10,
  purchased_at TEXT NOT NULL,
  PRIMARY KEY (user_id, theme_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_owned_piece_themes_user
  ON user_owned_piece_themes(user_id, purchased_at ASC);

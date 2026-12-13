-- DuckChess Cloudflare D1 (Serverless SQLite) Initial Schema & Community Seed
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT UNIQUE NOT NULL COLLATE NOCASE,
  public_code TEXT UNIQUE NOT NULL COLLATE NOCASE,
  password_hash TEXT,
  display_name TEXT NOT NULL,
  bio TEXT NOT NULL DEFAULT '',
  provider TEXT NOT NULL,
  avatar_color TEXT NOT NULL,
  elo_rating INTEGER NOT NULL DEFAULT 400,
  tier TEXT NOT NULL DEFAULT 'beginner',
  xp INTEGER NOT NULL DEFAULT 0,
  streak INTEGER NOT NULL DEFAULT 1,
  is_pro INTEGER NOT NULL DEFAULT 1,
  license_key TEXT,
  onboarding_completed INTEGER NOT NULL DEFAULT 0,
  learner_track TEXT,
  profile_json TEXT NOT NULL,
  terms_accepted_at TEXT,
  privacy_accepted_at TEXT,
  consent_version TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS matches (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  mode TEXT NOT NULL,
  time_label TEXT NOT NULL,
  white_name TEXT NOT NULL,
  black_name TEXT NOT NULL,
  white_elo INTEGER,
  black_elo INTEGER,
  player_side TEXT NOT NULL,
  result TEXT NOT NULL,
  outcome TEXT NOT NULL,
  accuracy REAL,
  moves_count INTEGER NOT NULL,
  pgn TEXT NOT NULL,
  played_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS friendships (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  requester_id TEXT NOT NULL,
  addressee_id TEXT NOT NULL,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  UNIQUE(requester_id, addressee_id),
  FOREIGN KEY (requester_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (addressee_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_matches_user_played ON matches(user_id, played_at DESC);
CREATE INDEX IF NOT EXISTS idx_friendships_req ON friendships(requester_id);
CREATE INDEX IF NOT EXISTS idx_friendships_addr ON friendships(addressee_id);
